# Waste bins session (14-15 Dec 2026)

Kobina's houses upgrade, part 2: waste bins in compounds and streets from his models, cheap and instanced, following
the AC units' pattern (`src/render/acUnits.ts`). Started by the keeper session; siblings roof-antennas (aerials),
compound-ground, yard-plants. Claims (PROP ids 41-44, salts 650-699, files) in the shared notes folder,
`bins-claims.md`. The first look job is queued with the keeper; nothing is judged done until its shots are seen.
Nothing committed.

## His models (read from /Volumes/Arx 1T, never written there)

| name | file | licence | as found | in the game's frame |
|---|---|---|---|---|
| wheelie | wheelie_bin_game_asset.glb | BLENDERBROCPT, CC BY 4.0 (file says) | 6,834 tris, 16 loose parts, black, grey lid, "CAPE TOWN 1945" + a portrait sticker | scaled to 1.07 m (240 L): 0.65 x 1.07 x 0.76 m |
| drv | trash_bin_drv.glb (the "(1)" copy is identical, md5) | romullus, **CC BY-SA 4.0** (file says): share-alike, Kobina to decide | 12,246 tris, one part, green, US hauler's logo + phone | as is: 0.54 x 0.99 x 0.64 m (140 L) |
| prop | Prop_Trash_Bin.zip | **none in the file: ask Kobina** | OBJ, 702 tris, 512 px colour map only, Z up, cm, UVs run to u 1.56 (repeat) | 0.59 x 1.03 x 0.62 m |
| skip | Dumpster Container - Game ready scan.zip | **none in the file: ask Kobina** | OBJ scan, 770 tris, 4k colour/normal/roughness/AO, Z up, cm, 2.1 m roll-off box | x1.6, long side along x: 3.39 x 1.57 x 1.96 m (10 m3, Accra's chain-lift skip size) |

The two dumpster zips differ only in their zip timestamps: the six files inside are byte-identical (md5).
No drum, pedal bin or litter model among his: the painted oil drum, the skip's refuse and the heaps of tied bags are
made in code (`tools/houses/binproc.py`).

## The pipeline (all run; outputs in `pipeline/cache/bins` and `public/textures`, both git-ignored)

1. `tools/houses/bins.py` (Blender): each model turned (never mirrored) to the props' frame, foot y 0, front -Z,
   centred; `<name>_src.bin` (ACS1, the remesher's input), `<name>_geo.bin` (BNG1), `dims.json`.
   `/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/houses/bins.py -- <dir>` (the OBJ zips unzipped into
   `<dir>/prop` and `<dir>/skip`; this run used the session's scratchpad).
2. `tools/houses/bintex.py`: a layer a model at 1024 (albedo RGBA, normal, ORM); logos painted out (wheelie text and
   sticker, DRV logo/name/phone; recycling arrows kept). **Paint mask in the albedo's alpha** (wheelie: all but its
   wheels and axle; DRV and prop: green texels; skip: blue paint; coverage 0.95, 0.84, 0.70, 0.65), the masked texels
   stored as grey detail at linear 0.214, so the shader paints any colour: `paint * tex / 0.214`.
3. `tools/houses/binremesh` (a copy of acremesh, `wasm/remesh-core` as it is, texture size from the file, wrap
   repeat, alpha_mode 2 so the mask survives the bake): wheelie near 1,761 tris (from 6,834, deviation 2.7 mm), DRV
   near 2,000 (from 12,246, 6.9 mm), baked 1024; middles: wheelie 316, DRV 360, prop 163, skip 146, baked 256. At
   ~200 tris the wheels went blobby or spiky: rejected. The middle's wheels are still soft, so the near range is 18 m
   on High, not 12. Built with `CARGO_TARGET_DIR=tools/houses/acremesh/target nice -n 19 cargo build --release -j 4
   --manifest-path tools/houses/binremesh/Cargo.toml`; run `binremesh <dir> <model> <triangles> <size> <tag>`.
4. `tools/houses/binproc.py`: drum (near 1,008 / mid 308 / far 24 tris), heap of bags (1,538 / 458 / 40), skip fill
   (2,078 / 602); vertex colours, gloss, occlusion; bags 42% black, then blue, white, pink, green, red, beige, brown.
5. `tools/houses/binfar.py` (Blender, Cycles emission): front/back/side/top pictures of each middle level, colour and
   mask passes, 128 px; `far.json` (each box's bounds).
6. `tools/houses/binpack.py`: `bins.bin` (610 KB, 18 meshes: near, middle, far of six models; far boxes of 10 tris
   reading the far atlas' quarters), `bins_{albedo 818 KB, normal 548, orm 152}.ktx2` (colour 1024 px, the others
   512), `binmid_*` (256 px, 347 KB), `binfar_albedo.ktx2` (24 KB). About 2.5 MB to download.

## In the game

- **Placement, Rust** (`wasm/accra-gen/src/bins.rs`, a child module of yard.rs: one line at yard.rs's end; it reads
  the Yard's gathered walls, outlines and road edges and asks its `room`, and changes nothing of it). One call a
  building-detail job (`BinSites.buildings`, then `finish`), glue `src/gen/wasteBins.ts`. Rates, all **estimates**
  (no counts from pictures yet):
  - gate bins: a 240 L wheelie (55%), the small one (15%) or a plastic bin (30%) outside a house's gate on the verge
    beside the pier, only where no road edge is between the wall and the bin's front and no corner of it is on a road
    surface (carriageway, pavement, deck, median; a laterite shoulder is allowed); else just inside, 0.5 m in (past a
    sliding leaf's run, beside the pier, clear of a swing leaf). Planned 55%, estate 60%, commercial 30%, informal
    15%, industrial 20%, sparse 25% of gates; one in five of those has two bins. Colours: Zoomlion green 40%, black
    10%, grey 22%, deep green 10%, blue 10%, then maroon, yellow, light grey.
  - yard bins: a small wheelie, plastic bin or drum (informal: drums 60%) against a back or side wall 0.3 m off, the
    spot farthest from the front, 1.8 m clear of the door and 2.2 m of the yard tanks' spot; informal 60% of houses,
    others 30-45%.
  - shop drums: a painted oil drum at the front of 30% of mixed buildings and kiosks, off the road.
  - skips: by 70% of markets, along a wall, a metre off; and at junctions (ends of three or more carriageway centre
    lines), a chunk's share by its buildings' contexts (per km2: informal 6, commercial 4, industrial 2, planned 1.5,
    estate 1, sparse 0.3), on a corner past the road's last edge; heaps of bags at one end 75%, at both ends 35%.
  - every footprint is checked free of compound walls, outlines, road edges and what was placed, then blocked
    (`Yard::block`) for what comes after.
  - each record stands on the drawn ground (`terrain.drawnAt`, the lowest of its middle and four corners: on a slope
    its foot goes into the ground on the high side, so it never floats). The compound-ground session confirmed the
    yards' relief is in their shading only, so the drawn ground is where a bin stands.
  - tests: `cargo test --lib bins` in `wasm/accra-gen` (a gate bin on the verge between the wall and the road, off the
    road; a yard bin against the back wall).
- **Level choice, Rust on the page** (`wasm/accra-bins`, 31 KB, a new crate in `tools/build-wasm.mjs`): each record's
  instance (matrix, paint colour, age) is made once as its chunk arrives; `select` sorts them into 18 lists (six
  models, three levels) on a refresh (8 m of travel, a new view, a chunk in or out), never a frame; the page copies
  each list once through a view of wasm memory. Tests: `cargo test` in `wasm/accra-bins`.
- **Renderer** `src/render/wasteBins.ts`: one program (a standard material on texture arrays, `customProgramCacheKey`
  'waste-bins'), three materials (near, middle, far textures), 18 instanced meshes at most; near and middle cast
  shadows with the props, far none; the far boxes are alpha-cut to the outline (the only `discard`, on 10-triangle
  boxes). Paint and age are in the fragment shader: the plastic faded and chalky with age, steel (the skip, the drum)
  rusting where its paint has gone, grime at the foot, harmattan dust on what faces up; the street lights at night.
  The vertices are two views of the file's bytes (floats and bytes), with no parsing loop. No dithered fade between
  levels (the AC units and aerials have none either): the swaps are to be watched for in the look shots.
- **`Quality.wasteBins`**: Low 0, Medium 0 (no building detail runs there at all: m5 false), High 18, Ultra 25 (m of
  the near level; skips and heaps 1.5x; middle to 4x; far to 150 m, skips and heaps 250 m). 0: no module, no
  download, no placement, no draws.
- **Side effect to know**: with bins on, the generation worker gathers the compound Yard (walls, outlines, road
  surfaces) on every building-detail job; before, only the carports did, and they are off on every preset. The
  porches gather the same Yard themselves (`balconyChunk.ts`) and now find it already gathered, with the road surfaces
  in it and the bins blocked into it: a porch keeps clear of a road edge and of a bin by its door. To be looked at in
  the porches' shots.

## 15 Dec: one bin, ZoomRat, Chale City, the asset library

Kobina, 15 Dec: "for the plastic bins. I want us to use one, that we can instance only one mesh but then add a different
color for each one we place. the we can color different't when we select it. Also we have a city logo now. let's use use
it where necessary and we have a name for the City's Waste management. Call ZoomRat and make a simple logo sans serif
logo type for it." Then: "I also want to be able to place these as assets from the assets browser. I hope we have that
for the ACs as well" (they were not: only an old coded wheelie was a card).

- **One plastic bin.** Models are now 0 the wheelie, 1 the skip, 2 the drum, 3 the heap (binpack.py: twelve meshes,
  bins.bin 610 -> 380 KB, textures 1.8 -> 1.1 MB; accra-bins MODELS 4; bins.rs: every gate bin the wheelie, a yard bin
  the wheelie or (40%) a drum, as before). The small DRV wheelie and the plastic bin are dropped, and with them the
  BY-SA question and one unknown licence. Each bin keeps a paint of its own (the city's from the palette, a placed
  one the colour picked).
- **ZoomRat** (`tools/brand/zoomrat.py`): the wordmark in Poppins Bold (OFL), outlines, green #1F8A4C and white, SVG
  and 2048 px PNG in `public/brand/`. The Chale City logo (his two pictures) copied there as `chale-city.png` and
  `chale-city-white.png`.
- **Printed on the bins** (`tools/houses/binprint.py` -> `public/textures/bins_print.bin`, 512 x 256 one channel, 128
  KB, GPU mipmaps): in white on the paint, the wheelie's front (-Z; its wheels are at +Z) the logo over the name, the
  skip's two long sides the logo left of the name as each side is seen. In the shader in the model's own metres, two
  fetches a bin pixel, kept only inside each mark's box, on the paint and on faces turned that way; aged with the bin.
  The drum (households') and the heap carry nothing.
- **The asset library** (`src/render/gameProps.ts`, new): cards in Accra utilities for the ZoomRat wheelie, the
  oil-drum bin, the ZoomRat skip, a heap of bags, and the AC units: split unit, split unit on wall brackets,
  commercial condenser. A card places as any asset (world.json `assets`), but the placement goes to the renderer
  that draws the city's own (`WasteBins.setPlaced` -> accra-bins `set_placed`, 8 floats a record with its colour and
  size; `AcUnits.set` under key -71): the same mesh, levels and material, no draw of its own. The editor's pick and
  selection box use a box per kind; a drag moves it live. Its Properties' Paint sets a bin's colour (not the AC
  units', the heap's). On Low and Medium (wasteBins and acUnits 0) placed ones are not drawn. The Roadside trade group
  now places the ZoomRat wheelie; the coded `accra/wheelie-bin` is no longer a card (still built for a placement that
  names it; world.json has none).
- **From the first look (b1, Nima only: the job stopped when the page reloaded under it):** a gate bin and the
  yard plants' gate shrub on one spot (both 2.3 m from the gate's middle): gate bins now start 3.15 m out
  (`GATE_PLANTS`). The skip's bags read as bright balls: duller colours (black the most), flatter and dented, less
  gloss (binproc.py; the same random draws, the other meshes unchanged). Wall beds against yard bins: the
  yard-plants session made `yardTaken(job)` (a circle a shrub, tree or pot, from the chunk centre) and I take it with
  `yardGardens(job)` in the bdetail job after `binsBegin` (`binsPlants`, bins.rs `plants`): every bin's box is kept
  clear of each circle and garden rectangle, 5 cm round (`clear_of_plants`, tested). Cost: none in deals: the
  yard-plants session's `dealOnce` makes yardTaken, yardGardens and its yardProps share one deal a bdetail job; only
  the Rust test per bin, to see in binprof's worker times. The
  keeper found Nima drum-heavy (94 drums to 169 plastic bins): a yard bin is now a drum in 4 of 10 informal yards and
  1 in 5 elsewhere (shop-front drums unchanged). The drum, skip and
  wheelie read right in scale and ageing; two ring shots were from behind a wall (the driver's framing).
- Not done: recolouring the **city's own** bins one by one in the editor (each has its palette colour; picking one
  would need the street-furniture kind of edit, by position in the chunk).

## Looks and measurements (the keeper's queue only)

- `tools/looks/wastebins.mjs` (look driver): each site down 25/60/150 and an oblique from 30 m; then the nearest of
  each kind to the place, shot at eye level all round (2.5 m off, skips 6 m), low (from 3 m, skips 6 m, at the
  camera's 1.7 m floor, aimed at the foot), 12/30/80/150 m, and down 25 m. It prints counts by kind within 300 m and each foot's height against the ground.
  `20261215T022823-yard-bins-look1.sh` ran (b1, Nima only, see 15 Dec above). Queued
  `20261215T030543-yard-bins-look2.sh` (b2, served with HMR off by `tools/vite.bins.config.ts`, port 5371): the `placed` scene first (library bins and ACs by Nima's skip, the prints
  close, both skip sides, the recolour, the pick), then Nima, Makola, Madina, Osu. Seen 16 Dec at full size:
  - **The library's bins were not drawn on the first placement** (row 9/25/90, skip sides: only the ACs and the city's
    own skip); they showed only after the recolour placed them again. Cause: `Props` hands every key to the bins'
    `set()`, the placed street lamps' key -1 (`src/traffic/placedPoles.ts`) among them, and the placed bins were kept
    under -1 too, so the lamps' update wiped them. Fixed: `PLACED_KEY = -7_101` in `src/render/wasteBins.ts`.
  - **The pick** gave the red wheelie at 5,552 m: `gamePropAt` inverted the frame matrix in place and used it again for
    the hit. Fixed with a second matrix.
  - **The driver's low and close shots** were aimed for a 0.6-0.85 m eye, but the free camera holds the eye at least
    1.7 m over the ground (`src/camera/freecam.ts` EYE): the bins sat at the frame's bottom edge and the low ring showed
    no feet. The driver now aims from the real eye; low shots from 3 m (skips 6 m) at the foot.
  - Wheelie prints (Chale City over ZoomRat, front) read cleanly on blue, green and the city's skips (both long sides,
    the wear on top of the print); **white ink all but vanished on the beige bin**. Fixed: near-black ink on a paint
    whose linear luminance is over 0.3 (beige, yellow, white), white on the rest.
  - Feet: in the eye-level rings (Nima, Madina, Makola, Osu) the wheelies' wheels and the drums' bases stand on the
    ground; no bin floats or sinks visibly. The keeper's numbers (foot against `groundAt`, the bicubic height, not the
    drawn one): min -0.10 m, median -0.01 to -0.02, max +0.07. To judge again in b3's low shots.
  - Two eye-level shots put the camera inside a wall (the ring at 2.5 m behind a bin against a house): the driver's
    placement, not a bin fault.
  - The recolour (red to purple, no rebuild of the rest) works; the purple shot shows it.
  Queued `20261216T031228-yard-bins-look3.sh` (b3) with all of the above. (It runs after yard-plants' cost3, which
  first rewrites its yard-spot tiles: wall pots off the true outline, gate shrubs 0.7 m further in. The bins read
  `yardTaken`/`yardGardens` live, so a few bins near plants may stand elsewhere than in b2.)
- `tools/looks/binprof.mjs` (cost): frame A/B by hiding the bins' group at five poses (bench, Nima street and 30 m,
  Makola street, Madina 60 m), 7 alternated pairs; and the building-detail job time over page loads A B B A
  (wasteBins 0 against the preset's). Queued `20261216T031234-yard-bins-cost1.sh` (High, 1920x1080, 7 pairs).

## Perf (to fill from the queue's numbers)

```
Perf: waste bins (Quality.wasteBins)
Scales with: bins within the far range (capped by the range, not the city); near 18 m High / 25 m Ultra
Frame, before -> after: not measured yet (binprof.mjs, to queue after the look)
Draws: at most 12 (+ shadow casters near/mid)   Triangles: near 1,008-2,848 a bin, mid 308-748, far 10-40
Main thread: a refresh in Rust on 8 m / view change; nothing a frame otherwise   Worker: one Rust call a job (unmeasured)
Download: 0.38 MB geometry + 1.1 MB KTX2 + 0.13 MB print
Per preset: low 0, medium 0, high 18 m, ultra 25 m
Not measured: everything above marked so
```

## Knockable bins (an option, not built)

The game's crash system can take them cheaply. Street furniture is held fixed in `wasm/accra-phys` (statics.rs) from
the chunk's props until a crash knocks it loose into the fixed pool of loose bodies (`props.rs`, kind 10 + the props'
type, cleared after 45 s); `src/game/broken.ts` hides the original where it stood, and `src/game/draw.ts` draws the
loose body with the same model. Bins would need three things: a shape per model in statics (a box or cylinder; the
skip a box that stays fixed, too heavy to knock), the renderer leaving a broken one out (`broken.near` against
`WasteBins`' kept list on a refresh), and draw.ts drawing a loose bin with this renderer's near model. Cost: a fixed
collider per bin in the loaded chunks (dozens a chunk), nothing a frame until one is hit; the loose pool is already
capped.

## TypeScript left (and why)

- `src/gen/wasteBins.ts`: copying the packs' arrays into the Rust, and the height lookup per record on the drawn
  ground (`terrain.drawnAt` is the TypeScript MeshGround; five lookups a bin, dozens of bins a chunk).
- `src/render/wasteBins.ts`: three.js objects, materials and buffers; the copies out of wasm memory.
- `src/render/gameProps.ts`: reading the placements (JavaScript objects from world.json) into records, a handful,
  only when they change; the editor's ray against a box per placed one on a click (three's Ray, the few placed).

## Questions for Kobina

- Licence of the dumpster scan (its files say nothing). (The plastic bin and the BY-SA DRV are no longer shipped.)
- Skip size: the scan scaled 1.6x to Accra's 3.4 m skips; or keep it at its own 2.1 m?

## Files of this session (uncommitted)

New: `tools/houses/{bins,bintex,binproc,binfar,binpack}.py`, `tools/houses/binremesh/{Cargo.toml,src/main.rs}`,
`wasm/accra-gen/src/bins.rs`, `wasm/accra-bins/{Cargo.toml,Cargo.lock,src/lib.rs}`, `src/wasm/bins/*` (built),
`src/gen/wasteBins.ts`, `src/render/wasteBins.ts`, `tools/looks/wastebins.mjs`, `tools/looks/binprof.mjs`, this
worklog; 15 Dec: `tools/vite.bins.config.ts`, `tools/brand/zoomrat.py`, `public/brand/{zoomrat.svg,zoomrat-white.svg,zoomrat.png,zoomrat-white.png,
chale-city.png,chale-city-white.png}`, `tools/houses/binprint.py`, `src/render/gameProps.ts` (`public/textures/
bins_print.bin` is made, git-ignored with the other textures).

Hunks in shared files (each a small separate edit; other sessions have their own hunks in the same files):
- `wasm/accra-gen/src/yard.rs` (untracked, the carports session's): the last four lines, `#[path = "bins.rs"] mod bins;`.
- `tools/build-wasm.mjs`: the `bins` entry in CRATES.
- `src/core/quality.ts`: the `wasteBins` field and its comment after `acUnits`; `wasteBins: 0/0/18/25` in the four
  presets after `acUnits`.
- `src/render/props.ts`: `bin: 41, skip: 42, litter: 43` in PROP; the `bins` hook; `this.bins?.setShown(on)`;
  `this.bins?.set(chunkKey, props)`; the three ids in `drawnElsewhere`.
- `src/gen/buildingDetail.ts`: the import; the block after the carport (`binsBuilding`); `binsFinish` after the
  aerials' place.
- `src/workers/gen.worker.ts`: the import; `bins` in the walls' condition and the Yard's gathering, `binsBegin`,
  `roomTrees` only for carports; `setWasteBins` at init; 15 Dec: `binsPlants` and `yardTaken` in the imports, the
  `if (bins && yardPlantsShare > 0)` block after `binsBegin`.
- `src/workers/protocol.ts`: `wasteBins?: boolean`.
- `src/main.ts`: the import; `wasteBins?` in the api type; construct after `props.ac`; load after the AC units';
  `api.wasteBins`; `update(camera.position)` after the AC units'; `wasteBins:` in the worker's init.
- `ATTRIBUTION.md`: the waste bins section after the AC units' (rewritten 15 Dec) and the ZoomRat section after it.
- `src/render/placedAssets.ts` (15 Dec): the gameProps import; the `gameProps` sink field and `gameOwn`; the split at
  the start of `build`; the game-prop branch at the start of `moveLive`; `placementAt` with the game props' hit;
  the first line of `boxNow`.
- `src/editor/panels/asset.tsx` (15 Dec): the import and `gamePropPaints(r.asset) &&` on the Paint section.
- `src/editor/modules/placedAssets.tsx` (15 Dec): the Roadside trade group's bin `accra/waste/wheelie`.
- `src/render/kit/models.ts` (15 Dec): the `accra/wheelie-bin` card line replaced by a comment.
- `src/main.ts` (15 Dec): `placedAssets.gameProps = { bins: wasteBins, ac: acUnits };` in `assets()`.
- `src/wasm/pkg/*`: rebuilt with bins.rs (and whatever the other sessions' accra-gen held at the time).

## 17 Dec 2026: the rubbish remade, flies, roaches, the buzz

Kobina: "bump the quality up on the dumpsters. The rubbish looks like too flat. There are no bugs. Or sound ... bugs
hovering over the garbage in the dumpster with a buzzing sound. and like 2 roaches on the floor where some of the trash
are on the floor." Found in b2's shots besides: the fill's bags came out through the skip's steel (its inner faces are at
z +-0.84 to 0.88 m, x +-1.60 m; the old bags reached past them).

- **Rubbish** (`tools/houses/refusetex.py`, `tools/houses/refuse.py` -> `refuse_albedo.webp` 1024 px, `refuse_normal.webp`
  512 px, `refuse.bin`): all made in code. Things are thrown in one at a time onto a 2 cm height field, soft ones sag onto
  what is under them, all held inside the walls below the rim (checked: 0 vertices past them), each vertex's share of the
  sky baked in (64 rays), hidden triangles taken out. Fill 18,621 triangles, heap 9,683, drum 1,465, litter 5,640. Near
  level only; the middle level is the same pile's height field as a grid (2,064, 896, 76), so the swap keeps its shape.
  Some skips' rubbish is turned half round by where they stand. The far pictures (binfar) still show the old fill.
- **Litter** round each skip, most before its front; the page shears it to the drawn ground (four heights a skip, at most
  12, on a refresh), dithered out from 30 to 40 m (High).
- **Flies** (42 a skip, 16 a heap) and **two roaches** (`pests.bin`, `src/render/refuse.ts`): the whole motion in the vertex
  shader. The roaches' paths are made with the litter, round what lies there; drawn well over life size (below). `Quality.binBugs`: 0 / 0 / 16 / 20 m.
- **Buzz** (`tools/sound/flies.py` -> `public/data/v1/sound/flies.mp3`, 11 s loop, 116 KB; `Ambience.flies`): worked out, not
  recorded. From the nearest swarm's side, nothing beyond 13 m, one ambience voice, off with the game's sound and the city's.
- **No Rust was changed or built** (the session had no wasm toolchain): the three near lists are accra-bins' own, read
  again. TypeScript added that loops: the litter's shear and the nearest skip, over the few near records.
- `binproc.py` keeps the drum and the far forms only. Order now: binproc, refusetex, refuse, `binpack.py --geo`.
- Replaced files as they were: `pipeline/cache/bins/before-17dec/`.
- **Where the litter lies** (`src/gen/wasteBins.ts` litterSide): the first look in the game had it, at Osu, over the open drain and into
  the kerb. The generation worker now tests a strip before and one behind each skip against the chunk's drains, kerbs,
  barriers and compound walls; the side goes in the record's variant bits 10 and 11 (0 before, 1 behind, 2 none), read by
  the page only (accra-bins masks them off). With "none" there is no litter and there are no roaches at that skip.
- Roaches at their own 44 mm were lost on the laterite from a standing eye: 79 and 88 mm now, and darker. Flies 14 mm.
- Seen in the game (17 Dec, dev server, High, 1024 x 768 at 2x, the cost not measured): Nima's skip from the front,
  above, behind, its ground; Osu's skip, heap and from 30 m; Makola's skip. Not done: the look driver's whole ring, night,
  rain, Ultra, and the cost (`binprof.mjs` hides the bins' group, so it measures all of this with the rest).
- **The buzz lower, its volume in the graphs** (Kobina, 17 Dec 2026: "lower the bugs buzzing and make the volume controllable
  in the game graphs"): the live value `flies.volume` (src/game/graph/params.ts, group Bugs; 0 silent .. 1), bound to
  `Ambience.flyVolume` in src/main.ts, set as the city loads by the `world.values` graph's new node "flies": 0.35, 9 dB
  under what it was (1 is about that). Change it on the node (Live sets it at once, Save keeps it), or from any graph with
  "Set game value". Tested in a browser's audio: rms 0.055 at 1, 0.027 at 0.35, 0.006 at 0.1, no voice at 0.
- Seen since in the game: night and rain at Nima's skip; Osu's drain clear of the litter.
- Seen on Ultra too (Makola, 17 Dec), and the buzz heard by its gain in the game there: 0.132 at 0.35, 0.263 at 0.7, 0 at 0.
- **Cost still not measured**: the machine was busy (20 to 60 ms frames with the bins hidden as well), so the on/off pairs
  scattered by +-5 ms and more. Counted: one skip close up with its litter, flies and roaches is about 11 to 14 draws and
  70,000 to 100,000 triangles over all passes (High). Run `binprof.mjs` on a quiet machine.
- **Found and fixed** (`src/workers/gen.worker.ts`, the bdetail job): near Makola 42 of 1,972 records were there twice, the same
  bin or skip from two neighbouring chunks (keys 50172036 and 50172037). Not bins.rs: a worker runs several chunk jobs at once,
  while the yard (`porchRoom.ts`) and the bins (`wasteBins.ts`) keep ONE state a worker. The job awaited (plants, gardens, trees,
  aerials) between opening that state and using it, so a second chunk could take it over: bins doubled, filed under the wrong
  chunk, or lost (the Makola skip missing on one Ultra load, most likely). Now every await comes first and the state is opened
  and used in one go. **Keep it so: no await between `roomBegin` and `buildBalconyChunk`.**
  In game, records over 10 m outside their own chunk, before -> after: 110 -> 5 at (5212, 8164), 29 -> 0 at (0, -3000);
  Nima, Osu and Makola the same both times (1-4). What is left (0-5 a place, 10-31 m out, the same each load) looks
  like plots on a chunk edge. No doubles on three loads (Ultra twice, High once), the Makola skip there once on each. The doubles
  themselves did not come back in the "before" run, so their going is argued from the cause, not seen. Types: no new errors.
  Chunk build time not measured. The old file: `pipeline/cache/bins/before-17dec/gen.worker.ts`.

## 18 Dec 2026: switches on a placed dumpster, the last loops in Rust

Kobina: "is everything that can be in rust, rust? can I place the dumpster, manually and set: 1. if trash should be in it? 2. if
trash should be around it? 3. if flies should be present? 4. if roaches should be present?"

- **Switches** (`src/editor/panels/waste.tsx`, Properties > Trash and pests): Trash in it, Trash around it (In front or Behind), Flies,
  Roaches. A drum has the first only, a heap flies only. Kept in world.json `assets[].waste`, and only what differs from the default
  (`AssetPlace.waste`, `placedAssets.tsx`). Placed ones only at first; the city's own since the next section.
- **Variant bits** of a type 41-43 record: 0-2 model, 3-5 paint, 6-9 age, 10-11 litter side (0 front, 1 behind, 2 none), and new:
  12 nothing in it, 13 no flies, 14 no roaches. `gameProps.ts` wasteBits packs them; the city's skips with no clear side get 14 too.
- **In Rust now**: the litter laid on the ground, the nearest lists and the refuse's lists (`wasm/accra-bins`: lists 12-17, `lay`,
  `nearest`), the litter's side against drains, kerbs and walls (`wasm/accra-gen/src/bins.rs`: litter_begin/lines/walls/end).
  Proof, old TypeScript beside the Rust (`node tools/houses/wastecheck.mjs`): litter of 3,133 skips, 62,660 floats, 0 differ; side of
  4,154 skips, 0 differ; nearest at most 0.12 mm apart (f32 for f64). Bench (`--bench`, Node, load about 5): nearest 173 -> 11 ns a
  frame; a refresh's litter 561 -> 465 ns; a skip's side 722 -> 97 us.
- **TypeScript left**: the ground heights (`terrain.drawnAt`, the game-wide TerrainSampler: 5 lookups a bin in the worker, 4 a skip on
  a refresh), three.js buffers and file views, packing the few placed records, the editor's click test, the UI.
- **Two faults found by the look and fixed** (`src/render/wasteBins.ts`): the print showed on an empty skip's inner walls; an empty drum
  was bright blue inside below its lining.
- An empty skip or drum keeps its near mesh at every distance (770 and 620 triangles; the filled middle skip is 2,210). Flies over an
  empty skip never land.
- **Checked**: cargo tests (accra-bins 7, accra-gen bins 4), tsc clean after the last edit; 51 shots on High at noon at Nima
  (`tools/looks/wasteswitch.mjs`, s1 and, after the fixes, s2); in the editor by real clicks (`tools/editor/wastecheck.mjs`): place, each
  switch, Behind, undo, copy, what Save would write. Nothing was saved to the world.
- **Open**: white dashes along the sunlit rim of a drum (there before this change, full or empty).

Perf: switches on a placed dumpster
Scales with: the bins within `Quality.wasteBins`; a switch only takes instances out of lists
Frame, before -> after: **not measured** (nor is the 17 Dec dumpster's own cost; `binprof.mjs` on a quiet machine)
Per preset: Low and Medium 0 (no dumpsters drawn), High and Ultra as before
Download: accra_bins 37 KB, accra_gen 431 KB
Not measured or checked: frame cost, Ultra, night and rain with the switches, the buzz by ear with flies off

Backup of every file as it was: `pipeline/cache/bins/before-18dec/`.

## 18 Dec 2026, later: the city's own edited and deleted, home bins full of trash

Kobina: "i want to be able to edit ones not placed by me. i also want to be able delete anyone ... let's do trash filled home bins with
controls as well? selectable for edit/deleting as well."

- **Any bin of the city's is picked by a click** (`src/editor/modules/cityBins.tsx`, kind `citybin`; Properties `src/editor/panels/cityBin.tsx`):
  dumpsters, home bins, oil drums, heaps. Same Trash and pests section as a placed one (`panels/waste.tsx`), facing, size, lift, paint,
  move and turn, Delete or the eye to take it out (undo brings it back), "Back as the city has it". A block's "Bins and dumpsters" row
  lists its own, the ones taken out among them.
- **Kept in world.json `bins`** by what it is and where the city stands it, `"type:x,y"` (`gameProps.ts` binKey), only what differs. They carry
  no number of their own; the place serves because it is the same on High and Ultra (2,446 of 2,446 compared) and no two of a type stand
  within 0.8 m. An edit belongs to the nearest of its type within 0.35 m. **A road or wall edit that moves a bin further than that leaves its
  edit without a bin** (the bin shows as the city has it; the edit stays in the file).
- **Laid on in Rust** (`wasm/accra-bins`: set_edits, pick, within): over each chunk's records as they come in. Nothing is generated again,
  nothing runs per frame for it. Bench (Node, machine loaded, 1,600 bins): an editor step 0.31 to 0.32 ms, a click's pick 0.30 to 0.32 ms, a
  chunk of 40 bins 8 us with edits (5 without).
- **Home bins full of trash**: model 4, the wheelie with its lid up 40 degrees on the bags (`tools/houses/wheelieopen.py`), its pile, litter, 9 flies,
  2 roaches (`refuse.py`), at all three distances. 35% of the city's home bins are full, 60% of those with flies (`bins.rs` FULL_RATE, FULL_FLIES: an
  estimate, not surveyed). The city's have no litter or roaches until switched on. In the library: "Home bin (ZoomRat wheelie)" and "Home bin,
  full of trash"; the switches make either the other. Wheelies placed before have neither trash nor pests, as they looked.
- **Lists** in accra-bins are now 15 (five models) + 9: fill 15, drum 16, flies 17, heap flies 18, litter 19, roaches 20, home bin's fill 21, flies 22,
  litter 23.
- **Faults the look found, fixed**: the bag beside the bin squashed against it, then stood on its edge; a sachet drawn out up its side; a
  bottle through the white bag.
- **Checked**: cargo tests (accra-bins 10, accra-gen bins 4); port proof still 0 differ; tsc clean; the older rubbish and pests byte for byte as
  they were (one vertex's shade in the middle skip differs); real clicks in the editor (`tools/editor/citybins.mjs`: city's and placed, switch, delete,
  undo, move, back, three at once, the block's list; `tools/editor/wastecheck.mjs`); a reload with edits in the file, High and Ultra, noon and night
  (`tools/looks/binsreload.mjs`); the look ring (`tools/looks/homebins.mjs`, High, noon, Nima). Nothing was saved to the world.
- **TypeScript left**: as in the section above, and packing the edits table (an editor step, with the page's ground height for a moved one).

Perf: home bins full of trash, edits of the city's own
Scales with: the bins within `Quality.wasteBins`; litter and roaches at most 12 home bins, as for skips
Frame, before -> after: **not measured** (the machine was loaded; `binprof.mjs` on a quiet one)
Counted: a full bin close up 1,753 triangles + 2,793 of trash, its litter 2,343, flies 576; middle 426, far 18. At most 4 more draws
Per preset: Low and Medium 0 (no bins drawn or picked there), High and Ultra as above
Download: refuse.bin 1,226 -> 1,410 KB, pests.bin 217 -> 245 KB, bins.bin 475 KB, accra_bins 37 -> 47 KB
Not checked: rain, the buzz by ear, the gizmo dragged by hand (its result was written as the gizmo writes it)

Backup: `pipeline/cache/bins/before-18dec-b/`.
