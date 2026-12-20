# Hawkers: what they carry, and how they sell (session market-hawkers, 19 Dec 2026)

A side session of [markets-session.md](markets-session.md). It owns `tools/trade/hawkers/`,
`pipeline/cache/trade/hawkers/`, `wasm/accra-sim/src/hawk.rs` and its hooks in `ped.rs`, `lib.rs`, `out.rs`, `game.rs`, `veh.rs`,
and thin lines in `src/npc/layout.ts`, `src/npc/life.ts`, `src/workers/sim.worker.ts`. Nothing committed, no game page
opened, nothing measured in the game: those are the main session's.

## The goods

| File | What it does |
|---|---|
| `tools/trade/hawkers/labels.py` | the prints: CHALE pure water, drinks, plantain chips, sugar bread, maize. All invented |
| `tools/trade/hawkers/bake.py` | Blender: bottles, sachets, packs, loaves, basket modelled, their pictures and normals baked |
| `tools/trade/hawkers/hawkers.py` | the one layer, every piece near and mid, `pieces.json` |
| `tools/trade/hawkers/recipes.json` | `hawker-base`: water bags (booths), ice chest (stands), stool (market), a basin on it |

```bash
uv run --no-project --with numpy --with pillow python tools/trade/hawkers/hawkers.py
```

| Piece | Near, triangles | Mid | Size |
|---|---|---|---|
| `head-ring` | 144 | 56 | 0.17 x 0.04 x 0.17 m |
| `load-water` | 785 | 252 | 0.47 x 0.34 x 0.47 m |
| `load-sachets` | 382 | 100 | 0.47 x 0.23 x 0.47 m |
| `load-drinks` | 770 | 288 | 0.45 x 0.25 x 0.45 m |
| `load-chips` | 504 | 148 | 0.44 x 0.29 x 0.45 m |
| `load-bread` | 264 | 144 | 0.52 x 0.36 x 0.52 m |
| `load-bofrot` | 818 | 251 | 0.48 x 0.38 x 0.37 m |
| `load-nkate` | 780 | 146 | 0.43 x 0.11 x 0.42 m |
| `load-yams` | 680 | 228 | 0.54 x 0.37 x 0.54 m |
| `load-sack` | 216 | 68 | 0.80 x 0.24 x 0.43 m |
| `bofrot-heap` | 860 | 153 | 0.35 x 0.23 x 0.31 m |
| `nkate-heap` | 760 | 120 | 0.39 x 0.12 x 0.26 m |

Looked at in Blender (Cycles), never in the game. Near: every piece from the front, high, back, side and below. Mid: the
front and high for all twelve; back and side too for water, drinks, chips, sachets and sack; the whole ring for the two
heaps, the nkate tray and the bofrot box. Found and fixed: floating balls and shards, a hollow heap, black bottle tops
at mid, mirrored chips packs at mid, black tray and basket floors, a smeared sack print.

The loads' foot (y 0) is the underside that rests on the head ring. The heaps' foot is the tray or the box floor.

## Close up: bottles, sachets, bofrot, nkate cake (20 Dec 2026)

Kobina, with seven pictures: the bottles "don't look like bottles ... all bottles look alike and lack character", the
sachet water "looks flat. and not like water in transparent plastic. we should have chilled (refrigerated) option at
various degrees", the bofrot "very close doesn't look like a ball. and the texture is flat". And: the only waters are Fire
Spring (sachets) and Royal Belvik (sachets, and the only bottled water).

- **A close level** (`Quality.tradeClose`: low 0, medium 0, high 9, ultra 14 m). Its own pack, downloaded only where it
  is on: `trade_close.bin` and three KTX2 textures, 6.8 MB. Nine pieces (`tools/trade/hawkers/close.py`): the basins of
  water, drinks and sachets, the bofrot box and heap, the plate of nkate cake, the three rows of bottles at the drinks
  stands. Six bottles of their own shape, cap, collar and label (`bottles.py`, `labels.py`), thick-walled, with the
  drink's level in the neck. Bofrot: balls of 28 by 11 with a crust in relief. Nkate cake: nuts in relief.
