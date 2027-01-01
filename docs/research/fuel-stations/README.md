# Fuel stations: what was found and what was decided

1 Jan 2027. Kobina: "all the stations are good first models but not realistic and not very editable. the scale looks bad
the ground is not editable. there's not signs of use or ware anywhere. the pumps are not great, no hose, nozzle. the
marts are not editable to good looking either."

His answers: short notes only (no page); all four kinds of source; about 12 joke names; real walk-in shops at the main
stations and fake rooms at the rest. New pictures, if any, come from Nano Banana through Gemini.

## What is wrong today

Seen in the game on High at six stations (`tools/fuel/shoot.mjs`), and counted over the 628 rows of
`src/fuel/stations.gen.ts`:

| Fault | Number |
|---|---|
| Pumps are three stacked boxes with a black rectangle; no hose, no nozzle | 0.94 m wide, 1.95 m high |
| Lane between parallel islands too narrow for two cars side by side | 388 stations have such lanes; median 4.0 m clear, 305 under 6 m, 229 under 4.5 m |
| No forecourt: islands stand on bare earth or a drive loop | all |
| No shop at any of the six looked at | 6 of 6 |
| Blank canopies: no lights, panel joints, gutters or hanging signs | all |
| Nothing stained or worn | all |
| Real companies' names, logos and station designs | 407 stations |

## What was found

