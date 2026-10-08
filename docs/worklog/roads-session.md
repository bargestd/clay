# Work log: roads upgrade and city tools

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "Roads upgrade and city tools" (Claude Desktop), started 8 Oct 2026 on Kobina's word. Shares the checkout with
the Buildings (M5), Lighting and Terrain sessions: stage by path or hunk only, never stash / reset / `add -A`. Dev
server: preview `accra-roads` on :5177 (`tools/vite.roads.config.ts`, HMR off, own dep cache).

## Now

8 Oct 2026, late. All six items are done and committed (ab8ff7f, ca96c41, 4f7f113, 5e6ade2, 237b73f, 17794c8). Waiting
on Kobina's review. Open: what exactly is still wrong at Kwame Nkrumah Circle (he said it "has its own issues"); which
design the footbridges away from the N1 and Shiashie/Spanner use (they default to the N1 girder; the toolbox switches
them); whether to commit his toolbox edits as they come.

## The request (Kobina, 8 Oct)

1. Paved walkways all read as concrete; they should look like the real block paving.
2. Elements repeat around the city (the N1 footbridges are all alike; Shiashie and Spanner are the same design): build
   one lightweight procedural model per design, faithful to the real one, and place it where each one stands (with
   per-site changes).
3. Interchanges are broken (Kwame Nkrumah Circle is the best and still needs refinement): a procedural interchange that
   can be customised to fit each real one when placed, merging with the roads.
4. More detailed place names.
5. A toolbox: select a structure (a bridge) and move / rotate / scale it; demarcate an area and name it (a building or a
   stretch of road).
6. Labels: all, only the name of where I am, or off.

## Plan and state

| # | Item | State | Where |
|---|---|---|---|
| 1 | Block paving: procedural interlocking pavers on every raised sidewalk and pedestrian area | **done** (ab8ff7f) | `src/render/roadMaterial.ts` PAVERS_GLSL, `src/gen/roads.ts` paverParams |
| 6 | Label modes (All / Here / Off, `L` and a button, remembered) | **done** (ab8ff7f) | `src/ui/labels.ts`, `src/main.ts` |
| 4 | More names: junctions, stops, estates, public places, street names along roads; detailed "where" line | **done** (ab8ff7f) | `pipeline/accra_pipeline/names.py` -> `public/data/v1/names.json` |
| 2 | Footbridges: steel bowstring arch (Shiashie, Spanner) and concrete girder (N1), 29 OSM sites | **done** (ca96c41) | `src/roads/footbridge.ts`, `footbridges.gen.ts` (`tools/roads/footbridges.py`) |
| 5 | Toolbox: select + move / turn / stretch structures, design and deck settings, duplicate / reset / hide; draw and name areas (building, road stretch, place); saves to `public/edits/city-edits.json` | **done** (ca96c41, 5e6ade2) | `src/ui/toolbox.ts`, `src/roads/edits.ts`, `tools/vite.edits.ts` |
| 3a | Every bridge deck built as a real structure (box girder, F-shape barriers, hammerhead / portal piers clear of roads, MSE panel approaches, lamps, merges resolved, 8% max grade) | **done** (4f7f113, 5e6ade2) | `src/gen/deck.ts` (shared), `src/gen/roads.ts` |
| 3b | Interchange kits (13: Circle, Ako Adjei, Obetsebi Lamptey, Tetteh Quarshie, Pokuase, Flowerpot, Apenkwa, Mallam, Airport Hills, Atomic Junction, Achimota, Ofankor, Hilla Limann) placed and editable: move / turn / stretch, levels, per-deck raise / lower / span-or-walls / hide | **done** (5e6ade2, 17794c8) | `src/roads/interchange.ts`, `interchanges.gen.ts` (`tools/roads/interchanges.py`), `src/workers/structures.worker.ts` |

### How the placed structures work

- Sites come from OSM (`tools/roads/footbridges.py`): chains of footway bridges >= 25 m crossing a road, minus the
  sidewalks OSM draws beside road bridges. Each site: walkway path in the bridge's own axes, main span, carriageways
  under it (piers go in the gaps), stairs from the OSM steps at the ends (else down along the road).
- `src/roads/structures.ts` places them and asks `src/workers/structures.worker.ts` to build those within the road
  layer's radius (`q.roadRadius + 200`, hidden above `roadMaxAgl`), at most 3 in flight; a rebuilt structure swaps in
  when its result arrives. Meshes: `structroot_<id>` group with `struct_<id>` (road material copy, stencil off),
  `struct_<id>_steel` (painted steel), `structfence_<id>` (procedural welded mesh, transparent, not a caster),
  `structdecal_<id>` (kit markings). Footbridge ~7.5k triangles; kits 11k (TQ) to 74k (Pokuase), 2-69 ms in the worker.