- **Clear plastic** (`src/render/tradeClose.ts`): the view is bent in through the wall and out again, dimmed by the
  drink's colour over the way it goes, with sky or lit ground behind it; print is ink on the wall, seen through the water
  from behind. No extra pass, no read of the frame.
- **Chilled in four steps**: not chilled, cool, cold (beads, some run), iced (frost, a white core). A stand picks its own
  by its seed, or it is set in the editor (Properties, "Chilled"; world.json `stands` `chill`), a hawker's by the hawker.
- **Loads sat on no head.** The crown was one height (1.70 m) for everybody. Adam's bodies are 1.59 to 1.81 m to it, so
  women's loads hung 5 to 11 cm in the air and a tall man's sank into him. It is now each body's own: the head joint of
  `humans/index.json` + 0.149 m (measured on the ten: 0.142 to 0.158), in `life.ts` `crowns`.
- The carried bofrot box's panes are the near level's mesh and keep its material (`tradeLoads.ts`): with the bottles' shading
  they come out opaque white.

### Checks

- In the game on High (`tools/look/run.html`): three drinks stands all round at 1.5 m, at 8 and 12 m, a timber booth; all
  nine loads on people from front, side and back, water, drinks, sachets, bofrot at 5 m too; a stand and two loads at night.
  The later shots have no roads or buildings: the roads' port in progress in another session had stopped `gen.worker.ts`.
- After that: the bofrot's torn seam made softer (it read as a vein). Seen on the playground only.
- On the playground: `closeshots.mjs` (nine pieces, seventeen views, four chill steps), `standshots.mjs` (the swap by
  distance: close at 7 m, near at 12 m).
- `hawkcheck` at the eight places with the third level, 600 s each, one seed: ok. accra-trade 14 tests, accra-sim 8: pass.
  `common.py check hawkers`: no faults. `tsc`: 0 errors.

### Perf: the close level

```
Scales with: stands within 9 m (High) or 14 m (Ultra), and the hawkers' loads within it (cap: Quality.hawkers)
Triangles: up to 21,900 for a basin of water, 18,300 of drinks, 7,500 of sachets, 8,800 bofrot box, 6,500 a row of bottles
Draws: one a piece and part on show. No shadow of its own (the middle level casts).
Download: +6.8 MB on High and Ultra, 0 on Low and Medium. trade.bin +0.1 MB everywhere.
Main thread: the near lists are made again each 1.5 m walked while a stand is in reach; nothing else is added
Not measured: the frame, on any preset; the close shader up close filling the screen is the worst case
```

TypeScript left: `tradeClose.ts` (a material), and lines in `trade.ts`, `tradeLoads.ts` and `life.ts` that hand geometry
and uniforms to three.js. The lists are made in Rust (`accra-trade` `set_close`, `accra-sim` `load_close`).

## The simulation (`wasm/accra-sim/src/hawk.rs`)

- **Groups at red lights.** At most eight groups of two to four, on signalled approaches within 220 m, nearest first;
  which approaches have one is a hash of the approach (three in four by day, one in four at night), so a junction keeps
  its sellers. They wait a few metres back from the stop line on the verge, or on the median of a one-way carriageway.
  A red with over 11 s left and a car standing: out to the road's edge, back along the queue, 5 to 15 s at a window,
  the next window. Every other one goes in between the two lanes when there are two and over 24 s are left; they cross
  by the gap before the first car or between two bumpers, go no further back than they have time to return from, and turn
  back with 11 s left. Under 3 s left, or not red: off the road where they are. Somebody caught between two lanes stands
  still there until there is a gap (drivers see them as anyone in their way).
- **Where there is no group.** Two roads are often mapped closer than their widths, and a verge then lies on the other
  road. A place, and each metre of the two lines from it, is refused when another road's carriageway covers it; an
  approach with under 8 m left has no group, and is remembered as refused until the roads are edited.
