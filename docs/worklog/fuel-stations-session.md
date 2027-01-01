# Fuel stations, 1 January 2027

Kobina: the stations are good first models but not realistic and not very editable; the scale looks bad, the ground is not
editable, nothing is used or worn, the pumps have no hose or nozzle, the marts are poor; rename and rebrand the lot; signs that
look real. What was found, decided and built: `docs/research/fuel-stations/README.md`.

## Reused

- The supermarket's rack designs, goods, row material and rack picture material (`wasm/accra-mall`, `src/mall/racks.ts`, `goods.ts`).
- The street shops' stocked room behind glass, for the shops nobody can enter.
- The editor's drawn surfaces and dropped kerbs, for the forecourts; the roads' decal layer, for the oil.
- The local lights, for the canopies' lamps; the pumps' place in `wasm/accra-yard`; `CopyStore` for everything placed many times.

Turned down: the mall's whole shop (870 KB of wasm and some 20 MB of pictures), the train station's five shelf pictures (too
few), goods as pictures alone at arm's length (they melted).

## On the maps and in Fly-to

Kobina: fuel stations searchable by area with "filling station" or "fuel station", and by company; the train stations, the airport and the mall on the
map and in the search, new names beside the real ones.

- **Search.** A station is found by its company and area ("BoilMax Tabora"), by "fuel", "filling", "petrol" or "gas station" with an area, in either order,
  one or many. The renamed places answer to both names; a result found by its old one shows it beside the new one. Entries: `src/search/places.ts`. Each
  station's area is in its row (`n`, from `tools/fuel/plots.py`), so the page looks nothing up. What is changed in the editor is found at once.
- **Ranking in Rust** (`wasm/accra-search`): each distinct name held and judged once. Held against the old TypeScript on 1,500 searches: 1,496 the same in rank and
  order; the other four have a plural typed, which now counts as the word. On the same names 1.5 ms a search against 3.0; 2.1 ms with the 12,802 entries there are now.
  Building the index 25 ms against 26.
- **Maps.** Signs for pumps, train stations, the airport and the mall on the big map and the minimap (`src/services/map.ts`, `sights.ts`; which of them a view has is asked in
  `wasm/accra-map/src/signs.rs`, in the maps' own worker). The name shows under the pointer; a click sets the waypoint there.
- The two fuel names missed before: Mobil is Subtotal, every Allied is Allegedly (`tools/fuel/companies.py`).
- Checks: `tools/search/searchcheck.mjs` (1,118 searches; with words after it, lists what they find), `tools/search/mapcheck.mjs` (in the game).
- Tema and Tema Harbour stations are 84 m apart: their signs lie over each other until the map is brought closer. The signs' own time in the worker was not measured.

## For everything, not only the stations

- **Loose soil and wheel ruts stop at a drawn surface** (`Areas::free_beside`, `free_line` in `wasm/accra-gen/src/roads/surf.rs`): an
  unpaved road's soil lay across whatever was drawn over it.
- **What opens near the camera on Low and Medium** knows every chunk with a station (`src/gen/openSites.ts`): 378 stations
  reached outside the old box and were drawn late or never.
- **No shop behind somebody's wall** (`plots.py`, `walled`): 22 shops stood behind a compound wall, cut off from their own pumps. 39 shops changed: most
  moved or shrank, four found no place and are gone.
- `tools/perf/cpuprof.mjs` takes any place in the city.

## Cost

- Scales with the stations in reach: `Quality.forecourt` (whole, middle, far, in metres) 0/25/90, 10/45/150, 22/70/260, 35/110/420.
- High, 1920 x 1080, no traffic, at a station with a shop one walks into (`n3950017306`), from the road: 15 more draws in the picture
  and 11 in the sun's shadows, some 10,000 triangles each (`tools/perf/waste.mjs`, with and without `fuel:0,forecourt:0/0/0`).
- Frame times, M3 Pro, 1920 x 1080, no street life, machine quiet (`tools/perf/ab.mjs --set=fuel:0,forecourt:0/0/0`, two pages in turns, 3 or 4
  rounds of 120 or 160 frames, median, with the stations / without):

  | Preset | From the road | Before a walk-in shop's front | Budget (p50) |
  |---|---|---|---|
  | Low | 2.68 / 2.74 ms | 2.76 / 2.51 | 3.0 |
  | Medium | 2.65 / 2.70 | 2.76 / 2.57 | 6.5 |
  | High | 10.2 / 9.5 | 11.75 / 8.86 | 7.0 |
  | Ultra (rounds 1 to 4 ms apart) | 16.4 / 15.6 | 18.9 / 14.7 | 14.0 |

  (Low before the shop: `forecourt` alone off.) High from 150 m up: 14.61 / 14.56. Of the shop front's 2.9 ms on High the pumps, signs and goods are 0.2; the rest is a
  wall close by where there is a yard and sky without it. In one page on High: that front 11.8, a blank painted wall 12.9, a shut glass shop 10.3, a shuttered one 8.7, a
  plain street 10.3. **High and Ultra are over their budgets in these views with no station in them**: not the stations' doing, and not looked into here.
  The bench flight was not run.
- Files: gen wasm 1,399 → 1,443 KB, yard wasm 193 KB, signs 1.26 MB, the stations' table 110 → 342 KB (32 → 110 KB zipped). Fetched only once a shop
  one walks into is near, never before the city is flyable: the shelves' pictures (colour and depth) 2.9 MB on Low and Medium, 4.4 on High, 8.5 on Ultra,
  and the real goods 2.3 MB on High and Ultra.

## TypeScript left

`src/fuel/*` and `src/services/*` read rows, hand them to Rust and make three.js objects from what comes back; the editor's panels are
UI. The tables of looks and prices (`atlas.ts`) are data. Nothing there loops over corners or bytes. In the search: taking accents off a name needs the browser's
Unicode tables (`norm` in `src/search/engine.ts`), and the lists of entries are put together from the city's files once.

## Open

- The playground page the stations were made on (`playground/services.html`, with `src/playground/stationSet.ts`) is shared with the workshops and goes in with them; until then
  `tools/fuel/page.mjs` and `shelves.mjs`, which need it, run only where it is. The workshops' and chargers' signs on the maps wait for the same.
- High and Ultra over their budgets with and without the stations, as above.
- A power pole stands in the forecourt at some stations (`n3974508562`, `n8955816303`): the poles are the power grid's.
- Seen in passing, not touched: `src/render/materials.ts:1137` turns the roofs' own shadow off the way the shops' sun was (it asks for a
  DirectionalLight; the game's sun is a `SunLight`), so on Ultra it never applies.