- Zones: a footbridge's footprint (padded 30 m, decks <= 6.5 m wide, any vertex inside: its old ramps too); a kit's
  zone (its hull, any width, deck middle inside). They go to the gen workers (`GenZones`) before any road chunk is
  generated, and `buildRoadBase` leaves those pipeline decks out. A moved structure's OSM site keeps its zone. Edits call
  `streaming.invalidate(['roads'], rect)` for the old and new footprints.

### The deck builder (src/gen/deck.ts)

- `makeDeck(input, env)`: centreline + heights above ground (`e`) or absolute (`z`), resampled every 3 m, then
  `relax()` (no climb steeper than 8%, raising the low side: the pipeline flattens lifted roundabouts after its solve and
  left 2.8 m steps at Ako Adjei).
- `resolveDecks(decks)`: ends that meet take the higher height; a surface lying on a wider deck is hidden, an overlap is
  sunk 3 cm; barriers standing on another deck are dropped; ends that butt into a deck get no abutment face. Points past
  a deck's square-cut end are not "on" it (that was the black holes at roundabouts).
- `buildDeck(env, sink, decals, deck)`: spans (deck, cantilevers, box girder D = 1.15 + 0.035 W), approaches (MSE panel
  walls: road layer 9 `L.msePanel`, procedural in the road shader), F-shape barriers, abutments, `deckPiers` (every
  ~28 m, shifted up to 10 m along the deck to clear `env.inRoad`; hammerhead under <= 11 m decks, portal frames above),
  `deckLights` (36 m), `deckMarkings`.
- Road chunks: `deckOf()` in roads.ts turns pack bridge records into decks; `env.inRoad` = the chunk's carriageway
  polygons; `env.cut` = chunk borders. Kits: `interchange.ts`, `env.inRoad` = the seed's `under` ground-road segments.
- Road layer cost at Circle: +11% triangles, gen 8.7 -> 10.2 ms per chunk.
- Edits: `public/edits/city-edits.json` (tracked). Dev servers save there through `POST /__edits` (plugin in
  `vite.config.ts`); static builds keep edits in localStorage and offer Download.
- Harness: `window.__accra.roads = { structures, toolbox, labels }`; `node tools/roads/tooltest.mjs [--area]` clicks,
  drags the gizmo, draws an area; `node tools/roads/kittest.mjs [--id=ic-tq]` picks a kit deck, raises it, scales the
  levels, resets (Playwright; the Browser pane pauses rendering when hidden, so do not script it there).

### Labels and names

- `names.py` (pipeline stage `names`, after `overview`): 4,817 points (208 junctions, 1,331 trotro stops, 180 estates,
  93 districts, schools, worship, health, hotels, civic, parks, sport, stations, 626 named buildings) and 4,725 streets
  (anchors every 220-700 m by class, simplified centrelines). Commercial points stay out (PLAN risk 18).
- `labels.ts`: kinds with range, height window and rank; street names rotated along their road; ranges shrink at eye
  level. Elements stay bound to their label while it is on screen and at most 6 new labels appear per update (a full
  re-text of the pool cost frames of 30-65 ms). `where()`: named area you are inside > road under you (< 260 m up) >
  junction or stop within 380 m > neighbourhood / locality / estate > district.

## Reference (look only, never traced)

- **Shiashie footbridge** (OSM way 647531074, "Shiashie Footbridge", J.J. Rawlings Ave / Legon East Rd, SV Sept 2024
  5.62745,-0.17652 h10) and **Spanner footbridge** (way 413842865, Liberation Rd south of Tetteh Quarshie, SV Feb 2016
  5.62030,-0.17630 h0): the same design. Steel bowstring (tied) arch over the whole carriageway (~44-52 m), one arch
  tube each side of the deck, vertical arches, crossed diagonal (network) hangers, a deep steel edge girder, steel
  railing with mesh, all pale grey. Approach spans on X-braced steel trestles; stairs / ramps down at the ends.
- **N1 footbridges** (George Walker Bush Highway, e.g. Lapaz way 217941120, SV Aug 2024 5.60480,-0.25350 h60): precast
  concrete girders (beige) over each carriageway, square concrete piers with flared caps in the median and at the
  edges, steel posts with a tall mesh fence (~1.8 m), straight stair flights along the road at each end.