- **Drivers.** Nobody begins a lane change beside a hawker, and one under way goes no further into them (`veh.rs`, two
  places, both skipped when no hawker is out). A hawker gives way to a long vehicle by where its corner is, not its
  middle line: a bus swinging back into its lane reached 0.45 m further.
- **On foot.** On busy streets and in markets a few carry goods to sell. Porters (sacks, yams) only in markets and
  inside the circles of `set_porters`. Nobody else carries a load: the 14% of women and 3% of men of before are off.
- **Stands.** `set_stands` puts a seller and customers where each stand says; traffic.bin's 460 stall spots stay empty
  from the first call on.
- **Cost.** Groups are looked for every two seconds; a waiting hawker looks at the light four times a second; one on the
  road walks the vehicles of that one road. Fixed arrays, nothing allocated in a step. Cap 0: none of it runs.

### Checks

`hawkcheck` (`wasm/accra-sim/examples/hawkcheck.rs`): eight places with lights, four seeds each, 600 s a run, 700
vehicles, a cap of 20: 32 runs, all ok. In none is a hawker inside a vehicle going over 0.5 m/s, on the road over 2 s
after their light left red, over the cap, or named twice in the lists; forty stands move and go with their people. In one
run somebody stood caught between two lanes for 25 steps (1.3 s) after the red. Only the first seed was tuned on.

