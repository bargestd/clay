# Telecom masts (19 Dec 2026)

Kobina: "the city lacks telecom antennae. I have put a model with a collection of them in '/Users/kobina/Documents/models
and refs'. let's place about 50 around the city. as usual: make items placeable manually and/or editable, rust/wasm. low
tri count tricks, POM, PBR, LODs, remesh with tris to lower poly count, etc."

## What there is

- Sixteen kinds from his "Antennas Collection": eleven that stand on the ground (19 to 53 m, each with a fenced
  compound: slab, chain-link, cabinets, a generator), five for roofs.
- 52 placed (`public/edits/world.json` `assets`, ids `tel-01` to `tel-52`): 43 on the ground, 9 on roofs, on or beside
  the masts and towers OpenStreetMap has in the city (130, thinned to 116 apart, then chosen).
- Every one is a placed asset: library category "Accra telecom masts"; move, turn, scale, swap, duplicate, delete, undo;
  its own Properties (paint as the model, aviation bands or one colour; age; red lamp; guy wires; compound).

## Where things are

| | |
|---|---|
| `tools/masts/mastmesh` (Rust) | the source OBJs to three levels: reduced meshes, ribbons for thin steel and cable, the pictures for the cards |
| `tools/masts/tex.py` | packs `public/textures/masts.bin`, `mastnear_*.bin`, `mast_detail`, `mast_normal`, `mastcard`, `mastcard_n` |
| `tools/masts/sites.py` | picks the sites; `--write` puts them in world.json (only rows `tel-*` are its own) |
| `wasm/accra-masts` (Rust) | at run time: level choice, instance records, solid pieces, real lamps, the compounds' pads |
| `src/render/masts.ts` | the draws and shaders |
| `src/editor/panels/mast.tsx` | its Properties |
| `tools/masts/mastprof.mjs` | what it costs |

`Quality.masts` (near level's reach in metres: 30, 45, 70, 110) and `Quality.mastRelief` (relief on cabinet doors and
louvres: 0, 0, 12, 18 m). 0 for `masts`: nothing loaded, made or drawn.

## The levels

- near: the solid parts reduced (5,300 to 42,000 triangles from 8,200 to 124,600), fetched a kind at a time when one is near
- middle (to 6 x near): 300 to 2,546 triangles, every brace, rung and cable a ribbon two triangles wide
- far (to 45 x near): a card with eight baked sides, all the city's masts in one draw; the lamps ride in the same draw

## Faults found by looking, and fixed

- masts on the Kotoka control tower and on Gulf House (both hand-built): none within 55 m of a hand-built building now
- a rooftop sled on a pitched roof and one past a parapet (the game's roof is narrower than the outline): on the ground
- a pole through a solar heater; soil through uneven slabs (a slab now stands on the highest ground under it)
- trees in compounds: the picker reads street trees, yard trees, gardens and yard tanks as obstacles
- grass through slabs, near and far: the slabs join what the grass keeps off (`surfpatch_mast_pads`; drawn once, then never)
- dishes with corners: the large ones keep 90% of their triangles

## Traps

- A black frame that stays black everywhere, with no NaN and the sky's tables all zero: the GPU process restarted (load
  from other programs) and what was made once at load is gone. Reload; the shots taken after it mean nothing.
- The grass's far field keeps off only what lies on the ground and buildings, not what "stands" on it: a slab is the first.

## Perf (19 Dec 2026, M3 Pro, Chromium, 1920x1080, uncapped, medians of pairs shown/hidden on one page, 240 frames a side)

Scales with: the pixels a near mast covers; at most four draws a kind of mast in the near and middle ranges; one draw for
all the cards. Nothing grows with the city but the cards.

| At the fence of the 53 m tower (worst place) | first version | now (whole frame) |
|---|---|---|
| Low | +0.25 ms | +0.19 ms (2.56) |
| Medium | +1.24, +1.35 ms | +1.30, +1.00 ms (4.47, 4.70) |
| High | +1.6 ms, unreliable (machine busy) | +0.70 ms (11.00) |
| Ultra | +1.70 ms | +1.15 ms (20.37) |

- Elsewhere (first version): skyline -0.27 (High, noisy), -0.31 (Medium), +0.05 (Low), -0.02 ms (Ultra): under the noise;
  street on High +0.5 ms, noisy; looking away on High +0.02 ms.
