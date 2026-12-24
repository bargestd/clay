# Yard plants session (14 Dec 2026): ornamental plants, fruit trees and backyard gardens in the compounds

Kobina asked for Accra's compounds to be filled with ornamental plants, fruit plants and backyard gardens: cheap,
instanced, and with photo textures. This was one of four parallel house sessions (roof-antennas, yard-bins,
compound-ground). The keeper session runs every measurement.

## Status (14 Dec, evening): in the game behind Quality fields; not seen and not measured yet

The work is built and type-checked: `npx tsc --noEmit` is clean for these files. The one error left,
`BinSites`, belongs to the yard-bins session: their bins.rs is not yet declared in lib.rs. The kernel is rebuilt
(`node tools/build-wasm.mjs gen`). Nothing is committed.

**Nothing has been looked at or measured.** Two jobs are in the keeper's queue:
- `20261214T213828-yard-plants-looks.sh` (`tools/looks/yardplants.mjs`): shots on High in Nima, Madina, Legon, East
  Legon, Tabora and the Legon blocks. For each district, four obliques and a 300 m top view. For up to three yards in
  each, four views at eye level, two obliques, two at the foot, two from the street, straight down from 25, 60 and
  150 m, and an oblique from 30 m. The same views are then shot again with `yardPlants:0`, for a before and after.
- `20261214T213839-yard-plants-cost.sh` (`tools/looks/yardplantsprof.mjs`), on High, served from a copy of `src`:
  - the pots and ridges shown and hidden, alternated in one page;
  - the yards' plants by whole pages, A (as High) against B (`yardPlants:0`), in the order A B B A;
  - the deal's ms per chunk on the district tiles.

So nothing here is done: the look check and the perf-gate report wait on those jobs.

Pipeline data exists only for the tiles of the look districts:

| Tile | Place |
|---|---|
| 7_5 | Tabora |
| 11_3, 11_4 | Nima |
| 11_7 | UG Legon |
| 12_9 | Madina |
| 13_6 | East Legon and the Legon blocks |
| 14_6 | (also run) |

The files were made in the scratchpad and copied into `public/data/v1/packs/g_*.bin`, which git ignores. On every
other tile the fetch fails and nothing is dealt, at no cost.

What the six tiles of the last run hold (14_6 was run on its own before):
- 23,774 houses;
- 52,061 tree spots;
- 94,491 bed spots and 65,786 runs along walls;
- 12,102 gate sides;
- 2,501 gardens.

That run took 451 s for 6 tiles on 2 workers. **The city run is not done** (337 tiles, about 100 s each): the
per-house Python loop should move to Rust or be vectorised first.

## Look ring 1 (p1, 14 Dec, 219 shots and 219 with yardPlants:0)

Shots are in `docs/screens/looks/yardplants/p1` and `p1off` (git-ignored).

What looks right:
- Pots stand on the ground, with soil at the rim and a plant in each. In Tabora, Madina and East Legon they are
  along the house walls and at the gates.
- Fruit trees and bed shrubs fill the yards. From the air in Tabora, the yards gain trees against p1off.
- I saw no pot or plant floating or sunk in the eye and foot views.

What was wrong, and the fix:
- **Ridges read as logs.** They were round cylinders, with pointed ends where the caps met the ground and steps
  between pieces (each piece was turned and sized on its own). They are now a low mound (0.235 m crest, 0.84 m
  wide, a cosine squared across) in pieces of one profile, with a rounded end at each end and the lip sunk 3 cm.
- **Bed shrubs came through compound walls.** Loose leaves of bougainvillea and hibiscus floated in front of the
  wall, seen from the other side (East Legon eye2). Beds now stand 0.3 m further off the wall, at the narrowest
  width class.
- **Cement pots looked like white buckets.** Bare cement is now four greys; painted ones are less bright.

Left alone, or not mine:
- compound-ground's garden soil shows a glossy sun highlight. I told them.
- The jerrycans read as plain boxes.
- A banana stool may stand under a mango crown (Tabora eye1); I can't tell from these angles.

Ring 2 (p2: the same views, after the fixes) is queued.