Later the same day a stand became 19 floats (the seller's floor). The eight places were run again on the first seed, each
stand with its own foot and floor: all ok, every seller on their floor and every customer at the foot. The three other
seeds and the step's time are from before that change.

| Check, same place and seed | Before | After |
|---|---|---|
| `cargo test --release --lib` | 4 passed | 8 passed (4 new, hawk.rs) |
| trafficcheck: stop lines crossed on red | 0 | 0 |
| trafficcheck: people inside a vehicle, samples | 41 of 46,070 | 22 of 37,317 |
| trafficcheck: moving vehicles driven into another | 51 (26 pairs) | 54 (28 pairs) |
| streetcheck: walkers past the room beside their road | 1.1% | 1.1% |
| streetcheck: inside a parked car; one standing still | 0; 16 | 1; 21 (of 118,600) |
| mindcheck, all places: standing over 60 s; loops; horns a minute | 30.8; 0.12; 40.4 | 31.7; 0.23; 43.7 |
| crowdcheck, four seeds: people inside each other, mean | 934 | 887 |
| sigcheck | | identical |

These checks run with no hawkers (their settings have no cap): what differs is that ordinary people carry nothing now,
which changes the pace of some and so the whole run after it. `mindnet record` differs for the same reason (sha1
013f5499 before, b01c7f4f after), and is not a proof either way. One seed each but crowdcheck: small differences are not
findings.

### The step's time

Native, this Mac, old and new in turns, six rounds, median of the rounds' medians (p99 likewise). Other sessions kept the
load at 12 to 18, so the p99s are theirs as much as ours.

| Where | Before | After |
|---|---|---|
| (1867, -6372), 600 people, 699 vehicles | 0.68 ms (p99 1.68) | 0.71 ms (p99 1.60) |
| (2080, -5850), 350 people, 699 vehicles | 0.61 ms (p99 1.55) | 0.61 ms (p99 1.51) |
| (3415, -1624), new crate: no hawkers or stands, then a cap of 20 and 40 stands (47 more people) | 0.55 ms (p99 1.37) | 0.55 ms (p99 1.39) |

```
Perf: hawkers, porters, people of the stands (simulation only)
Scales with: hawkers at lights (cap low 4, medium 8, high 14, ultra 20); stands sent (1,024 at most)
Frame: not measured (side session). Worker step, native: the table above, no difference outside the noise
Main thread: two calls that post an array, when the stands near the player change
Download: accra_sim_bg.wasm 635 -> 677 KB (677,281 bytes) before compression, since the build of 12 Dec (other sessions' uncommitted
  lines in the crate included); the goods' pack is the main session's
Not measured: anything in the game, the wasm step, the draw of the loads, other hardware
```

## For the main session

### `src/core/quality.ts` (yours)

```ts
  /** hawkers selling along the queues at red lights at most, in groups of two to four (wasm/accra-sim hawk.rs), and up to
   *  twice as many people on foot with a load on their head; taken out of `people`, not added to it. 0: none, and no
   *  load is drawn. Costs: docs/worklog/markets-hawkers.md */
  hawkers: number;
```

low 4, medium 8, high 14, ultra 20. `life.ts` reads it through a cast until the field is there (one line in the
constructor, `this.hawkers = …`: take the cast out then), and takes the loads' ranges from yours: near is `tradeNear`, far
the smaller of `trade` and `peopleRadius`.

### Calls on `StreetLife` (`src/npc/life.ts`)

- `setStands(d: Float32Array)`: (23 since the evening of 19 Dec: each customer's height too) 19 floats a stand (`STAND_F` in `layout.ts`): key (a whole number under 2^24, the same
  for the same stand each time), east, north, height, yaw (three's: 0 its front to the north, -Z), busy 0 to 1, the
  seller's x and z as in the recipe, the seller's pose (-1 none, 0 standing, 1 seated: stands until Adam has a seated
  clip), how many customers' places, then four of them x, z, and last how far the
  seller's floor is over the stand's foot (m; added to the seller's height, not the customers'). At most 1,024. Send it when the set near the player
  changes and after an editor move or delete. People of a stand that did not change stay; the others go at once.
- `setPorters(d: Float32Array)`: east, north, radius each, at most 64: stations, lorry parks, wholesale streets.

### What the snapshot says (`layout.ts` `H.load`, `H.bases`, `LOADS`)

One RGBA float texture, 256 wide, as for the people. Row 0 is the header:

- From float `H.load` (540): two levels of ten lists, each a start texel and a count: at `540 + 2 * (level * 10 + kind)`.
  Level 0 is within `tradeNear`, level 1 beyond it. Kind 0 is everyone with a load (draw `head-ring`), kinds 1 to 9 are
  `LOADS[kind]`. So: one instanced draw a kind and level, its count set from the header.
- A list holds the people's record starts, four to a texel: instance `i` reads texel `start + (i >> 2)`, component
  `i & 3`, which is the texel where that person's six-texel record begins. As the hairstyles' lists do (`H.hair`).
- At float `H.bases` (580) how many hawker groups there are, and from `H.base` (584) four floats each: x, height, z from
  the snapshot's origin (header `ox`, `oy`) and yaw: draw the recipe `hawker-base` there.

Where the head is, in the vertex shader (the same reads as `skinGlsl` in `src/npc/materials.ts`, one bone in place of
the weights). `lA` to `lD` are the person's texels 0 to 3:

```glsl
// bone: head 4, left hand 7, right hand 10. row: a whole clip row
void boneAt(float row, int bone, out vec4 r0, out vec4 r1, out vec4 r2) {
  float sk = floor((row + 0.5) / uAnimFrames), fr = row - sk * uAnimFrames, band = floor(fr / 2048.0);
  fr -= band * 2048.0;
  int x0 = int(band) * uAnimW;
  ivec2 c = ivec2(x0 + bone * 3, int(fr));
  r0 = texelFetch(uAnim, c, 0); r1 = texelFetch(uAnim, c + ivec2(1, 0), 0); r2 = texelFetch(uAnim, c + ivec2(2, 0), 0);
  if (sk > 0.5) { vec3 t = texelFetch(uAnim, ivec2(x0 + 18 * 3 + (int(sk) - 1) * 18 + bone, int(fr)), 0).xyz; r0.w = t.x; r1.w = t.y; r2.w = t.z; }
}
```

The clip's frame is `mod((uLifeTime - lC.w) * lC.z * 30.0, lC.y)` past row `lC.x`, mixed with the next frame; for a
quarter of a second after a change it is mixed from the old row `lD.x` by `clamp((uLifeTime - lD.w) * 4.0, 0.0, 1.0)`.
Then `p = vec3(dot(r0, q), dot(r1, q), dot(r2, q)) * lD.z`, turned by the yaw and put at `mix(lA.xyz, lB.xyz, uAlpha)`.
`q` is a point in the rest pose: the head's joint rests at (0, 1.511, 0.005), the crown about 0.19 above it. The hands'
joints rest at (0.228, 0.864, -0.005) and (-0.228, 0.864, -0.005).

For a load: take the head bone's POSITION from the clip (with `q` = the crown, (0, 1.70, 0.0, 1)) but keep the load
level: turn it by the yaw only, and add the piece's own vertex after the bone. A load that nods with the head spills.
The ring's foot goes 0.015 under the crown, the load's foot 0.03 over the ring's. These three heights are estimates from
the rig: hair and scarves stand higher. Set them by eye in the game.

The hair of a carrier is left out of the hairstyle cards (as under a cap).

### A fault found on the way

`veh.rs` `step_vehicles`, a vehicle whose edge ends nowhere (`nd == NONE`): index out of bounds, so the worker stops and
the street freezes. It is in HEAD too. One guard added (`nd != NONE &&`).

### `ATTRIBUTION.md` (yours)

- Plantain chips' picture: "Market Stock" by Francesco Coldesina, CC BY 4.0,
  https://sketchfab.com/3d-models/market-stock-d3959e2a0b6448c6b339cc0545af3d9b (`market_stock.glb`).
- Bofrot and nkate cake: Kobina's own pictures from his models folder. Yam skin, cloths: CC0 scans already in the project.

## What Adam needs

No clip of the 39 in the street pack is seated. The moves kit has going down into a squat and getting up again; the
drivers' pose leans back as in a car seat. None fits somebody at a stall. Wanted, made in Adam and baked into the street
pack: seated on a 0.45 m stool (idle, hands in the lap), and handing something over with one hand. Until then every
seller stands.

## The last loops to Rust (20 Dec 2026)

Kobina: "is there anything that can become rust/wasm". Five loops were left in the markets' TypeScript. Old and new side by
side on the city's 33,849 solids and the real ground: `node tools/trade/portcheck.mjs <old accra-trade build> --bench`, 0
numbers differ. Times are ns an item in Node, two runs, on a machine in use:

| What | Was | Now | Where |
|---|---|---|---|
| A stand a car knocked loose, each frame it lies there | 109-116 | 70-71 | `accra-trade` `loose` (no string or Map a frame any more) |
| The ground under a stand first seen | 256-324 | 225-260 | `MeshGround.heights`, one call a batch in place of up to 512 |
| A block's solids stood on the ground (collision job) | 293-329 | 272-311 | `accra-ground` `GroundMesh.stand` |
| The grass's boxes | 49 | 47 | `accra-trade` `press_boxes`, in the attributes' own layout |
| The hawkers' stores compared, 20 times a second | 14 | 63 | stays TypeScript: the call costs more than 32 comparisons |

Small gains: none of these was a load on the frame. Frame cost not measured.
Run in the game on High: at Makola 144 stands on their ground and 144 boxes for the grass; with `?game=1` the stands'
collision jobs 0.11 ms each and a loose stand placed by hand; no page errors. Not seen: a car really knocking one over.

## TypeScript left, and why

`tradeLoads.ts` `stores` (above: faster there). `trade.ts` `parseTrade` (three.js views on the file's own bytes: nothing is
copied or decoded) and three tables read once from `tradeKinds.json`. `gameProps.ts` `sendGameProps` and `standEdits` (the
editor's objects and colour strings into number rows, on an edit, never a frame).
`layout.ts` (the snapshot's addresses and the messages' types), two methods in `life.ts` and four lines in
`sim.worker.ts` that pass an array on to the simulation: messages between threads, which wasm cannot send.

## Still open

- Not seen in the game: the hawkers' stance at a car's window. A hawker holds nothing in the hands.
- The close level's frame cost.
- Everybody at a stand stands (above, "What Adam needs"), and selling is the talking clip.
- Some junctions have few hawkers: at (77, 1291) one approach of four has a place, where roads are mapped over each other.
- Near levels are up to 860 triangles, mid up to 288 (a third, not a sixth, for water and drinks: twelve bottles).
