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
| 1 | Block paving: procedural interlocking pavers on every raised sidewalk and pedestrian area | in progress | `src/render/roadMaterial.ts` (layer 5), `src/gen/roads.ts` |
| 6 | Label modes (All / Here / Off, `L` cycles, remembered) | todo | `src/ui/labels.ts`, `src/main.ts` |
| 4 | More names: junctions, localities, POIs, street names along roads | todo | `pipeline/accra_pipeline/names.py` -> `public/data/names.json` |
| 2 | Footbridges: two designs (steel bowstring arch: Shiashie, Spanner; concrete girder with mesh railing: N1), placed from OSM | todo | `src/roads/footbridge.ts` |
| 5 | Toolbox: select + transform structures, draw and name areas, save to `public/edits/city-edits.json` | todo | `src/ui/toolbox.ts` |
| 3 | Interchange kit (decks on smoothed alignments, vertical curves, box girders, hammerhead piers, MSE approaches, merges and gores) fitted per interchange | todo | `src/roads/interchange.ts`, `src/roads/specs/*` |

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
