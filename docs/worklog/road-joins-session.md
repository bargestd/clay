# Road joins, one asphalt, one set of road settings (18 Dec 2026)

Kobina, with six screenshots: the rounded caps and odd shapes where roads join; roads of one area in different colours;
paved boxes in the middle of intersections that come back after he deletes them; the roads' settings poorer than the
bridges'. Then: drains inside intersections at the median ends. And: put it live when done.

## Where each came from, and what was done

| Seen | Cause | Now |
|---|---|---|
| Round caps, discs, wedges at joins | every piece of road was a buffered line with round ends, each in its own material | `join_roads` (pipeline `roads.py`): square ends, mitred bends, tapers from wide to narrow, a side road stops at the road it joins; paved paths that stop or run on as earth are square too |
| Different greys side by side | the stage picked one of three asphalts per OSM way | one, `CITY_ASPHALT` (worn asphalt); a road set by hand keeps what it was given |
| Paved boxes in junctions | dual carriageway medians and traffic islands were kept inside the junction's own area | `junction_boxes`, `traffic_islands`: what lies inside a junction is road |
| Drains across median ends | the drain lines were built from the carriageways' edges, medians included | drains are cut out of junctions and median corridors (`off_medians`), and stubs under 25 m left over go (`off_stubs`) |
| Gully grates at median tips, on corners, in zebras | the game laid one every ~26 m along every kerb, medians included (`src/gen/roads.ts`) | only along outer kerbs: none by a median or island, within 5 m of a corner or a kerb's end, or at a dropped kerb (`grateHere`) |
| Pale slabs skewed in the grass of medians at zebras | a median's dropped kerb (14 Nov) took the heading of the nearest kerb, at a median's tip its end | `_tiles` takes the road's edge when the kerb runs across the crossing; 95 records already in world.json turned by `onelook.py` |
| Block 44,7 paved over | `tools/roads/landingcarry.py` (14 Nov) took the block's carriageways for footways: 11,501 m2 of raised paving on them | taken out of world.json by `tools/roads/onelook.py` |

## One set of road settings

- `src/editor/panels/roadTabs.ts`: the tabs every road has, in one order (Node, Road, Surface, Markings, Sides,
  Furniture), then what only that kind has (a bridge: Bridge, Rails, Piers, Walls, Concrete; a city road: Edits).
- A city road's look (wear, traffic, dust, details, median, paint, kerb section and paint, footway paving) is read at run
  time (`src/roads/cityLook.ts`, `src/gen/roadLooks.ts`, `wasm/accra-gen/src/roadlook.rs`): it shows at once, no bake. Its
  material, widths, lines, kerbs on or off, drains still go in with the bake.
- A bridge's road starts from the road it carries (`base`, `baseLook`, `withCarried`) and follows it, but for what is set
  on the bridge itself.
- `tools/roads/onelook.py` after a roads bake: each city bridge's `base` from the new index, the hand-filled corners to
  the city's asphalt, the paving over carriageways out. Safe to run again.

## Going live (18 Dec)

- The stage was run in a private run root (tools/roads/mkrun.sh), its outputs copied over the live ones (roads.pkl,
  clear.pkl, ways.json, ways-edit.json, signals.json; grade.bin and ways-baked.json came out the same), then the
  project's own bake: owed.json set to plots, walls, traffic and `POST /__bake?packs=1`. 333 of 334 road packs changed;
  77 parts of 49 blocks of hand edits carried, 19 left out (on pieces that are now part of the road).
- What was live before: `pipeline/cache/bake/before-joins/` (git-ignored, 325 MB).
- An editor page open since before the bake holds the old world.json: reload it before saving.
- The heading fix in `roads.py` came after the stage had run: it changes only records laid once, already turned.

## Look check, live (18 Dec)

67 shots a round at the six spots of Kobina's pictures and three more (straight down from 25, 70 and 150 m, obliques,
eye level): views in docs/screens/look/joins-views.js, the last round joinslive5, the old city joinsold. Found on the
way and fixed: grates at median tips and zebras; skewed slabs in medians; the footways' side faces black where a
footway ends in the open (road shader's old concrete): now the drains' concrete (`sideV` in src/gen/roads.ts).
Seen and left, all there before this work: short lone pieces of raised footway at some zebras, and a thin broken edge
of red earth along some dropped kerbs.

## The editor, proved

On Achimota Forest Road and its bridge: the road's wear, paint and material show on the deck at once; the bridge's own
value wins over the road's; undo takes both back. The drawn roads' paving block size moved from Furniture to Sides. The
grass tool reads a bridge's inherited look (src/editor/modules/grass.tsx). Live road preview: 6 s for an edit, nothing
left after it is taken away (tools/roads/live/test.py).

## Perf

Same build, the old city's data and edits against the new, pages loaded in turn, 3 rounds x 240 frames, uncapped,
Chromium on the M3 Pro, with the system's own indexing running. Median ms, old -> new:

| | street | air | spot a | spot c |
|---|---|---|---|---|
| High, 1920x1080 | 13.97 -> 14.35 | 14.08 -> 14.15 | 15.84 -> 15.75 | 19.61 -> 19.61 |
| Low, 412x915 @2.625 | 2.28 -> 2.40 | 2.50 -> 2.48 | 2.63 -> 2.61 | 2.61 -> 2.59 |

Street on High again, 6 rounds x 600 frames: 13.99 -> 14.00. Draws and triangles differ as much between two loads of
the same city as between the two. Not measured: Medium, Ultra, the bench flight, the road worker's time a block.

TypeScript left: the road chunk generator (src/gen/roads.ts) with the grate test and the side faces in it, which write
into that generator's own arrays; it moves to Rust whole or not at all. The look's packing is Rust (roadlook.rs).
