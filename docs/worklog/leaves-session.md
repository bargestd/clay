# Fallen leaves in the game (18 Dec 2026)

Kobina: "fall(en|ing) leaves should be something we can apply to plants/clusters of plants when we want ... controllable
through the properties panes. rust/wasm pls"; then "in the game on streets we don't need plenty leaves like we have in
the playground ... a reasonable range to randomise for and ensure it also performs well."

**State: built, checked as listed below, not committed. Nothing saved to world.json.**

## How it works
- A plant or planted area carries `leaves` in world.json (`PlantLeaves`, `src/data/worldEdits.ts`). Pane: "Fallen
  leaves" (`src/editor/panels/fallenLeaves.tsx`), one undo step for everything picked.
- `wasm/accra-veg/src/edits.rs` applies the plant edits and gives each plant its own amounts (`vary`, from its hash);
  the beds go to `src/workers/leaves.worker.ts` running the playground's own crate (`wasm/accra-leaves`, `game.rs`).
- `src/render/leaves.ts` draws: three rungs of single leaves, then the litter as a sheet on the ground.
- Defaults: ground .1, fall 2, spread 1.2, pile 0, vary .7. Ranges: ground 0-.4, fall 0-15, spread .5-2, pile 0-.2.
- `SHELTER` .6 in `game.rs`: the everyday sea breeze lifts nothing; a car or a storm does.
- Sculpting tells the leaves by `EditorHost.leavesGround`; the road bed's tiles by `groundMoved` in main.ts.

## Quality (low / medium / high / ultra)
leaves 400/1000/2200/3500, leafReach 14/20/28/36 m, leafAir 30/60/120/200, leafFar 50/70/100/140 m, leafSheet 0/0/1/1
(0: the far sheet carries heaps only). leaves 0: no module, worker or memory.

## Cost
`tools/leavesprof.mjs` (forty trees on one Osu street, on and off in turns, uncapped, M3 Pro, 1920x1080; Low 412x915 at
2.625). Median of 5 to 9 rounds x 240 frames, ms added:

| | under | street | over | away |
|---|---|---|---|---|
| high | +0.13 | +0.10 | +0.13 | +0.06 |
| ultra | +0.19 | +0.18 | +0.15 | +0.11 |
| medium (leafSheet 0) | +0.03 | +0.04 | | |
| low (leafSheet 0) | +0.06 | +0.19 | | |
| high, every slider up | about 0 | +0.6 to +0.8 | +0.23 | |

- Differences under about 0.3 ms are near the noise. Slider-max on the street read +1.05 and +1.32 before the far
  sheet lost its rotten sample, then +0.59 (leafFar 120) and +0.77 (60) in the one clean pair after it. leafFar does not
  drive it, so High keeps 100. Runs whose "off" is 18 ms or more had the machine slowed by other sessions: not used.
- Page 0.03 ms a frame, worker under 0.2 ms a step, programs flat, 32 to 33 MB. Painting a leaf kind 110 to 205 ms, in
  the worker, once. High's own frame is 13 ms at these poses without leaves, over its 7 ms gate.
- editcheck: 774 chunks, 5,708,427 plants, 0 differ; TypeScript 4.6, Rust 1.4 ms a chunk.

## Looked at
High: near, street, 12/25/60/150 m down, 30 m oblique, default and slider-max; night, rain; ground lowered 1.2 m; palms
and shrubs. Low, Medium, Ultra: near and street. Playground before and after the shaders moved. A car was a moving box fed
to the page's own car path (lifted to the cap of 120, 12 left in the air 4 s later), counted, not seen close up.
The dark slit at the wall's foot by (4407,-5166) is the wall's: it is there with the leaves off.

## Open
- A real driven car seen close; planted areas' leaves seen (only counted: 60 beds); the bench flight.
- At slider-max the heap under a tree has a fairly round edge.

## 21 Dec 2026: road-side trees only, and lighter pictures

Kobina: default leaves on every tree (3.76 M) was too much; "add fallen leaves to only the plant that had the previous
flat texture (only road side trees)".