- Draws and triangles at the fence: Medium 90 -> 95 and +0.053 M, Low 73 -> 78 and +0.047 M. On High and Ultra the counts
  swing by 100 draws with which shadow cascades are redrawn that frame, so the pair says nothing.
- Held on the GPU 10.8 MB. Download 4.9 MB after the city is ready, then 110 to 860 KB a kind on first approach.
- `masts:0`: null, 0 bytes, no wasm, model or texture asked for; the two script files are (a static import).
- Over the default ceilings for one feature (0.1 / 0.25 / 0.5 / 1.0 ms) at a mast's fence on every preset, and only there.
  Low and Medium stay inside their frame gates (3.0, 6.5 ms). High and Ultra are over theirs without any mast.
- Where it goes (`tools/masts/mastbisect.mjs`, Medium): all in the near mesh's pixels. Vertices, ribbons, fence, middle
  level, cards: 0 to 0.1 ms. Scans, rust and cross-fade together 0.96 ms at first, 0.15 now; the rest, about 0.7 ms, is the
  game's own lighting on those pixels (one flat colour in their place saves it all).
- What was made cheaper: a scan's brightness moved into its normal map's fourth channel (the scans are grey: colour under
  1% off), so a tiled surface reads one texture, mostly once, where it read two, 3 to 5 times; one rust noise for two.
- Front faces only would save another 0.15 ms on Medium: not done, the model's thin parts may need their backs.
- Not measured: the bench flight, night, main-thread time by itself, phones and other GPUs.

## Checked, and how

- Every one of the 52 at its foot; full rings of tel-04 and tel-11; night (11 shots); low sun, 8 degrees up (12); Low,
  Medium, High, Ultra; close, 30 m at a slant and straight down from 25, 60, 150 m again after the surfaces changed.
