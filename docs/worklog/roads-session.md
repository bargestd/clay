# Work log: roads upgrade and city tools

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "Roads upgrade and city tools" (Claude Desktop), started 8 Oct 2026 on Kobina's word. Shares the checkout with
the Buildings (M5), Lighting and Terrain sessions: stage by path or hunk only, never stash / reset / `add -A`. Dev
server: preview `accra-roads` on :5177 (`tools/vite.roads.config.ts`, HMR off, own dep cache).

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
| 2 | Footbridges: steel bowstring arch (Shiashie, Spanner) and concrete girder (N1), 29 OSM sites | **done** | `src/roads/footbridge.ts`, `footbridges.gen.ts` (`tools/roads/footbridges.py`) |
| 5 | Toolbox: select + move / turn / stretch structures, design and deck settings, duplicate / reset / hide; draw and name areas (building, road stretch, place); saves to `public/edits/city-edits.json` | **done** | `src/ui/toolbox.ts`, `src/roads/edits.ts`, `tools/vite.edits.ts` |
| 3 | Interchange kit fitted per interchange | next | `src/roads/interchange.ts` |

### How the placed structures work

- Sites come from OSM (`tools/roads/footbridges.py`): chains of footway bridges >= 25 m crossing a road, minus the
  sidewalks OSM draws beside road bridges. Each site: walkway path in the bridge's own axes, main span, carriageways
  under it (piers go in the gaps), stairs from the OSM steps at the ends (else down along the road).
- `src/roads/structures.ts` builds them near the camera (2.6 km, one per frame) as `structroot_<id>` groups with
  `struct_<id>` (road material copy, concrete), `struct_<id>_steel` (painted steel) and `structfence_<id>` (procedural
  welded mesh, transparent, not a shadow caster). ~7.5k triangles each.
- Zones: each structure's footprint (padded 30 m, decks <= 6.5 m wide, any vertex inside) goes to the gen workers
  (`GenZones`), and `buildRoadBase` leaves those pipeline decks out, ramps included. A moved structure's old site keeps
  its zone. Edits call `streaming.invalidate(['roads'], rect)` for the old and new footprints.
- Edits: `public/edits/city-edits.json` (tracked). Dev servers save there through `POST /__edits` (plugin in
  `vite.config.ts`); static builds keep edits in localStorage and offer Download.
- Harness: `window.__accra.roads = { structures, toolbox }`; `node tools/roads/tooltest.mjs [--area]` clicks, drags
  the gizmo, draws an area (Playwright; the Browser pane pauses rendering when hidden, so do not script it there).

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
- Before shots: `docs/screens/roads-before/`.

## Log

- 8 Oct: read the road pipeline and runtime, listed footbridges (189 OSM footway bridges, ~45 over major roads) and
  interchange clusters, shot the before views, looked at the reference.
- 8 Oct: slice 1 committed (ab8ff7f): block paving, names stage, layered labels, label modes.
- 8 Oct: footbridges (two designs, 29 sites), zones, toolbox (select / transform / settings / areas / save), checked
  with tooltest.mjs (select, drag, area saved to the file). Fixed: old ramps left behind (touch zones), sidewalks of
  road overpasses mistaken for footbridges, gizmo axes, area labels too high, commercial landuse names in "where".