- `Quality.leafTrees` (1 on every preset): road-side trees (crown + 1 m over a road-pack surface; wasm/accra-veg
  edits.rs `road_mask` fills the chunk's surfaces at 2 m, `default_beds` tests each tree) get the default leaves unless
  set off in Properties (`PlantLeaves.off`). 312,388 of 3,755,900 trees, at most 664 in a chunk, 0.12 ms a chunk in the
  generation worker (tools/veg/editcheck.mjs). The painted ROAD_LEAVES and the canopy atlas are off with it.
  Not covered: editor-drawn roads; roads in the next chunk for a tree on a chunk's edge.
- `Quality.leafTex` (Low 1, Medium 1, High 0, Ultra 0): the leaf pictures sent up from their half-size level. Leaves'
  GPU memory 62 MB -> 17 MB on Low and Medium.
- Frame, leaves on vs off on the same page (tools/leavesprof.mjs --plain, 5-7 rounds x 240 frames, M3 Pro 1920x1080,
  Low 412x915; Kobina's Brave held the GPU at ~60% the whole time, frames ~twice usual, so read the deltas only):
  High bench +0.33/+0.01..., under -0.07/+0.01, street +0.06/+0.21, away 0.00/+0.06; Low and Medium within +-0.05;
  Ultra under +0.28/+0.80/+1.09, street +0.10/+0.19, away +0.19. Draw calls +3 to +6, programs flat.
- Look: Osu street (4406, -5146), High: eye level four ways, under, street, two road-side trees, top 25/60/150, oblique
  30 m. Leaves scattered sparsely on the road under an overhanging crown and in the yards; no painted leaves left.

## 21 Dec 2026 (later): faster, and the last TypeScript loops in Rust

Kobina: "boost perf everywhere ... move all that can be rust to rust and make the rust code itself faster."

What the leaves cost on the GPU, found by drawing a part N times a frame (tools/leavesprof.mjs `--times=9 --parts=`; a
plain on/off pair swung +-0.8 ms on Ultra's 25-29 ms frame, so the earlier +0.3..1.1 ms under trees was noise): 8 extra
passes of every single leaf under trees +0.38 ms Ultra, +0.56 High, i.e. 0.05-0.07 ms a pass (2,030 leaves at the
nearest level); the sheet's 8 extra passes 0.0 (under 0.01 ms a pass). Nothing on the GPU worth trading the look for.

Rust (wasm/accra-leaves game.rs, paint.rs):
- Every map and set on whole-number keys hashed by a small multiply-and-turn hasher (`Fx`), not SipHash.
- The near beds' 8 m grid laid out by one sort into a flat list (cell -> run), no Vec a cell; rebuilt each 4 m moved.
- Nothing allocated a step: the triangles-over scratch, the wanted set, the vehicles near, the leaves going up and the
  stirred tiles reused; the Debug pane's lying count summed every 16 steps, not every frame.
- Order fixed where a map's order leaked out: chunks by key, what is to be laid and the lying tiles by distance then
  place. The output no longer depends on the hasher.
- The reply put together in Rust (`reply`): the lists, the corners asked for and the sheets' heights owed (a queue with a
  flag a slot, where the worker kept an array searched with `includes` and sliced each frame).
- The game's own vehicles' speeds from their last places (`game_cars`, was leaves.ts `cars`), in doubles as before.
- The litter's stamps only across each leaf's own columns in a row (two pixels' margin, every pixel still tested), and
  the pictures' smaller levels made without first copying the whole picture (`mips_into`).
- With Quality.leafTex >= 1 the worker no longer copies and sends the pictures' first level, which the page never uses
  (5.7 MB a kind of leaf on Low and Medium).

Proof (tools/leaves/replay.mjs: the page's messages to the worker recorded on a 900-frame walk down the Osu street and
under a tree on Ultra, replayed through two builds in node, the worker's own calls made each build's way):
- Against the old Rust with only the order fixes added: 892 frames, 2.80 M words of leaves, every lying, flying and sheet
  list and every corner asked the same; only the Debug count of lying leaves differs (refreshed every 16 steps).
- Against the game's build before today: the same but for one frame's lying list (two tiles at the same distance, in the
  old map's order).
- Pictures: all 8 kinds' colour, relief, litter and all their levels the same to the byte.
- Vehicle speeds: 185,439 random ones the same as the TypeScript's to the bit.

Speed (node, same recording, builds in turns, median of 7): the worker's frame 36.8 -> 27.0 us (-27%); 99% of frames
395 -> 270 us; the slowest 748 -> 566 us. Painting all 8 kinds 910 -> 726 ms (median of 6; once a kind, in the worker).
What is left of the painting is the litter's per-pixel sums; faster forms of them change bytes, so they were left.

TypeScript left in the leaves and why: leaves.ts `grounds` (walks three.js meshes, reads their bounding spheres and
matrices, posts them), `answer` (the terrain kernel's own wasm `drawn_at`, called per corner asked: a loop of wasm
calls), `heard`/`putHeights`/`painted` (copies into GL buffers and textures: GL calls), `bedAt` (the editor's
Properties, once a click, over the loaded beds); leaves.worker.ts (views over wasm memory and one copy each way).