- Editor, nothing saved: placed from the library, paint, colour, guy wires, compound, click and Ctrl/Cmd-click picks, a
  move (set in the editor's store, not dragged), delete of two, undo of every step.
- `?game=1`: the character walks at tel-11 and is stopped 3.3 m from its pole, at the fence; with the solids taken out he
  reaches the pole (0.45 m).

## The fences, made with the game's fence tool (19 Dec 2026, later)

Kobina, with a photo of a green chain-link fence: "make the fences from our fences asset. even if it means adding new fence
types. let's add a flat barbed wire rows (as in shot, min 2, max 5) option, and it's settings as well".

- The fence built into each mast's model is gone (mastmesh, accra-masts solids, masts.ts). Each of the 43 ground masts has a
  drawn chain-link fence of its own in world.json (`tel-NN-fence`, `mast: tel-NN`), laid by `tools/masts/fences.py` (called by
  `sites.py --write`). 0.09 m outside the slab, 2.2 m high, a 1.2 m gate in front, three rows of barbed wire.
- New on both mesh fences (chain-link, welded), in Properties: Barbed wire (rows 2 to 5, row spacing, leans left / right /
  upright, degrees, barb spacing, rust), Gate (width, where along the fence), Top and middle rails.
- Built in Rust (`wasm/accra-gen/src/fence.rs`); plain fences come out identical to the TypeScript they replace, 7.7 to 10.0 ms
  a job of 60 fences against 11.3 to 13.3 (`tools/fence/portcheck.mjs`). Module 451 -> 476 KB.
- Low and Medium draw mesh fences now (`Quality.fences` 120, 200 m): they drew no walls at all. This is every mesh fence, not
  the masts' only.
- In the editor (`src/editor/mastFence.ts`) a fence is filed under its mast: moves, turns, grows, hides, copies and goes with
  it; a mast placed from the library brings one; "Fenced compound" adds it or takes it away. While the gizmo drags a mast the
  fence follows on release.

Checks: `tools/fence/editcheck.mjs` (the editor, nothing saved, all pass), `tools/fence/walkcheck.mjs` (the character stops 0.32 m
from the line at the mesh and at a gate on Low and High; with the fences taken out he walks through). Looked at: tel-28 from
32 views and close beside the photo, the two on the steepest ground (tel-40, tel-12), eleven views on Low, Medium and Ultra.

Found and fixed on the way: a click on the mesh picked the mast (a mast is hit by its box, wider than its fence where dishes
stand out): the fence's hit ranks over it (walls.tsx wallHit).

Frame, before -> after, whole picture with the masts shown (M3 Pro, 1920x1080, uncapped, 7 pairs; separate pages):

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| at the fence of the 53 m tower | 2.38 -> 2.43 | 3.91 -> 4.04 | 10.66 -> 10.60 | 17.80 -> 17.90 ms |
| the street by it | 2.29 -> 2.25 | 3.80 -> 3.36 | 11.17 -> 10.88 | 26.41 -> 26.24 ms |

Draws at the fence 78 -> 80 (Low), 93 -> 96 (Medium). The fence by itself was not measured apart from the whole frame. Scales with the
chunks that hold a mesh fence inside the range: two draws each.

Against the photo: the chain-link wires are straight diagonals (the photo's are kinked where they hook), the barbed strands
are taut (the photo's sag a little), and under a metre away the posts show twelve flat sides (the walls carry no normals; the
shader shades faces flat).

Not looked at or measured: the other 40 fences one by one, night, the bench flight, other machines.

## Every wall and fence type in Rust (19 Dec 2026, night)

Kobina: "if anything in our fences set up can be in rust be isn't let's migrate and make it better and commit", "all fence
types btw".

- `wasm/accra-gen` `walls.rs` (all fourteen types, piers, spikes, gates, barriers, guard rails), `crash.rs` (what a crash does to
  them), `fence.rs`, and the walls' collision, which was rebuilt from the drawn mesh in `collide.ts` and now comes from the kernel.
  `wasm/accra-turf` `walls.rs`: the editor's picks (a click near a line, a ray against a fence) and a mast's ring.
- `src/gen/walls.ts` puts a chunk's walls to the kernel as rows and copies the arrays out. Every walls job waits for the module
  (before, only one with crash damage in it did).
- Proof, `tools/fence/portcheck.mjs` (bit for bit): 48 made-up chunks with every type and option, 671 crashes (142 broke in
  pieces), 439.9 M values; the whole city with its saved edits, 4,267 chunks, 10,757 M values: every one the same.
  `tools/fence/pickcheck.mjs`: 1.9 M values of the editor's picks, every one the same.
- Bench, TypeScript -> Rust, ms a chunk in a generation worker (not the frame):

| | the view (High) | the collision |
|---|---|---|
| the twelve densest chunks | 15.00 -> 4.13 | 25.99 -> 4.75 |
| forty chunks of the city | 7.29 -> 2.02 | 12.59 -> 2.22 |
| made up, every type | 11.07 -> 2.67 | 19.81 -> 3.33 |

- The editor's click over 124 drawn walls: 61 us -> 63 us, no gain (6 us of it the Rust, the rest handing the lines over).
- The generation module 487 -> 640 KB (about 57 KB more to download, compressed). The meshes are the same, so the frame is.
- Checks run again: editcheck, walkcheck, and in the game a block wall, plain wall, railing, balustrade, median with mesh, guard rail
  and metal barrier (Alajo), gate and chain-link, a block wall broken through and a plain wall holed (High, some on Low).
- Not seen in the game, proved by value only: a cracked median, the welded, staggered, hoarding and old types. Not measured: the
  time to the first picture now that each walls job waits for the module.

## Open

- The collection is by M3D (Kobina, 19 Dec): a Sketchfab preview with no download, sold on Fab. ATTRIBUTION.md has both
  links; the licence it was bought under is still to confirm.
- The collection has no .mtl: which map goes on which part was worked out from the names and the uv.
- Low and Medium: a rooftop mast's foot plates are sunk in the roof (the plain building's roof is a few cm higher than the
  detailed one's). Seen on tel-43; the other eight were not looked at there.
- The gizmo itself was not dragged on a mast (moves and turns were set in the editor's store).
- TypeScript left for walls and fences: the wire's shader (`wireMesh.ts`), the panes, which look a row or gate has
  (`walls.ts`, `wallStyles.ts`, `gateLook.ts`: shared with the editor), and the calls that put a crash to the fracture
  (`src/destruct`; its loops were Rust already). `TerrainSampler`, which the walls ask for the ground, is still TypeScript:
  every generator and the page share it, so it is a job of its own.
- TypeScript left: `masts.ts` (three.js objects, shaders, fetches, copies out of wasm), `mast.tsx` (Properties). The
  offline `sites.py` and `tex.py` are Python, as the pipeline is.