## Cost job 1 (14-15 Dec, High, 1920x1080, M3 Pro, uncapped; log in the keeper's measure/done)

**Pots and ridges, shown against hidden** (one page, 5 alternated pairs of 240 frames at each pose): between -0.14
and +0.19 ms. The largest were at the Legon blocks, +0.19 at 8 m and +0.13 at 30 m. Draws went up by 30 to 100
while shown, because each of the 14 models is a draw in each pass that draws it.

**Yard vegetation, by whole pages** (A as High against B with yardPlants:0, A B B A): page-to-page noise
(-2.5 to +0.6 ms) hides the cost. One A page at nima-eye stalled at 34 ms, so its +21.6 is not a number.

What the yards add is plain:

| Pose | Plants loaded | Triangles in the plant lists | Draws |
|---|---|---|---|
| Nima | 57.6k → 114k | 242k → 301k | about +40 |
| Tabora | 32k → 85k | 90k → 392k | 484 → 517 |
| East Legon from 150 m | 96k → 153k | | 334 → 463 |

At tabora-12m, 36 shrubs draw near and 206 far, where there were none.

**The deal step crashed.** A YardFile was made before the wasm module was initialised in that page.
- The same race could happen in a worker, if a g_ file arrived before the kernel was ready.
- Fixed: `yardFile` now waits for the kit, and `yardKit` is one shared promise.

**Job 2 is queued** (`20261215T025252-yard-plants-cost2.sh`): the deal's ms per chunk, then the vegetation A/B over
8 pages (A B B A twice), now with the GPU timer and the CPU split per side.

## Look ring 2 (p2, 15 Dec, 219 shots)

What ring 1's fixes did:
- **Ridges** show as one piece now, with no seams (East Legon foot1, Legon houses, Madina).
- **Cement pots** now read as grey concrete (Tabora, East Legon).

What was still wrong, and the fix (to be seen in ring 3):
- **Ridges taper to points on a slope.** Each ridge was laid at its centre's height, so one end sank into sloping
  ground. Rust `foot_points` now lists the ground points along each ridge. The bdetail job reads the drawn ground
  there, and `pack_props` shears each piece to the slope between its two ends, so the mound stays upright and the
  crops stay straight.
- **A dark rim round the ridge foot reads as a trench** (Madina). The lowest 40% of a ridge's normals are now bent
  up (`footUp`, src/render/yardPlants.ts), so its foot shades like the soil.
- **Shrub leaves still came through compound walls** (East Legon y0 eye1). Beds now stand 1.2 m off the wall face
  (BED_PUSH 0.5) at crown width class 0, the narrowest. `push_shrub` now takes the width class directly.
- **A pot by a house wall sat half inside it** (East Legon y0 foot0). Each pot along a house now keeps its rim
  0.22 m off the house outline (`pot_pick`, RUN_OFF, POT_CLEAR).
- **Bare ridges with no crops by a chunk edge** (Legon houses y1, 16 m from the edge). Ridges were kept past the
  chunk edge but crops were not. Now a yard keeps all its records up to 40 m past its house's chunk (YARD_SPILL),
  in the nearest cell. accra-veg builds each cell's box from what stands in it, so culling is still right.
  compound-ground was told that their garden soil can now spill into the next chunk.

Seen and left: a banana stool behind a mango crown in Tabora is 4.5 m off it (TREE_SPACING); in the shot it is
perspective, not an overlap.

## Cost job 2 (15 Dec) and the one-page switch (16 Dec)

**Deal per chunk** (112 chunks, about 2,106 plants and 559 pots and ridge pieces a chunk), in the gen worker's wasm,
timed on the main thread:

| Step | Median | 90th | Max |
|---|---|---|---|
| Plants (deal and merge) | 0.14 ms | 0.20 ms | 0.28 ms |
| Pots and ridges (props) | 0.15 ms | 0.24 ms | 0.42 ms |

**Plants by whole pages: unusable.** Pages 2 and 3 of every A B B A ran at 21 to 35 ms and pages 1 and 4 at 12 to
15 ms, on both sides. The outer pages alone give a rough +0.5 to +0.8 ms (legonh-30m, tabora-12m, eastlegon-150m),
which is not a result.

