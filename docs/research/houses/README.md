# Houses: roofs first, then porches, balconies and doors

Kobina, 10 Dec 2026: the procedural ("rendered, not modelled") buildings "look good for a start but are mostly basic
(like boxes and roofs and windows only) and lack many things that exist on a real house; especially a real Ghanaian
house." He asked for roofing materials and surfaces as in his reference pictures (clay, unpainted steel, rusted steel,
painted metal, shingle and stone-coated tiles, at their own rates), depth in the roofing (shader, normal maps, parallax
occlusion), joint covers, rain gutters and drain pipes, hip roofs that hold a water tank, his two tank models (the old
one mostly, a copy of its geometry with the new one's look sparsely), parapet height and the secret roof as settings,
solar arrays of 1 to 8 from his panel model; then porches, balconies, front doors (a door shader for panel and security
doors, and inner doors later); and the house styles generalised with settings exposed for tuning. "PLEASE don't cut
corners and make shitty looking things."

**The findings are an interactive page: [page/index.html](page/index.html)** (the live house configurator, the live
roof-surface shader, the tables and every source). Open it through any dev server
(`http://127.0.0.1:<port>/docs/research/houses/page/index.html`); it is also published as a private artifact. Its
pictures (`page/img`, his references and game shots) are git-ignored. `page/roofs.js` is the roof shader's reference
for the port into the game; `page/data.js` holds the research tables and the source list.

Marks, as in the other research: **[Source]** a document or the people who made it, **[Press]** a journalist or a
seller's listing, **[Forum]** a forum or a developer's post, **[Ours]** our own code or measurements, **[Mine]** a
judgement or an estimate.

## The parts: balconies, doors, windows, porches, garages, AC units (12 Dec 2026)

The field guide for the second half of the houses work is [parts-research.md](parts-research.md): plan shapes and
sizes, balconies (kinds, sides, railings), entrance doors (Turkish steel doors, timber panel, aluminium glass),
windows (louvre, tinted aluminium sliding, casement, burglar bars), porches and verandahs, garages and carports, and
split AC outdoor units (sizes from makers' sheets, where they sit, brackets, trunking, cages), with a weathering table
and generator defaults. Every claim is marked sourced [S] or inferred [I]; how common each part is was found nowhere
and is inferred throughout, to be checked with a Street View tally.

## The short answer

1. **Accra's roofs are metal, and metal is eight different things.** 2021 census: metal sheet 82.8%, asbestos 8.2%,
   concrete 3.1%, tiles 0.4% (national) [Source]. Greater Accra in 2000 was 48.3% asbestos and 40.6% metal [Source]:
   asbestos is the old estates and government bungalows; almost every new house is aluminium or aluzinc. The profiles:
   corrugated zinc (76 mm, 18 mm deep), long-span IBR (ribs 171.5 to 178 mm, 37 mm tall), step tile (ribs 203 mm, a
   28 mm step every 300 mm), standing seam ("self-lock", pans 300 to 500 mm, seams 25 to 40 mm), stone-coated tile
   (1340 x 420 mm, cover 1290 x 370), asbestos Big Six (146 mm, 48 mm deep); clay and concrete tile and shingle are
   rare [Source, Press]. Proposed rates per district are in the page.
2. **Depth from maths, not textures.** Each profile is an analytic height, so its normal, parallax and self-shadow need
   no texture reads and never show a tile seam. Each wave fades once it is under about half a pixel and its lost slope
   goes into the roughness (band-limiting plus the Toksvig/LEAN idea), so a sheet does not shimmer from a plane
   [Source for the pieces, Mine for the whole]. No studio has published its roof shading; GTA V uses normal maps and
   POM on high settings, never tessellation [Press]. Textures stay for grain (stone chips, shingle grit) and
   weathering, through the anti-tiling sampler and the generic fade. A prototype of all eight surfaces runs in the page.
3. **Parts from the skeleton's edges.** Ridge and hip caps, fascia, gutters, barge flashing from the roof kernel's own
   eave, ridge and hip edges, into a per-chunk near layer (about 150 triangles a house: 3 M over 20,000 houses, so
   never city-wide); downpipes as instanced props; bare eaves get instanced strips of real profile near the camera
   (parallax never changes a silhouette). Many ordinary Accra houses have no gutters [Mine].
4. **Secret roofs** are low-pitched sheet roofs behind parapets with box gutters, fashionable since the 1970s
   [Source]. Parapet height (0 to 1.8 m), coping and the secret roof become settings; the hidden roof is the kernel's
   capped hip on the inset footprint.
   *Built 11 Dec 2026 (Quality.secretRoofs, High and Ultra).* The hidden roof is a hip (22% gables) of a sheet kind
   (long-span, step tile, standing seam) on a course of block 0.15 m off the deck. It stands 0.3 to 0.65 m in from the
   parapet's inner face, with its ridge 0.1 m under the parapet's top. Its caps and a galvanised box gutter come with
   the roof parts. Parapets of secret roofs are 0.9 to 1.5 m. A share of all flat and secret roofs get a coping
   (40 mm proud of both faces, painted with the walls) and outlets through the parapet with PVC downpipes. 45% of
   secret roofs leave a back corner of the slab open (2.6 to 3.6 m square) for the water tanks [Kobina]. The rates are
   estimates (houses: upscale 24%, planned 12%, estate 7%; flats and institutions less). Editor: Roof shape "Secret
   roof", and Parapet height, Coping and "Open deck for tanks".
5. **Tanks.** His overhead tank file holds two worn tanks (black, white), each 1.14 x 1.23 m (a 1000 L Polytank's
   size), about 260 triangles, one 1024 px texture set: used mostly. The plastics tank is 30,000 triangles with no
   texture, so "its look" is a material: the worn black tank's geometry and normal map with clean glossy black plastic
   (rendered side by side in the page). Placements: flat-roof stands, a tank house through the hip, a tank deck on a
   capped hip, towers of 2 to 6 m, the ground. All three models are CC BY 4.0: ATTRIBUTION.md before they ship.
   **Built (11 Dec 2026, High and Ultra, `Quality.roofTanks` 150 m):** his two tanks as they come (geometry, normals,
   UVs, his three textures as KTX2, double-sided as his file is), plus the new black look, stand straight on the slab
   with no stand or platform [Kobina: "only tanks not on roofs stand on a platform"]. On flat roofs as before, and in
   the open deck of a secret roof, one to four in rows. Worn black 70%, worn white 16%, new black 14%, sizes up to 1.15
   times his 1000 L tank [Mine]. Beyond 150 m and on Low/Medium the props' plain cylinder in the same colour. His
   model's credit is in ATTRIBUTION.md.
   **Yard tanks built (11 Dec 2026, High and Ultra, `Quality.yardTanks` 0.85):** houses whose roof cannot carry the
   tanks (pitched, or a secret roof with no open deck) keep them in the yard on a stand: a welded angle-iron stand
   (2.0 m) 50%, block piers under a cast slab (1.4 m) 25%, a braced tower with a ladder (4.8 m, two storeys and up)
   10%, a concrete pad 15%; one tank, or two side by side where the yard has room [Mine: rates and heights are
   estimates]. The pipeline finds the spot behind each house (`yards.py`: off its back or side wall, in its compound,
   clear of the gate), and each tank's grey PVC outlet runs down from under it into the ground.
6. **Solar is rare**: 7.6 MW of small residential PV in all Ghana at the end of 2025, under 500 net-metered systems
   [Press], so about 1 to 3% of roofs [Mine]. His panel model (28 triangles, 512 px) instanced; the array on the face
   nearest south, or on 10 to 15° frames on flat roofs.
7. **Porches, balconies, doors.** Porches recessed into the footprint (the outline, walls and collisions unchanged);
   balconies over porches with precast vase balusters, steel or glass; Turkish steel security doors dominate Accra
   [Press]; a door shader of SDF panels in three families. Windows: about 60% tinted sliding, 30% louvres, burglar
   proofs nearly everywhere on ordinary houses [Source, Mine].
8. **Styles**: compound house, colonial bungalow, chamber-and-hall row, estate house and flats, modern detached,
   classical and contemporary villas, storey building with shops, uncompleted. Detached houses are 64% of dwellings,
   compound houses 22% [Source]. Each style becomes a preset of all the settings, with its rates in a Houses pane.

## What the game has today [Ours]

`src/gen/buildingsM5.ts` plans each building (type, district, palette, `planRoof` in `src/gen/typology.ts`);
`wasm/accra-gen/src/roof.rs` builds hip, gable, skillion and flat roofs from a weighted straight skeleton with eaves,
soffits and flat-roof parapets (fixed per type, 0.35 to 1.0 m; inner face and cap in the roof colour; no coping); the
roof branch of `src/render/materials.ts` draws sheet (cos ribs, fbm rust), tile (a grid) and concrete, with the normal
bent within `facadeRelief` (60/90 m on High/Ultra), no parallax. Rooftop clutter (`src/gen/buildingDetail.ts`,
`src/render/props.ts`) only on flat roofs. The building Properties (`src/editor/panels/building.tsx`) set floors,
storey height, roof shape, roof material (sheet, tile, concrete), roof and wall colour; stored as `BuildingEdit` in
`world.json`. Before shots: `docs/screens/looks/buildings/houses-before-*.jpg` (git-ignored).

## Decisions asked of Kobina

Order (roofs, doors, porches; or one house type end to end), deciding in the worker from the seed versus the
pipeline, projecting porches where the plot allows or never, CC0 scans for grain and weathering.
