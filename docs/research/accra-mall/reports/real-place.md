# Accra Mall inside: what the real place is like

Research of 27 Dec 2026. Nobody visited; everything comes from the mall's own site, OpenStreetMap, press and pictures
opened and looked at. The units are in [units.json](units.json) (84 rows). Shop names are the real ones, kept only to
map parodies from. **Seen** = I looked at the picture; **guess** = my estimate; **unverified** = not read at the source.

## 1. The five things that decide the build

1. **A plan exists.** The mall's store directory links a [map of every unit](https://cdn.prod.website-files.com/651590ace3ae5c8295a6ce8f/65238402e331313328703587_AccraMall_Map23.png)
   (2000 x 2612 px, file dated 9 Oct 2023), numbered, with the shapes drawn to scale. The [directory](https://accramall.com/accra-mall-stores)
   gives a store number for 67 names; the site was last published 19 Oct 2026. Neither gives areas.
2. **It fits our outline.** Fitted to OSM's outline and points with one scale and one turn (no stretching), it lands with an rms
   error of 5.4 m, 9.8 m at the worst point (tower 2). Areas and widths below come from that fit: guess, about +-10 %.
3. **It is a U round an open court**, not a grid: three corridors 8 m wide, a 20 m hall, food on the court side.
4. **Tenants changed in the last two years**: Game became Melcom (Dec 2024), Shoprite became Carrefour (Nov 2026), the
   cinema was stripped for renovation (Oct 2026).
5. **The floors inside are not solved.** Our model steps the arcades from -1.95 to +1.0 m, but no picture I saw shows a
   step or a ramp in a corridor (section 3).

From map pixels (px, py) to site metres: `x = 0.08917*px - 0.05950*py - 46.6`, `y = -0.05950*px - 0.08917*py + 197.1`.
Two groups are drawn beside the building and need moving after that: the cinema floor by (+29.9, -156.2) and the
lower row by (+57.0, -80.5). The first is my guess (its axes match the cinema box); the second was set to OSM's bank points.

## 2. The plan

### Corridors (measured off the fitted map, guess +-10 %)

| Part | From, to (site metres) | Length | Width | What is on it |
|---|---|---|---|---|
| North arm | gate 1 (-0, 87) to (43, 23) | 78 m | 8.1 m | NE side 2 to 12, SW side 25 back to 17; Decathlon closes the end |
| Melcom stub | off the north arm between 9 and 10 | 15 m | 8.0 m | ends at Melcom's front |
| East corridor | (48, 18) to (-9, -42) | 83 m | 8.1 m | E side 14 to 41, W side 17, 38, hall, 60, 59; Mr Price closes the end |
| Hall | the middle of the east corridor, about (14, -10) | 21 m or more | 20.6 m | Vida, stair and lift, kiosks, seats |
| South arm | (-8, -38) to gate 2 (-75, -25) | 68 m | 7.8 m | N side 52 to 59, S side 43B to 50 |
| Supermarket stub | off the south arm between 48 and 44 | 19 m | 8.0 m | ends at the supermarket's front |
| Louvred entrance | (-38, 31) to the court | 12 m or more | 12.8 m | KFC and Pizza Hut one side, Chocolate Sarayi and Le Must the other |
| Service passages | behind 2 to 7 and 10 to 13; behind 47 to 50; between the two rows of each arm | - | 2.2 to 2.6 m | drawn as white gaps; use as service is a guess |
| Side passages | between 21 and 22; between 53/54 and 55 | 12 m | 2.3 m | through to the service passages; toilets signed to the side in 2013 |

- The arms meet the east corridor at blunt angles, so each view ends on one large shopfront: Decathlon, Celio,
  Mr Price, Melcom, the supermarket (seen: [Dec 2026](https://www.youtube.com/watch?v=-JnIV1o9fcQ), [Aug 2026](https://www.youtube.com/watch?v=-xKErHdcNRU)). That is the mall's strongest composition; keep it.
- **Entrances**: gate 1 (tower 1), gate 2 (tower 2) and the unnamed louvred one, all marked for wheelchairs in
  [OSM](https://www.openstreetmap.org/relation/8418096). LC Waikiki has its own doors on the terrace (seen Dec 2026).
  Gates are a double set of doors with a glazed lobby and a ribbed mat (seen [Aug 2026](https://www.youtube.com/watch?v=VzMTY4sM2yU)).
- **The court**: OSM draws it as a hole of about 646 m2, corners (-34, 7), (-12, 37), (4, 13), (-7, 3), and as the
  [food court](https://www.openstreetmap.org/way/136036026), open 07:00 to 21:00 or later. A fountain point stands at (-13, 16); no video still showed water.
  Seen ([Aug](https://www.youtube.com/watch?v=VzMTY4sM2yU) and [Oct 2026](https://www.youtube.com/watch?v=AvC3YSysdwI)): grey paving, clipped round-headed trees, benches, open to
  the sky; covered eating terraces along the edges, one a little above the paving behind a stone-faced planter and a steel
  rail; and a tall glazed front with white louvres, the mall's logo and Burger King and Vida signs.
- The hall and the court connect by glazed doors near Vida (seen in the Google photo). A passage of cash machines sits at (6, 17) (OSM; the map prints ATM there).
- **Toilets**: OSM (-43, -9), men and women, wheelchair limited: behind the court's south restaurants. Position unverified.
- **Way up**: one straight stair in the hall beside Vida and a lift with steel doors next to it. No escalator seen or found.
- **Parking**: all outside, 662 bays ([mall](https://accramall.com/accra-mall-about)); no covered link.

### Upper floor
- The stair has a first flight, a landing and a second flight; steel handrails, some glass panels; the risers carry a red
  Burger King wrap (seen [filmed Dec 2024](https://www.youtube.com/watch?v=fCq3JoaEWUg)). About 4.5 m floor to floor: guess.
- At the top is a foyer with Burger King (glazed front, windows over the hall and the court) on one side and the cinema's
  entrance on the other. Floor: cream tile with black tiles set apart in a loose checker. Lower, warmer light than below.
- On the map this floor is units 140 (three shapes, 213 m2), FF1 (406 m2) and FF2 (356 m2). Its axes are those of our block C.
- How the foyer crosses from the stair (west of the hall) to block C (east of it) is **unknown**.

### Lower row
- L-01 to L-05 face the south car park under the supermarket's south side: 12, 9.5, 6, 6, 12 and 10 m wide by about 20 to 25 m
  deep on the map. Banks and phone companies (OSM). They have no link to the mall inside that I could find.

## 3. Where this disagrees with our model

| Issue | What the sources say | What to do |
|---|---|---|
| Corridor levels: S arm at -1.95, N arm at +1.0 | no step or ramp seen in any corridor still; OSM marks the building wheelchair accessible | a slope of 2.95 m over the 83 m east corridor would be 1 in 28, easy to miss in pictures. Use that as the working guess; ask Kobina or photograph it |
| Lower row under the supermarket | the row is up to 25 m deep and the supermarket covers the same ground on the map | our floors are only 2.65 m apart (-4.6 and -1.95), too little for a shop below. Either the row is shallower, or the supermarket's south strip is stock on a raised floor |
| Block B is 119 m long | the map draws unit 1 as 70 x 45 m, at the NW end | the last 45 m to the SE is not drawn: stock, plant or part of Decathlon. Unknown |
| Cinema size | FF1 and FF2 are 762 m2; the seats need more | five halls with 1,252 seats want about 1,100 m2 or more (guess at 0.9 m2 a seat). Use block C's full 51 x 37 m |
| Total area | all drawn shapes add to about 17,000 m2 | the published 21,311 m2 is larger; the undrawn parts above would cover most of it |

## 4. The units

All in units.json with number, trade, side, neighbours, position and confidence. The map's shape is the area where one
tenant fills it; where two or three share a shape the area is null and the shared total is in `confidence`.

### Anchors
| Unit | Now | Area | Facts |
|---|---|---|---|
| 1A | Melcom | 2,660 m2 | opened Dec 2024 in the east wing Game left, about 15,000 products ([Graphic](https://www.graphic.com.gh/news/general-news/ghana-news-melcom-opens-new-branch-at-accra-mall.html)) |
| 1B | Decathlon | unknown | a wide blue front of folding glass at the end of the north arm, Celio on its right (seen) |
| 46 | Carrefour, before it Shoprite | 3,508 m2 on the map | Shoprite's seven stores were bought in Nov 2025 to become Carrefour ([Graphic](https://www.graphic.com.gh/business/business-news/leading-food-retailer-carrefour-group-taking-over-shoprite-franchise-in-ghana.html)); open here since 12 Nov 2026 by a [visitor's film](https://www.youtube.com/watch?v=-JnIV1o9fcQ) only. The directory still says Shoprite |
| 71 | LC Waikiki, before it Jet | 914 m2 on the map | block A1, own doors |
| 42 | Mr Price | 908 m2 on the map | the end of the east corridor |
| 39 | Ashfoam | 518 m2 on the map | an L round Deichmann, on the hall |

### The cinema
- Silverbird, five screens. Seats 177, 254, 263, 275 and 283 ([Cinema Treasures](https://cinematreasures.org/theaters/35234), no date), 1,252 in all.
- Seen in a [film of 21 Oct 2026](https://www.youtube.com/watch?v=3nDMKz5_5iw): the lobby stripped to its ceiling frame, cassette air conditioners hanging, a long
  low room with a counter on the left; one hall with its seats in, another with the seats off its concrete steps.
- A hall: purple walls with pleated lime-green panels at each wall light, black ceiling, navy high-backed seats, stepped
  rows with a patterned carpet and lit nosings on the side stair, the screen nearly the full width.
- The entrance in Dec 2024: a black and white scalloped arch lit from behind, film posters floor to ceiling. In Oct 2026 a
  red hoarding with popcorn announced its return. **Whether it has reopened is unverified.**

### Who is where, in walking order (directory of Oct 2026; fronts seen are in bold)
- **North arm, NE**: 2 photo shop, 3 unknown, 4 Starlite, **5 Tecno**, **6/7 Ennzo**, **8 Levi's**, stub (9 unknown, 10 Magicland, **Melcom**), 11 Aurum, 12 a book and gift shop (guess), **Decathlon**.
- **North arm, SW**: 25 to 28 pharmacy and clinic, 23/24 Telefonika, **22 Compu-Ghana**, **21 Manos**, **20 Sony**, 19 unknown, **18 Maestro**, **17 iStore**.
- **East corridor, E**: **14 Celio**, **15 Oppo**, **16 Whiteleys**, **39 Ashfoam**, **39A Yasore forex**, **39B Deichmann**, **40A Fast Forward**, **40B Skechers**, **41 Paris II**, **42 Mr Price**.
- **East corridor, W**: 17 iStore, **37/38 Charles Tyrwhitt**, hall with **69-70 Vida**, stair, **60B Galaxy Studio**, **60A ZigZag**, 59 Swatch.
- **South arm, N**: 58 Wardrobe Essentials, 57 AHA, 55 Maydan, **53-54 Scentopia**, **52 Woodin**.
- **South arm, S**: 43B Hair Depot, 43A MAC, **44 Pandora**, stub (45 unknown, **47 Blooming Touch**, **supermarket**), **48 Yves Rocher**, **49 Vlisco**, **50 Clarks**.
- **Court and louvred entrance**: **29A KFC**, **29B Pizza Hut**, 30-32 Royal Rose and Little Paris, **33 Pizza Inn**, **35 Chicken Inn**, 61-64 Barcelos, 65 Basilissa, 68B Le Must, **68A Chocolate Sarayi**.
- **Outside**: 51 Say Cheers, 66-67 First National, 71 LC Waikiki, the lower row.
- Seen but with no number found: KIKO Milano on the hall (Dec 2026), a Yole ice cream banner at the louvred entrance (Aug 2026), an illy cafe there.

### Kiosks in the corridors (seen 2025 and 2026)
A green lit make-up bar by Maestro; blue-lit phone cases by Ashfoam; a Samsung island; a perfume bar by Vida; racks of
toys and books in the south arm; JBL speakers by Compu-Ghana; a pink vending booth in gate 1's lobby. They stand in the
middle, on dark mats, chest high with a lit edge, and leave about 2.5 to 3 m each side (guess). After hours they wear black covers.
Cash machines: four banks and one unnamed at (4 to 7, 16 to 18) (OSM), and one in the stair's side wall (seen).

## 5. The look

| Thing | What is seen | Size |
|---|---|---|
| Floor | large buff and cream polished tile, strong soft reflections; dark grey rectangles scattered in pairs, and dark bands right across the corridor where the arms meet; in some spans a paler strip | tile about 0.6 m, dark inserts about 0.6 x 1.2 m: guess |
| Ceiling (since the works of 2019-20) | white plasterboard, two long cool-white light slots running with the corridor, round downlights between, black linear air grilles; a dropped bulkhead over the shopfronts | corridor about 4 m, bulkhead about 3.4 m: guess from people |
| Daylight | a square raised lantern with small high windows over the north arm near Compu-Ghana, another in the south arm; daylight otherwise only from the doors and the court | top about 7 m, limited by our 9.6 m ridges: guess |
| Piers between shops | beige stone-look tile with one dark band at waist to chest height | 0.6 to 0.9 m wide, band at about 1.1 to 1.4 m: guess |
| Entrance and court piers | stacked slate in rust, plum and grey, as outside | floor to ceiling |
| Hall columns | square, wrapped as adverts: Samsung white or black, Vida red | about 0.7 m: guess |
| Stair | red wrapped risers, steel rail, dark grey and white walls, beige stone lift tower with the brand's round sign | see section 2 |
| Shopfronts | mostly full-height clear glass in slim silver frames; dark ones for fashion (Celio's black grid, Maestro black and gold, Paris II black); roller shutters or black grilles at night | glass to about 3 m |
| Signs | lit letters or a lit box on the band above the glass; small square blades sticking out for some; anchors in full-width colour bands (Decathlon blue, Melcom blue, Ashfoam yellow with red) | 0.5 to 1.2 m high: guess |
| Direction signs | stacks of three or four boards on rods: green, blue for the clinic, red for the hoses; round discs hung in rows in Dec 2024 | bottom at about 2.7 m: guess |
| Seats and plants | black metal benches back to back, dark brown square boxes with palms and matching bins down the middle, green carpet bits by some shops | boxes about 0.7 m: guess |
| Vida's terrace | red and black metal chairs, timber tables, long benches inside the hall | seen, about 2021 |
| Food terrace | pale floor tile with a dark band, timber tables, wire chairs, square steel posts, white boarded soffit, glass roof strip | seen |
| Christmas | falling strings of white lights along the light slots, a tall green tree in the north arm and one in Paris II, baubles | seen Dec 2024 to 2026 |

- **Inside Melcom** (seen, [film posted Aug 2026](https://www.youtube.com/watch?v=-xKErHdcNRU), Christmas footage; staff shirts name the store): dark open roof with ducts, white strip lights in a
  criss-cross net, orange columns, pale tile with green carpet shapes, timber slat frames over the food counters, blue block
  letters for each section, twelve or more tills under a red and blue wave wall, blue trolleys.
- **Inside Shoprite** (seen, [Feb 2026](https://www.youtube.com/watch?v=kA98V7ctoCk) and [Oct 2026](https://www.youtube.com/watch?v=4HcYrPbrarA)): cream 0.3 m tile, white shelving, straight rows of lights, red price cards, a red letter sign, a
  parcel counter at the left of the door. **Carrefour's inside was not seen.**
- **Inside Mr Price** (seen 2025): open black roof, white tube lights, grey tile, white rails.
- **Clean and well kept**: a cleaner with a wide dust mop, yellow wet-floor boards, scuffed but shining tile (seen). Some
  dark empty fronts, one next to Sony (seen Aug 2026).
- **Crowds**: thin to moderate in most stills, packed for a choir in the south arm in Dec 2024. People push red (supermarket) or
  blue (Melcom) trolleys through the corridors. Before 2020 cars were shown for sale inside ([2013](https://commons.wikimedia.org/wiki/File:Accra_Mall_(Interior).jpg)).

## 6. Hours, visitors, security

- Mall: Monday to Saturday 9:00 to 21:00, Sunday and holidays 10:00 to 19:00 ([site](https://accramall.com/), read Dec 2026). Restaurants and the cinema run later: unverified for the cinema.
- Published size: 21,311 m2, 662 bays, over 75 shops, 5 cinema halls, 9 restaurants ([mall](https://accramall.com/accra-mall-about)).
- Visitors: 7.2 million a year, 76 shops, 1,452 m2 empty ([Hyprop, 2018 report](https://hyprop.co.za/reports/ar-2018/property-portfolio-sub-saharan-africa.php)); over 135,000 a week in 2013 ([Graphic](https://www.graphic.com.gh/news/general-news/the-accra-mall-where-accra-meets.html)). Nothing newer found.
  That is about 20,000 a day.
- Guards: yellow shirts and dark trousers just inside gate 1 (Oct and Dec 2026), white shirts with a dark waistcoat at the court
  (Aug 2026). No scanner or bag search in the pictures; whether bags are checked is unverified.

## 7. What changed, by year

| Year | Change | Source |
|---|---|---|
| 2008 | opens 4 July; fully air-conditioned, enclosed | [mall](https://accramall.com/accra-mall-about) |
| 2018 | part of the ceiling falls in the electronics area, 11 Oct, three hurt | [Citi](https://citinewsroom.com/2018/10/11/three-injured-in-accra-mall-ceiling-collapse-nadmo/) |
| 2019-20 | the whole ceiling and its lighting replaced, to end March 2020 | [Joy](https://www.myjoyonline.com/work-begins-on-replacement-of-accra-mall-ceiling/) |
| 2022 | Game to leave by December | search text of [Citi Business News](https://citibusinessnews.com/?p=765545), page not opened: unverified |
| 2024 | Melcom opens in Game's space, December | Graphic, above |
| 2025-26 | Shoprite sold, then Carrefour | above |
| 2026 | cinema under renovation in October | above |

So any picture of a corridor from before 2020 shows the **old** ceiling (wide coffers, deep skylight, warm coves); use it for the floor and piers only.

## 8. Pictures opened

| Picture | Date | Licence | Use |
|---|---|---|---|
| [Commons, Interior](https://commons.wikimedia.org/wiki/File:Accra_Mall_(Interior).jpg) and [Panorama](https://commons.wikimedia.org/wiki/File:Accra_Mall_(Interior)_Panorama.jpg) | 18 Sep 2013 | CC BY 2.0 | floor, piers, hanging sign, old ceiling |
| [Commons, Supermarket 1](https://commons.wikimedia.org/wiki/File:Accra_Mall_Supermarket_1.jpg) | 18 Sep 2013 | CC BY 2.0 | it is Game, not the supermarket: zigzag tube lights, pink trolleys |
| [Commons, bust of the founder](https://commons.wikimedia.org/wiki/File:Statue_of_Joseph_Owusu-Akyaw.jpg) | 1 Dec 2019 | CC BY-SA 4.0 | slate plinth, granite cap; stands in the open against a glazed wall |
| [Google Maps, the mall's photos](https://www.google.com/maps/place/Accra+Mall/) (hall and Vida; food terrace; Melcom's cafe) | shown as Dec 2026; the hall one advertises a 2021 phone, so about 2021-22 | all rights reserved | looked at only |
| Stills of seven films: [Dec 2026](https://www.youtube.com/watch?v=-JnIV1o9fcQ), [Oct 2026](https://www.youtube.com/watch?v=4HcYrPbrarA), [Oct 2026](https://www.youtube.com/watch?v=AvC3YSysdwI), [Aug 2026](https://www.youtube.com/watch?v=VzMTY4sM2yU), [Aug 2026](https://www.youtube.com/watch?v=-xKErHdcNRU), [Feb 2026](https://www.youtube.com/watch?v=kA98V7ctoCk), [Mar 2025](https://www.youtube.com/watch?v=fCq3JoaEWUg), and the cinema's | upload dates; the last was filmed in Dec 2024 | none stated, all rights reserved | looked at only, as preview stills of 320 x 180, a frame every 2 to 10 seconds, not the whole films |

Small stills make sizes rough. The Google photospheres would not open in this session ("server error").

## 8b. What the shop fronts and insides show (looked at 28 Dec 2026, words only)

Seen in the photos listed above and in the shops' own public pictures; sizes are read by eye.

**Fronts**
- Full-height clear glass in slim silver anodised frames, a transom at about door height and a fanlight over it.
- Two tall narrow glass leaves, bow-shaped "( )" pulls, a deep bottom rail, a cylinder lock.
- No two signs alike: shaped lightboxes on the fanlight, a black band with halo-lit letters, red cassette panels with white channel letters and timber slats beside them, grey panels with lit blue letters.
- On the glass: frosted strips, posters, opening hours. Beside it: roll-up banners.
- Some fronts are frameless with long tubular pulls; the largest stand open under a rolled shutter; food also sells over hatch counters.
- Between the shops: cream stone-tiled piers with one dark band at waist to chest height and a dark foot. Round blade signs, hanging stacks of direction boards.

**Insides**
- Clothes: slim metal uprights with shelves over rails, mannequins, folded tables, lit picture panels. Shoes: back-lit shelves and a poster.
- Phones: long timber or white tables, black fascia names over the wall bays, hook walls of cases.
- Wax print: folded on brass-framed shelves, stacks on low tables. Perfume: lit arches or black shelving with light panels. Jewellery: black busts, glass counters, stools, pendants.
- Pharmacy gondolas; salons with arched lit mirrors; wigs on heads; toys packed high; wine in timber cells.
- Restaurants: bench seats, timber wall panels, pendants, menu screens, tiled counters. Cinema: silver bulkhead with lit letters, black counter on the left, chequered dark and cream floor.

## 9. What is still unknown, and what a visit or photos should answer

Shoot with the camera level at 1.6 m, a person or a door in every picture, and note the unit number.

1. **Levels**: walk gate 2 to gate 1 by the east corridor with a phone level or barometer. Is there a slope, a ramp or a step, and where?
2. The east corridor from Mr Price looking north, and from Celio looking south (shows the slope and both light slots).
3. The stair in the hall from below, from the landing and from the top: count the risers, both flights.
4. The upper foyer all round: how it joins the stair, Burger King, the lift and the cinema; where its windows look.
5. The cinema: is it open; the new lobby, the counter, the doors to the five halls and one hall from the back row.
6. The supermarket's new front from the south arm, its tills, and its back wall: does the floor step up to the south?
7. A lower-row unit (a bank) from inside, back to its rear wall: depth and ceiling.
8. Decathlon's front, and how deep it goes; the wall between it and Melcom.
9. One corridor square on, wall to wall, with a tape or counted floor tiles: width, tile size, ceiling and bulkhead heights.
10. Straight up at each raised lantern (how many?), and the floor pattern: ten metres of each arm and the hall from the stair.
11. The court from each of its four corners, the terraces' height above it, and whether the fountain is still there.
12. The toilets' door, and the passages between 21 and 22 and between 53/54 and 55: what are they for.
13. Fronts of units 3, 9, 12, 19, 45 and 75, which have no name in the directory, and where KIKO is.
14. Each gate's lobby from inside: doors, mat, guard, any scanner; and at closing time, which shutters and lights.