To measure in one page, I added a live switch, used by the cost driver only:
- `AccraApi.yardShare(on)` tells the gen workers (protocol `GenYardShare`, `GenPool.setYardShare`) to turn the
  yards' plants off or back to the preset's, then rebuilds the loaded plant chunks (`streaming.refresh(['veg'], ...)`
  over the detail area).
- The driver's `vegLive` part runs 5 alternated pairs at each pose. Queued as
  `20261216T031215-yard-plants-cost3.sh`, together with look ring 4.

## Look ring 3 (p3, 16 Dec 03:02-03:10, 219 shots) and compound-ground's removal

Kobina removed compound-ground on 16 Dec: no worked soil under the gardens, no `class_at`, no yground job.
Ring 3 still showed their ground.

What ring 3 shows fixed:
- Ridges follow the slope with rounded ends and no dark rim (East Legon y1, Madina).
- The Legon houses garden by a chunk edge has its crops.
- Cement pots read as grey concrete.

What was still wrong, and the fix:
- **With no garden soil, the furrows would be the yard's own ground** (laterite, or lawn). Each ridge now carries its
  own furrow floor, 4 cm over its foot (1 cm over the ground), out to 0.52 m. Neighbouring ridges' floors overlap,
  so the whole bed is worked soil and the yard shows only round it. Terrain grass can still come through a bed on a
  lawn; nothing masks it now.
- **The pot by the house wall was still in the wall** (East Legon y0 foot0). The pipeline laid house runs off the
  outline simplified by 0.3 m. Each run now moves out by however far the true outline stands proud of its edge
  (yardplants.py `proud`). The seven district tiles were re-run into `public/data/v1/yardstage` (693 s, 1.36 MB gz:
  26,209 houses, 58,518 tree spots, 108,754 beds, 74,361 runs, 14,226 gate sides, 2,997 gardens). Job cost3 copies
  them into `public/data/v1/packs` as its first step, so the copy doesn't happen under another session's job.
- **A few leaves on the compound wall** (East Legon y0 eye1), probably the gate bougainvillea, whose spot is 1 m
  inside the wall. Gate shrubs now stand GATE_IN 0.7 m further in, at width class 1.

Comments that named compound-ground now name the waste bins.

## Waste bins and yard plants share the ground (15 Dec)

yard-bins found a gate shrub growing through a bin in Nima. They now keep gate bins 3.15 m from the gate's middle.
For the bins along the walls I added `yardTaken(j)` (src/gen/yardPlants.ts; Rust `taken_len` / `taken_ptr`):
- one circle (x, y, radius) for each ground plant and pot the chunk's buildings are dealt: a shrub by its spread
  (0.3 to 1.2 m), a tree or palm 0.7 m round its trunk, a pot by its rim plus 5 cm;
- their bdetail job blocks those circles before it places bins. That call is their hunk.

yard-bins wired `yardTaken` and `yardGardens` into their bdetail job (their hunk). That made one job ask for the
same chunk's deal three times: the bins' ground, the gardens, and the pots. `dealOnce` (src/gen/yardPlants.ts) now
reuses the kit's last deal when the file, slice, key, size, share, level and packed edits all match. Each caller reads
its results before its next await, so no other job's deal can come between. `yardForget()` drops the reused deal, so
the cost driver times a real deal on every call. The Rust gains `plants_len`.

compound-ground now asks for the gardens of its chunk and its 8 neighbours each job, so a garden's soil crosses a
chunk edge. That was up to 9 full deals just to read rectangles. `yardGardens` now calls Rust `deal_gardens`, which
deals only the garden spots and gives the same rectangles bit for bit (`cargo test gardens_only`: 400 made-up houses,
shares 0.6/1/1.7, levels 1 to 3). Where the kit's last full deal was the same chunk, it reads that deal's gardens.

(Fixed since: the gap below is closed by YARD_SPILL; see ring 2.)
Known gap: a plant whose spot falls outside its building's chunk is dropped (the deal keeps records inside the
chunk). A few plants at chunk edges are lost; nothing is drawn twice.

