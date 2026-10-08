# Airport City: reference notes and status

Street 1 of M5 Track B (PLAN.md). Area: Liberation Road to the Airport Bypass, Airport Road (the Marriott) to South
Liberation Link and Opeibea; box 5.5965–5.6075 N, 0.1805–0.1725 W. Numbers (#) are the inventory ranks
([inventory.md](inventory.md)) and the labels on [map.png](map.png). Specs: `src/hero/areas/airportCity.ts`.

How these notes were made: Google Street View (captures Aug 2024 on Liberation Road, North Liberation Link and the
Airport Bypass; Feb 2016 on some internal roads), the Google satellite view, and Wikimedia Commons photos, all **looked
at only**: nothing saved, traced or used as texture. Footprints are OSM or Open Buildings; floors are counted from the
views; heights in the inventory come mostly from the Open Buildings 2.5D raster and are overridden by the counts.
Links: Street View `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=<lat>,<lon>&heading=<h>`.

Commons photos looked at (licences recorded, nothing kept):
- [Airport City, Accra Ghana.jpg](https://commons.wikimedia.org/wiki/File:Airport_City,_Accra_Ghana.jpg), Fanti Salms, 6 Aug 2022, CC BY-SA 4.0: Stanbic plaza, NIB/CBG glass towers, curved balcony block.
- [Airport City Accra.jpg](https://commons.wikimedia.org/wiki/File:Airport_City_Accra.jpg), CC BY-SA: CBG HQ, One Airport Square diagrid, Telecel's banded block.
- [Accra Airport city.jpg](https://commons.wikimedia.org/wiki/File:Accra_Airport_city.jpg): Marina Mall and its tower from the Airport Bypass.
- [Airport-City-Accra.jpg](https://commons.wikimedia.org/wiki/File:Airport-City-Accra.jpg): aerial at night, looking north-east.
- [UMB Head Office.png](https://commons.wikimedia.org/wiki/File:UMB_Head_Office.png): UMB's round tower and the Atlantic Tower crescent.

## Buildings

| # | id | building | what it is (from reference) | status |
|---|---|---|---|---|
| 1 | w400795311 | "Atlantic Towers" (OSM name) | Slab along Liberation Road, about 54 × 31 m. Two-storey podium with shop glazing and a thin white projecting podium roof; about 13 floors above (≈ 15 in all). West face: light silver-grey aluminium cladding grid with paired dark-blue windows, split into two or three planes by a vertical recess; the south-west corner is a full-height blue glass curtain-wall block that rises past the roof as a glass blade; a thin projecting roof slab on top. Views: Liberation Rd 5.60267,-0.17813 h40 and 5.60311,-0.17806 h150 (Aug 2024). | specced |
| 3 | w343681376 | Consolidated Bank Ghana HQ | Slab about 55 × 21 m. Blue reflective glass curtain wall, ~1.4 m module, 11 floors over a two-storey base wrapped in white aluminium bands; a white two-storey portico of three round arches on columns at the entrance (north side); white compound wall with piers and black railings. North Liberation Link 5.59951,-0.17740 h15 (Aug 2024); Commons "Airport City Accra.jpg". | specced |
| 4 | w374926578 | One Airport Square | The district's icon (Mario Cucinella). A light concrete plinth (car park) with grey metal louvre panels, about 5 m; then 9 office floors whose plates step out a little each floor; thick tapered slab edges carried on V and inverted-V concrete struts at the perimeter (a diagrid of "branches"), glass set back several metres behind; weathered fair-faced concrete. A white V-legged pavilion on the north forecourt. Views: 5.60127,-0.17709 h195 and 5.60033,-0.17758 h55 (Feb 2016); Commons. | specced (diagrid) |
| 2 | w523334752 | Empire Business Centre (Google label) | L / U plan around a courtyard. An 8 m blank podium of dark taupe stone panels to the Airport Bypass; above, white aluminium cladding with narrow paired slot windows, a projecting grey-framed box of horizontal windows, a dark ribbon-glass section and a dark glass top floor. Airport Bypass 5.60166,-0.17555 h262 (Aug 2024). | specced |
| 6 | w163072386 | National Investment Bank tower | Square glass tower about 30 × 29 m: blue reflective curtain wall, 11 floors, on a two-storey white podium with a continuous arcade of round arches wrapping the corner. North Liberation Link 5.59935,-0.17640 h20 (Aug 2024); Commons. | specced |
| 8 | w163072383 | Telecel Ghana HQ | About 30 × 28 m, rounded corners; horizontal white aluminium bands alternating with blue glass ribbon windows, bands projecting; full-height glass ground floor. User photosphere at the HQ; Commons "Airport City Accra.jpg". | specced |
| 11 | w400795306 | Atlantic Tower (crescent) | Long crescent about 127 m, 6–7 storeys, mauve-beige render with dark punched windows in bands. UMB's round tower (#26) stands inside the curve. Commons "UMB Head Office.png"; Liberation Rd 5.60409,-0.17794 h125 (trees). | specced |
| 26 | ob@4700.6,-696.3 | UMB Head Office | Round tower about 25 m across, ~10 floors, blue glass with maroon vertical fins that rise above the roof as pointed crown blades. Commons "UMB Head Office.png". | specced |
| 91 | ob@4734.9,-1144.8 | CBG HQ podium wing | The two-storey white podium between CBG and N Liberation Link, carrying the three-arch portico (mapped separately by Open Buildings). | specced |
| 7 | w343681373 | Stanbic Heights ("Icon House" in OSM) | 11 storeys. A curved bay in the middle of the north face with stacked balconies (glass rails) under a white slatted steel sail on an inclined mast that leans out over the street; a white vertical STANBIC HEIGHTS sign blade; beige render wings with a projecting ledge at every floor; a taupe east box with paired windows beside a blue glass slot; a glazed set-back top floor with planting. N Liberation Link 5.59965,-0.17814 h120 fov 45 and 5.59951,-0.17740 h225 (Aug 2024); satellite. | specced (rebuilt 8 Oct on your reminder) |
| 40 | w343681374 | Stanbic Heights annex | Along N Liberation Link: a dark brown stone retaining wall raises it and its forecourt (railing on top); four storeys of cream render with grey glazing; a sloped glass canopy over the top-floor terrace. Same views. | specced |
| 10 | w400795310 | Ibis Styles Accra Airport | 13 floors; tall staggered panel strips in white and four greys with small dark windows, lime-green accents at the entrance. Liberation Rd 5.60120,-0.17844 h68 fov 35 (Aug 2024). Feb 2016 shows it under construction. | specced |
| 24 | ob@4670.0,-955.9 | Ibis Styles annex | Same cladding, lower. | specced |
| 22, 15 | ob@4659.9,-886.7, ob@4672.7,-853.0 | Unfinished round frame and its block | Bare concrete frame, round floor plates, ~12 floors, no walls (Aug 2024; already a frame in Feb 2016). | specced (open frame) |
| 20 | w400795308 | Accra Marriott Hotel | 7 storeys; sandstone-coloured piers with vertical window bays, a glass entrance block, a dark bronze flared roof canopy with upturned edges. Airport Rd roundabout 5.60570,-0.17730 h158 (Aug 2024, through trees). | specced |
| 33 | w313071709 | Marina Mall | Two-storey podium (shops behind a raised car-park deck with grey grilles to the bypass); an 8-storey white-framed tower with green glass and a rounded corner, a mast; a black glass drum at the north end. Airport Bypass 5.60330,-0.17555 h255 (Aug 2024); Commons "Accra Airport city.jpg". | specced (car-park deck to do) |
| 23 | w400795307 | CalBank / Société Générale | Blue glass and grey, seen only at the edge of the Marina Mall photos. | specced, low confidence |
| 17, 9, 14, 16 | w163072387 and three Open Buildings wings | The Palms by Eagles (formerly Holiday Inn) | Cream render hotel blocks with punched windows (Airport Bypass 5.60060,-0.17560 h275, Aug 2024, through trees; Commons aerial at night). The yellow-and-blue building I first took for it is #34. | specced, medium confidence |
| 34 | w343681375 | Société Générale / Africa World Airlines ("UNA" in OSM) | Four to five storeys of gold aluminium frames and blue glass bands, the lower glass raked outwards, a red steel frame on the roof. Airport Bypass 5.60220,-0.17563 h250 (Aug 2024). | specced |
| 1 | w400795311 | Atlantic Towers, correction | The south end is a silver-grey curtain wall with vertical fins (west third keeps the grey cladding), with a glass blade above the roof. Liberation Rd 5.60243,-0.17804 h60. | specced |
| 18 | w1308447520 | El Padrino / The Lenox block | Satellite: a slab with a rounded north end and a pale roof. | specced, low confidence |
| 46 | ob@4791.5,-828.3 | Construction site north of Atlantic Tower | Satellite: a concrete frame going up. | specced (open frame) |
| 36, 38 | w1244069151, ob@4637.2,-538.3 | Airport View Hotel | Six storeys, white render with punched windows, grey cladding on the ends, blue sign band. Airport roundabout 5.60570,-0.17730 h222 (Aug 2024). | specced |
| 5 | w1238360471 | Residential tower behind Airport View Hotel | About 16 storeys, white, balconies, unfinished in Aug 2024. | specced, low confidence |
| 13 | w157012701 | Opeibea House | Stepped 1970s–80s block: beige concrete bands, dark brown strip windows, two set-back top floors, a cluster of telecom masts. Liberation Rd 5.59905,-0.17900 h255 fov 38 (Aug 2024). | specced |
| 21 | w1243174820 | The Grand Oyeema | White slab, punched windows in a grid, an open frame around the roof. Same view. | specced |
| 31 | w163072384 | Silver Star Tower | Two-storey showroom (the OSM footprint) with a tower on its north-west part: white/grey piers and blue glass in vertical bays, a wider two-storey cap with bands, a thin projecting roof slab. Liberation Rd 5.60002,-0.17878 h60 (Aug 2024). | specced |
| 32 | w232684179 | Ministry of Foreign Affairs | Satellite only so far. | specced, low confidence |

## Still to look at and author

#12, #19 Nester Square (no street coverage; interior photospheres only), #25, #27, #28, #29, #30, #35 Millennium
Heights, #37, #39 (Smollenskys), #40, #41, #42 (Absa), #43/#45/#49, #48 Ghana Revenue Authority,
and every building under 15 m in the box. Internal roads only have 2016 Street View; several of these need the satellite
and photos.