| Point | Figure | Source |
|---|---|---|
| Pump, height × width × depth | 2100 × 1200 × 610 mm; sold in the Middle East, Africa and South East Asia | [Gilbarco LS300](https://www.gilbarco.com/sea/sites/gilbarco.com.sea/files/pdfs/LS300%20Datasheet-Sep.pdf) |
| Hoses | 2, 4, 6 or 8 a pump, hung from the head, half of them on each side | same |
| Readout digits | 40 mm (volume and money), 25 mm (price a litre) | same |
| Hose reach | 3 m hanging, 4 m on a retractor | [Wayne Helix 4000](https://doverfuelingsolutions.com/content/dam/dfs/Brochures/Fuel%20Dispensers/wayne-helix-4000-fuel-dispenser.pdf) (search extract; the sheet refused to open) |
| Spout | 16 mm petrol, 19 mm diesel | [Gilbarco SK700-II](https://www.gilbarco.com/sea/sites/gilbarco.com.sea/files/pdfs/SK700_II_WEB.pdf) (search extract) |
| Canopy clearance | one American town allows 16 ft (4.9 m) at most | search extract of a municipal code; not opened |
| Island spacing and width, canopy clearance in Ghana | **not found** | the Energy Institute's guide shows its contents only; the NPA's standards were not found |
| Lit letters | 50 to 80 mm deep with LEDs, 130 to 150 mm before | [Channel letter](https://en.wikipedia.org/wiki/Channel_letter) |
| Games: companies | GTA V's are parodies (Xero, RON, Globe Oil, LTD) | [GTA Wiki, Xero](https://gta.wiki/w/Xero_Gas), [RON](https://gta.wiki/wiki/RON) |
| Games: shops, pumps | some shops can be walked into; a pump blows up when shot or driven into; a jerry can between two pumps | [GTA Wiki, stations](https://gta.wiki/w/Gas_Station) |
| How one artist built a station | modular pieces, one master material, colour masks, tyre tracks as splines and decals | [80.lv](https://80.lv/articles/creating-a-roswell-gas-station-in-ue4-001agt-002mrs-004adk) |
| Hoses that move | position-based rods run hundreds of strands in real time | [Autodesk](https://research.autodesk.com/app/uploads/2023/03/positionbased-elastic-rods.pdf_rec9Y0aAgfMOx129x.pdf) |

From Kobina's two photographs of a real Accra station: block paving gone dark with oil in the lanes; concrete pads round
the islands; a painted steel grating over a drain along the front edge; tank covers in a concrete pad; slanted steel
guards at the island ends; fire extinguishers and notices on the columns; a wheeled bin; entry and exit blades; service
bay with a roller shutter; the shop's glass front; white bay lines; tank vents; a water tank on a stand.

## What was decided

1. **Lane**: 6.5 m clear between islands where the plot has room, never under 5.6 m. This is our own reckoning from two
   1.8 m cars, a door opened between them and the island's guard, not a published figure. Where the canopy is too small
   for it, an island goes rather than the lane.
2. **Pumps** at the LS300's size, made in Rust: body, head, readouts, holsters, nozzles, hoses. Hoses are still shapes
   until one is used.
3. **Canopy, islands, signs, pumps** move from TypeScript (the old `src/gen/fuel/kit.ts`, gone since) into Rust.
4. **The forecourt is an outline** on the surfaces system that exists (`src/editor/modules/surfaces.tsx`): corners to
   drag, a material to pick, its wear a setting. It follows the plot; nothing is laid outside it.
5. **Wear is drawn from masks fixed to the world**: oil where cars stop, tyre marks along the lanes, rust under steel,
   rain streaks below the canopy edge. Nothing repeats.
6. **Shops**: real at the main stations and drawn only when seen; elsewhere a kiosk or shut shop with the room box behind
   its glass.
7. **Not used**: the shop interior and shelf packs on his drive (no licence stated, real brands on the goods) and the
   rusty pump (no licence stated). Our own mall, train station and market fittings do the work.

## The companies

Drafts he picked from; he may change any.

| Was | Now | Line |
|---|---|---|
| GOIL | BoilMax | More Power. More Miles. (his own billboard, `boilmax` in `src/render/ads/catalogue.ts`) |
| TotalEnergies | Subtotal | Taxes not included |
| Shell | Snail | You will get there |
| Star Oil | One Star | Rated by our customers |
| Puma | Bush Cat | Nine lives per tank |
| Allied | Allegedly | Clean fuel, allegedly |
| Frimps | Skimps | Almost a full litre |
| Petrosol | Petrosorry | Come back tomorrow |
| Gulf | Gulp | For thirsty cars |
| Zen | Zzzen | Attendant is sleeping |
| Top Oil | Top Up | Ten cedis' worth |
| Lucky Oil | Good Luck | You will need it |

The unnamed stations and the smaller real companies share the smaller of these; Mobil went to Subtotal.

## What was built

| Part | What it is | Where |
|---|---|---|
| Companies | twelve, each with its mark, colours, price sign, canopy, shop sign and line; one sheet of 1.26 MB | `src/fuel/atlas.ts`, `tools/fuel/signs.mjs` |
| A station's layout | one row a station, decided once for all 628 | `tools/fuel/plots.py` → `src/fuel/stations.gen.ts` |
| Canopy, islands, shop, signs | one description in Rust: the collision, the plain form (Low, Medium) and the full one (High, Ultra) | `wasm/accra-fuel` |
| Pumps, hoses, fire points, bins, oil, cones, air posts | models in three levels | `wasm/accra-yard` (`pump.rs`), `src/fuel/forecourt.ts` |
| Ground | the editor's own drawn surface, up to the road's own edge; oil at the pumps | `src/fuel/ground.ts`, `wasm/accra-gen/src/roads/deco.rs` |
| Shops | 96 walked into, 179 with a shut glass front, 113 kiosks, 22 shuttered, 218 stations with none | `wasm/accra-fuel/src/{shop,inside}.rs`, `src/fuel/shelves.ts` |
| Search and maps | found by company, by area, by "fuel station" in any order; a sign on both maps with its name | `src/search`, `wasm/accra-search`, `src/services/map.ts` |
| Editing | the station and each of its parts picked, moved, set, added and taken away | `src/editor/modules/fuel.tsx`, `src/editor/panels/fuel.tsx` |

Changed from the plan: goods as pictures alone did not stand being looked at from a metre, so within three metres on High and Ultra
they are the supermarket's own goods. Low and Medium have the pictures at every distance.

**His to change**: the twelve names and lines; which stations have a shop one can walk into (`Shop` in a station's Properties).

Checks: `tools/fuel/editcheck.mjs` (every control in the editor), `tools/fuel/walkin.mjs` (the doors, walked through),
`tools/fuel/shoot.mjs` (the ring of views), `tools/search/{searchcheck,mapcheck}.mjs`, `cargo test` in `wasm/accra-fuel` and `wasm/accra-yard`. How it went and what it
costs: `docs/worklog/fuel-stations-session.md`.
