# Airport City north to the Tetteh Quarshie Interchange: reference notes and status

Street 1 of M5 Track B, continued (scope extended 8 Oct 2026): the Liberation Road frontage from the Airport roundabout
to the Tetteh Quarshie Interchange, 180 m either side of the road, plus a 420 m disc around the interchange. Numbers
(#) are the inventory ranks ([inventory.md](inventory.md), labels on [map.png](map.png)); specs:
`src/hero/areas/airportNorth.ts`. Looked at only (Street View Aug and Sept 2024 on Liberation Road and the bypass, Feb
2016 on Spintex Road, the satellite, Commons): nothing saved, traced or used as texture.

Commons photos looked at: [Accra Mall Entrance Panorama.jpg](https://commons.wikimedia.org/wiki/File:Accra_Mall_Entrance_Panorama.jpg)
(licence on its page; nothing kept).

| # | id | building | what it is (from reference) | status |
|---|---|---|---|---|
| 3 | w448285307 | KASS Towers | About 18 storeys on a rounded stadium-shaped plan: continuous white balcony bands with solid fronts wrapping the tower, grey glazing behind, a darker glazed core on the east end rising past the roof. Liberation Rd 5.60900,-0.17680 h333 fov 22 (a billboard names it) and the bypass 5.60860,-0.17560 h345 (Aug 2024). | specced |
| 4 | w1079098324 | Residential slab west of Liberation Rd | 16–17 storeys: white panels with a grid of punched windows on the long faces, orange-edged balcony stacks on the ends, a louvred white crown; green netting on one end in Aug 2024. 5.61240,-0.17600 h322. | specced |
| 14 | w1245608370 | Mirage Residence | About 11 storeys of stacked rounded balconies, brown and beige. 5.61240,-0.17600 h280 and 5.61330,-0.17595 h265 (behind trees). | specced |
| 38 | w1452351681 | Fidelity Bank | Four storeys of orange aluminium frames and blue glass. 5.61330,-0.17595 h265. | specced |
| 15, 19, 23, 29, 30, 32, 37, 42, 50 | w1079098325…333 | Premier Place apartments | Five to seven storeys, white and dark grey render with red panels, glass-railed balconies. Same view. The height raster overstates these small footprints. | specced |
| 5 | w1133326040 | Villagio Vista, yellow tower | About 25 floors; long faces in a mosaic of vertical panels in mustard, olive and khaki, short ends white render with ledges; a wide box of floors 16–22 overhangs about 8 m at the north-east end and past the south-east face (seen from both sides). Liberation Rd 5.61950,-0.17620 h295 fov 30 and 5.62150,-0.17640 h248 (Sept 2024); satellite. Reworked 8 Oct on Kobina's review ("a very important building in the city"): the overhang was too small. | specced |
| 7 | p608141166 | Villagio Vista annex | The OSM part "Sky Bar 25" beside the yellow tower; nothing tall stands there in the north-east view, so a low white annex. | specced |
| 12 | w608141164 | Villagio Vista, red tower | About 16 floors, red-orange-yellow mosaic on the long faces, white ends, a white band of floors cantilevering off the south-west side, rooftop pool. Kobina: faithful. Slivers #2 and #11 over it are skipped. | specced |
| 33, 22 | w608141169, p608141168 | Villagio, green block ("Aqua Tower" in OSM) | A long 7-storey block in lime and olive mosaic with an 11-storey block at its north-west end, white short ends, roof gardens. 5.62150,-0.17640 h248 fov 28 (Sept 2024). Reworked 8 Oct: it was blue-black glass before. | specced |
| 45, 156, 191, 82, 83 | | Villagio podium pieces | Satellite only. | specced, low confidence |
| 34 | w512899518 | African Regent Hotel | Salmon-pink render, stepped blocks of four to five storeys, stair towers above the roof, small windows; a peach panel wall with terracotta piers on Liberation Rd (the wall comes from the compound-wall stage). 5.61906,-0.17628 h260 (Sept 2024). | specced |
| 59 | r8418096 | Accra Mall | One tall storey of mustard-tan render, grey metal fascias on angled struts, entrance towers with louvred upper parts under wide dark canopies, dark red stone piers. Commons panorama; interior photospheres only on Street View. | specced |
| 1, 8 | w1124774602, w1124774603 | The Signature apartments (OSM landuse "The Signature", way 1124774601) | Two parallel terraced slabs whose floors step back towards each other, so from the south-east they read as a V: the south-east slab (#1, 19 storeys) is full height at its north-east end and steps down towards the south-west, the north-west slab (#8, 18 storeys) the reverse. A white grid of thick slab edges and columns, white walls with dark-brown timber-look panels framing tall dark windows, glass-railed balconies on the tall ends, planted terraces behind white parapets and glass rails, a glazed white podium. Commons [The Signature Apartments, Ayawaso West (P1100124).jpg](https://commons.wikimedia.org/wiki/File:The_Signature_Apartments,_Ayawaso_West_(P1100124).jpg) (from the south-east; looked at only, licence on its page), satellite, interchange ramp 5.62470,-0.17560 h48 (Aug 2024). Earlier I took the terracing for a leaning slab; rebuilt 8 Oct. | specced |
| 6 | w444487591 | Dark glass tower NE of the interchange | Edge of the same view. | specced, low confidence |
| 9, 13, 16 | w490878245, w490878243, w490878242 | Polo Heights: Saddle, Mallet, Chukka blocks | Cream residential blocks with serrated plans, roof terraces and stair cores (satellite); trees on Liberation Rd. | specced, medium-low confidence |
| 36 | w40650035 | Office block in front of Polo Heights | Four to five storeys, satellite only. | specced, low confidence |
| 10, 17, 18, 21, 24–27 | Open Buildings | Construction site north of Airport Rd (between Liberation Rd and the bypass) | Low concrete frames going up and four tower cranes (bypass 5.60860,-0.17560 h345, Aug 2024). The height raster's 26–40 m is taller than what stood then. | specced (frames, cranes) |

## Still to look at and author

City Galleria (#28: only 2016 imagery, when it was a frame), #56 (relation at the interchange roundabout), #71, #31
(school), #35, #39, #41, #43, #44, #53 The Elizabeth, Calvary Baptist Church (#47; pitched roofs, left to the procedural
generator for now), and the low compounds and villas along the frontage (procedural for now).