- **Sidewalks** (Liberation Rd at Airport City, photo sphere Dec 2016 5.59950,-0.17920): 200 x 100 mm concrete pavers
  in a 90° herringbone, faded terracotta / grey; a strip of slotted drain slabs between the painted kerb and the pavers.

## Interchanges in the detail domain (from OSM bridge clusters)

Kwame Nkrumah (Circle) 5.5692,-0.2174 · Ako Adjei (Kanda) 5.5721,-0.1903 · Obetsebi Lamptey 5.5608,-0.2293 ·
Tetteh Quarshie 5.6231,-0.1764 · Pokuase 5.6836,-0.2770 (4 levels) · Flowerpot 5.6291,-0.1541 · Achimota Forest Rd /
Apenkwa 5.6202,-0.2298 · Mallam 5.5713,-0.2835 · Airport Hills flyover 5.6193,-0.1527 · Hilla Limann Hwy 5.5734,-0.1988.

## Tools

- Poses: `tools/roads/make_poses.py` -> `tools/roads/poses.json`; shoot with
  `node tools/m5shots.mjs --base=http://127.0.0.1:5177/ --posefile=tools/roads/poses.json --out=NAME [--poses=a,b]`.
- Interchange look-dev: `node tools/roads/icshots.mjs --posefile=tools/roads/ringposes.json --out=NAME --poses=... --bare`
  (`--bare` hides buildings, walls and landmarks so decks and piers read).
- Regenerate sites: `cd pipeline && uv run python ../tools/roads/footbridges.py` and `../tools/roads/interchanges.py`
  (read cache/stage/osm.pkl and roads.pkl; after a `roads` stage run, rerun interchanges.py so kits match the packs).
- Bench without touching dist/ or :4173: `OUT_DIR=dist-roads PREVIEW_PORT=4178 node tools/bench.mjs roads --presets=high,low`.
  Results: `docs/perf/2026-10-08-roads-{high,low}.json`; the session's starting commit (aa8a97f) as `roads-base-*`.
- Before shots: `docs/screens/roads-before/`; after: `roads-pavers`, `roads-labels`, `roads-fb`, `roads-tools`,
  `roads-ic-v1`, `roads-ic-kit`, `roads-circle`, `roads-kit-edit*`, `roads-ic-more`.

## Gotchas

- A hash-only URL change does not reload the app in the Browser pane: change the query (`&r=N`).
- The Browser pane pauses rendering when hidden: `__accra.ready` never resolves there; use Playwright scripts.
- Street View does not render in headless Playwright (black, "no imagery"); look at it in the Browser pane (shown).
- `vColor` is a vec4 in three r186's fragment shader (`vColor.rgb`).
- After changing a Vite config import, restart the dev server (`preview_stop` / `preview_start accra-roads`).
- The pipeline's bridge records carry no OSM id at runtime: zones work by geometry (deck middle or any vertex inside).
- Low: one long frame (~380 ms) when the road texture arrays upload after flyable (compressedTexSubImage3D); it lands in
  the bench's warm-up window now. Not new, but worth a look (upload layer by layer).

## Log

- 8 Oct: read the road pipeline and runtime, listed footbridges (189 OSM footway bridges, ~45 over major roads) and
  interchange clusters, shot the before views, looked at the reference.
- 8 Oct: slice 1 committed (ab8ff7f): block paving, names stage, layered labels, label modes.
- 8 Oct: footbridges (two designs, 29 sites), zones, toolbox (select / transform / settings / areas / save), checked
  with tooltest.mjs (select, drag, area saved to the file). Fixed: old ramps left behind (touch zones), sidewalks of
  road overpasses mistaken for footbridges, gizmo axes, area labels too high, commercial landuse names in "where".
- 8 Oct: diagnosed interchanges (topology from OSM mostly right; decks were thin slabs on posts, approaches blank walls,
  merges z-fighting) and rebuilt every deck as a structure (4f7f113). Fixed on the way: black holes where approaches end
  on roundabouts, walls and caps of hidden decks, 2.8 m steps at lifted roundabouts (8% grade relax, joined ends).
- 8 Oct: interchange kits (shared deck builder, seed tool, structures worker, toolbox per-deck controls), 13 kits.
- 8 Oct: benchmark found new 30-65 ms frames from the labels (DOM re-texting) and a 710 ms frame on Low from processing
  names in one go; fixed (stable label elements, 6 new per update, names in 4 ms slices after the road textures).
  High 164.6 fps / p99 9.4 / worst 13 (base 163.3 / 10.7 / 13); Low 577 / 3.2 (588 / 3.0).