## What is where

**Fruit trees**
- What: mango and orange (Eden, with fruit), coconut (palm model 113).
- Made by: the deal, merged into the chunk's vegetation records.
- Drawn as: trees, with their own levels of detail, impostors, shadows, wind and collision.
- Presets: all four. Low deals 0.6 of the rates.

**Banana and plantain, beds, climbers, crops**
- What: banana and plantain stools (1 to 4 suckers each); beds along the walls (hibiscus, croton, ixora, duranta,
  ti, dracaena, copperleaf, allamanda); bougainvillea at gates; garden crops (cassava, cocoyam, plantain).
- Made by: the deal, as vegetation records of the shrub kinds.
- Drawn as: shrubs, from the shrubs' atlas.
- Presets: Medium and up (`yardShrubs`).

**Pots and garden ridges**
- What: cement and plastic pots, cut jerrycans and tyres, each with a plant (snake plant, croton, ti, areca, sago,
  agave, fern, caladium or dracaena); the ridges of a garden.
- Made by: the deal in the building detail job, as records ready to draw (a colour and a matrix each).
- Drawn as: `src/render/yardPlants.ts`, instanced, in the props kit's material and scans. The soil is anti-tiled.
- Presets: High (300 m) and Ultra (450 m).

**Garden rectangles**
- Made by: `yardGardens()`, for the compound-ground session's garden soil.
- Drawn as: compound-ground's own layer, on the presets that draw it.

The same inputs give the same plants in every job (veg, collide, bdetail, yground).

The decisions per plant are unchanged:
- **Fruit trees are vegetation records, not props.**
- **Pawpaw, avocado and guava** need leaf sources. Asked.
- **The ornamentals** are the painted shrub atlas of 4 Nov, which falls short of his rule on photo textures. I asked
  whether hibiscus and bougainvillea move to photo cards.
- **Maize, pepper, okra, garden eggs and tomato** have no source. Asked.
- **Agave stands in for aloe** until he says otherwise.
- **His drive's banana, Tropical Vegetation, Ti shrub and Tender Coconut sets** have no licence, so they are not used.

## Quality (`src/core/quality.ts`)

| Field | Low | Medium | High | Ultra |
|---|---|---|---|---|
| `yardPlants` (share of the rates) | 0.6 | 1 | 1 | 1 |
| `yardShrubs` | false | true | true | true |
| `yardPots` (m) | 0 | 0 | 300 | 450 |

Within 0.15 of the `yardPots` range (45 m on High, 68 m on Ultra) a pot is the full model. Beyond it, a pot is a
six-sided form with its soil in it, so the plants in pots never stand on air. The field comments still say "not
measured yet".

## Editor

A building's Properties has a **Yard plants** section (`src/editor/panels/yardPlants.tsx`):
- **Planted**: as generated, yes or no.
- **How thick**: 0 to 2.
- **Garden**: as generated, yes or no.
- **Kinds**: 13 checkboxes.

These are kept as `BuildingEdit.yardPlants`, `yardDensity`, `yardKinds` and `yardGarden`. An edit deals the block's
plants again (`veg`), as well as the layers the buildings already rebuild: `bdetail` (the pots), `yground` (the
gardens) and `collide`.

Single yard plants are now edited like any other plant. The yards' records go into the chunk *before* the editor's
plant edits (the order changed in `gen.worker.ts`). Taking one out, moving it and changing it go through the existing
plant edit, keyed by the plant's spot on the grid. One known edge: if a building's yard settings change afterwards,
its plants are dealt again, and an old "removed" spot may then miss or hit another plant. **None of this has been tried
in the editor yet.**

## Files

Mine, all new:
- `pipeline/accra_pipeline/yardplants.py`: the yard spots, one `g_i_j.bin` per pack tile. Run it as
  `cd pipeline; YARDPLANTS_PACKS=11_3,... YARDPLANTS_OUT=... uv run python -m accra_pipeline.yardplants`.
- `wasm/accra-gen/src/yardplants.rs`: `YardFile` and `YardPlants` (deal, merge, pack_props, gardens).
- `src/gen/yardPlants.ts`: the workers' hand-over (`yardMerge`, `yardProps`, `yardGardens`, `YARD_KINDS`).
- `src/render/yardPlants.ts`: the pots and ridges (`YardPots`, `yardPropsSink`, the soil material).
- `src/editor/panels/yardPlants.tsx`: the Properties section, its data and its edit.
- `tools/looks/yardplants.mjs` and `tools/looks/yardplantsprof.mjs`: the look and cost drivers.
- `tools/vite.yardplants.config.ts`: the jobs' server on :5347 and :5348, with no HMR. YP_ROOT points it at a copy
  of src.
- `docs/worklog/yard-plants-session.md`: this file.

My hunks in shared files. Each was a small, separate edit; commit them by hunks:
- `wasm/accra-gen/src/lib.rs`: `pub mod yardplants;`.
- `src/core/quality.ts`:
  - the three fields and their comments in the interface, after `acUnits`;
  - `yardPlants`, `yardShrubs` and `yardPots` in each of the four presets.
- `src/data/worldEdits.ts`: `BuildingEdit.yardPlants?`, `yardDensity?`, `yardKinds?` and `yardGarden?`, after
  `tankDeck`.
- `src/workers/protocol.ts`:
  - `GenInit.yardPlants?`, `yardShrubs?` and `yardPots?`;
  - `GenChunkResult.yardPots?`, named so to stay apart from compound-ground's `yard`.
- `src/workers/gen.worker.ts`:
  - the import, `yardPlantsShare` and `yardPlantsLevel`, `yardJob()` and `withYards()`;
  - in the veg job and the collide job, the yards put in before `editPlants` (`vegOn`, `plantsOn`);
  - in bdetail, `yardRecs` and `yardProps(...)`, `yardPots: yardRecs` in the message and its transfer;
  - init sets the two values; flush calls `yardFlush()`.
- `src/stream/layers.ts`:
  - the `yardPropsSink` import;
  - in buildingDetailLayer's attach, `yardPropsSink.set(c.key, r.yardPots)` and its bytes;
  - in its detach, `yardPropsSink.set(c.key, null)`.
- `src/main.ts`:
  - the import and `AccraApi.yardPots`;
  - `yardPlants`, `yardShrubs` and `yardPots` in `pool.init`;
  - the `YardPots` made after `props.ac = acUnits`, then `yardPropsSink.attach`;
  - `api.yardPots = yardPots`;
  - `yardPots?.update(camera)` after `acUnits?.update`.
- `src/editor/panels/building.tsx`: the import, `...YARD_RESET` in the reset, and `yardPlantsSection(e)` after the
  aerials.
- `src/editor/modules/buildings.tsx`: the import, `...yardPlantsData(ed)`, `yardPlantsEdit(x, out)`, and
  `yardRegen(key)` after `regenBlock` in writeEdit.

`ATTRIBUTION.md`: nothing new. The models are built from the kit's primitives, and the textures are the props kit's
and the roads' scans, which are already credited.

## TypeScript left (CLAUDE.md rule 6)

- **`src/gen/yardPlants.ts`**: the hand-over only. One loop remains, for the drawn ground under each added record and
  each prop, because `terrain.drawnAt` is the TypeScript sampler. It moves when the sampler is in Rust.
- **`fill()` in `src/render/yardPlants.ts`**: a loop over the records held near the camera. It runs only on a refill
  (the chunks changed, the view changed, or the camera moved 8 m), not every frame. It stays TypeScript for now because
  the view test is the shared TypeScript `viewCull.keeps`. **A port to Rust (planes passed in) is open**, to be judged
  on the cost job's numbers.
- **`packEdits`**: four bytes a building, made from the editor's maps. This is glue.

## Open

- The look check and the perf-gate report (both queued).
- The city-wide g_ run, after the per-house loop is made faster.
- Waiting on Kobina's answers:
  - pawpaw, avocado and guava;
  - photo cards for the painted shrubs;
  - garden crops beyond cassava, cocoyam and plantain;
  - aloe.
- Not tried yet:
  - the Properties section and single-plant editing in the editor;
  - the soil's look on Low and Medium (no pots there).
