# Kotoka International Airport, Terminal 3

Kobina, 22 Oct 2026, with fifteen pictures of the real terminal: "rebuild what we have with it to make it more like it's
supposed to look". The model is `blender/landmarks/kotoka_t3.py` (site `kotoka-t3`), rewritten in place; it still
writes `public/data/v1/landmarks/kotoka-t3.glb` and its registry entry is unchanged.

Later that day, with six more pictures of the departures curb (video stills, about 2024): "rebuild the kotoka viaduct
and the departure entrance. they don't look like the original at all", the shed "has two curved roofs (facing east and
west). the larger roof covers the viaduct half way and stands on a short concrete connection to the departure hall
entrance tiled floor. the smaller roof covers a small part of the entrance tiled floor. 2 other curved roofs ...
connects entrance and exits to large shed ... between the concrete connection ... and the entrance tiled floor is a
floor drain. from the viaduct road you climb a curb height higher to the concrete connection", and "rebuild the viaduct
(that looks like an over pass in blender to make it look good)". The road is now lifted by the roads stage
(`pipeline/accra_pipeline/viaducts.py`) and the model carries it (below).

## References

Looked at only.

- Kobina's pictures (22 Oct 2026), all of Terminal 3: the landside from the south-west and from the north-west by drone
  (about 2018-19), the front from the west (mid 2018), the airside links and towers from the south, the car-park
  walkways from the viaduct (2018), zone D of the car park with the viaduct's letters (2018), the arrivals curb at night,
  the departures curb and the sidewalk under the canopy (video stills, about 2024), the car park at sunset, the north
  mosaic box close up (Google Maps photo by Dave Hayibor, Mar 2023), a gate lounge, the apron at gate C5, the arrivals
  frontage from the car park.
- Wikimedia Commons: "Kotoka Int. Airport T3.jpg" (Enock4seth, Oct 2019, CC BY-SA 4.0) and "Jan 2019 Kotoka Airport
  Terminal 3.jpg" (Sm105, Jan 2019, CC BY-SA 4.0), the arrivals front from the car park.
- GACL's opening photos (18 Jun 2018): the arrivals level under the deck with its violet mosaic columns, the CIP
  terminal from the south car park, the departures hall's roof.
- Satellite: Esri (after 2019) for the plan, Google (2026 credit) for the four skylights, the plant strips, the links and
  the towers. Open Buildings 2.5D (2023) for relative heights.
- Facts: airport-technology.com and GACL: opened to traffic September 2018; 48,268 m2 on five levels; 6 contact stands
  with 6 fixed links and 7 jet bridges.
- Kobina's six pictures of the departures curb (22 Oct 2026, video stills, about 2024): walking along the tiled floor
  under the shed (1, 2, 4), a post from the floor (3), a post and both roofs from the strip (5), the south link from the
  forecourt (6). With the earlier drone shots of the viaduct (k6, k10, k11, k12), the curb from the road (k13), the
  floor (k14), the fascia from the car park (k20) and Google's satellite (z21) for where the links are.
- The old design renders in Kobina's earlier set (orange towers, letters on the roof) are not what was built and were
  not used.

## Sizes and how they were read

Plan from OSM, in the pier's frame: s along the pier's apron face (bearing 22.8 deg), d out to the apron (negative is
landside), origin at the pier's south-east corner.

| part | plan | height | from |
|---|---|---|---|
| pier | s 0-376, d -19.5-0 | white base 5 m, glazed to 14 m, rounded fascia to 16 m over the apron | k12, k25 |
| processor | s 125-257, front at d -109.8 (s 134-249) | | OSM |
| its curved roof | s 132.5-250, eave d -112 | eave 16.5 m over the forecourt, crown 26.5 m at the airside | k16, k17, k18 |
| four skylights | 6 x 56 m at s 142, 174.5, 207, 239.5 | on the roof's curve | Google, Esri |
| south plant strip and mosaic screen | s 125-132.5, d -20 to -82 | screen 12-22.5 m | k17 |
| north plant strip and mosaic band | s 250-257.4, d -23 to -80 | band 15-20 m | k18, k23 |
| NW mosaic box | s 250-257.4, d -80 to -95 | mosaic 8-19.5 m | k18, k23 |
| CIP hall (south) | OSM way/1068436501 | 12 m | k17, GACL |
| north hall | OSM way/940757709 | 15 m | k18, k23 |
| departures level | the tiled floor d -109.8 to -120.0, the drain to -120.35, the concrete strip to the road's edge (-122.35 to -122.9) | 7.5 m over the forecourt; the road 0.15 m lower | viaduct columns, cars, people, pictures 3 and 5 |
| departures shed | posts at d -120.9 every 9.25 m, s 136-247; the large roof to d -130.2 (the road's middle), the hood to d -116.8 | the bend's top 6.1 m over the floor, the large roof's edge 7.3 m, the hood's crown 7.7 m | pictures 1-5, k13, k14 |
| links | s 160 and 219, 5.2 m wide, from the facade to d -118.6 | posts 2.7 m, crown 4.4 m | pictures 1, 2, 4, 6; satellite |
| viaduct | the departures road's three ways, 501 m; 9.5 m between parapets, 14.6 m (four lanes) along the frontage | level at 6.35 m over the anchor's ground from 140 m along to 350 m; the loop climbs 7.4%, the north ramp falls 3.4% | k6, k10-k12, k13, k20; the arrivals road under the loop |
| arrivals canopy | s 124-250, d -147.6 to -154.6 | 4-4.6 m | k15, c00, c01 |
| walkways | OSM way/1210009229-30, four segments each | posts 3.4 m, crown 5 m | k13, k21 |
| fixed links | OSM way/1338018704-09 | floor 5 m, roof 9.6 m | k12 |
| link towers | the heads' south part, 7 x 7 m | 11.5 m, the sign to 15 m | k12, k25 |
| jet bridges | OSM footway bridges, 25-32 m | door sill ~4.3 m | k12, k24, k25 |

No drawings or published heights were found; every height is read from the photos (the viaduct's columns, cars, people,
check-in islands) and is good to 1 to 3 m.

## What the model has

- The processor under the long curved roof: a wing in section, lowest at the landside eave on a thick rounded white
  fascia, rising in a convex curve over its first 30 m and then nearly flat to the crown at the airside, where a white
  band with the lounges' windows and a blank band for the airside letters stands over the pier's roof. Rounded front
  corners. Light grey standing-seam metal with the four transverse skylights: dark glass on the curve, a light raised
  panel at the airside end of each.
- Its front on the curb: shopfronts at the departures level under a cream overhang, glazing over them to the roof's cream
  soffit, white corners; the arrivals glazing at grade under the departures sidewalk, whose columns are violet mosaic.
- Its ends: lower flat-roofed plant strips full of air-conditioning units, screened by the teal-blue perforated mosaic
  (the south face over the CIP hall; a band on the north face over the north hall), the mosaic box at the north-west
  corner with a white stair box at its foot, the white south-west corner, white walls up to the roof's edges. The mosaic
  is a generated pixel camouflage of 1.4 x 1.25 m panels in the photos' colours: ocean blue ground, navy patches, cyan
  and aqua blocks, a little pale aqua.
- The CIP hall: white, glazed at the foot on the south and west, the entrance canopy and a blank sign board on the south
  face to the south car park, a porch on the west; the north hall: a beige foot, horizontally ribbed light metal walls,
  a white parapet band, a low annex on its west side. Plant on both roofs.
- The departures curb: from the road's edge a curb (0.15 m) up to a concrete strip with the shed's posts and a row of
  black and yellow bollards, the floor drain's grating, the tiled floor to the facade.
- The departures shed: one row of grey steel posts on the strip, each a tapered blade rising straight from the floor (a
  short raking strut at its foot on the floor's side) and bending out over the road into the large roof's main beam; the
  large roof on those beams, translucent panels on purlins with X bracing, rising 10 degrees to its thin edge over the
  road's middle; the smaller roof a curved hood over the bend, springing from the beams and rolling down over the tiles.
- The two links (south at the entrance, north at the exit): cream translucent sheet over dark portal frames with rounded
  shoulders, from the doors out under the hood; blue cladding either side of those doors.
- The viaduct (what carries the game's road): pale concrete parapets (1.1 m over a kerb strip) on edge beams, a shallow
  box under the road on single rectangular piers every ~12 m, walls down to the ground where it is under 2.6 m up (the
  ramps' feet), an abutment where the walls end; along the frontage a flat slab on the violet arrivals columns
  (d -126) and a row of plain white ones under the outer lanes (d -133, clear of the arrivals road; k11), a 1.6 m footway behind the outer parapet and a deep fascia
  under it, its letters left out.
- The arrivals canopy: a dark segmental barrel on inverted-J posts along the car-park side of the arrivals road.
- The two covered walkways: dark ribbed barrel roofs in four stepped segments on arched anthracite frames.
- The pier: a white base, a two-tier curtain wall of grey-green glass on a 1.5 m grid, the rounded white fascia, a light
  roof with a shallow ridge and plant at its north end, no skylight; a strip of blue mosaic beside each link; service
  doors in the base.
- The six fixed links: glazed corridors on slender white piers, each ending in a square blue-mosaic tower (royal blue
  with light-blue squares) with its yellow gate sign (blank) on a post, a rotunda, and an apron-drive jet bridge with
  blue side panels, a cab and a wheeled leg; two bridges at gate 6.

Left out: all lettering (the viaduct's "KOTOKA INTERNATIONAL AIRPORT", the airside band's, the gate letters, the CIP
sign, the banks' logos on the bridges), the shopfronts' advertising, the bus lounge near gate C5.

## What the game does around it

- **The departures road is the game's, laid by the roads stage** (OSM ways 626883873, 626883875, 626883872;
  `pipeline/accra_pipeline/viaducts.py`). Before 22 Oct 2026 the elevation solver drew it 3.6 m wide and 0 to 3.4 m up,
  so the curb stood 3 to 6.5 m over it. Now it keeps OSM's line and ids but takes its height (level 0.15 m under the
  departures floor), widths and asphalt from the site, goes to the packs as bare decks where it is up, and reaches the
  vehicles through `roads.laid_heights` (traffic.bin: 64.66 m along the frontage, four lanes one way). The stage writes
  `blender/sites/kotoka-t3-viaduct.json`, which the model is built along; after any change there, rebuild the model.
  The arrivals road (way/765383572) passes under the loop 116 m along it, 4.9 m under the road (3.7 m under the deck):
  why the loop climbs 7.4%, and why no pier stands there. Cable spans across the viaduct are dropped (they ran through
  its parapets).
- The game's terrain is not level under the terminal: the forecourt is about 1 m below the anchor's ground and the apron
  about 1.8 m above it. The landside is set on the forecourt, the pier on the apron, and the links, the canopies and
  the walkways follow the terrain under them.
- Footprints the model draws or that are not real: the Open Buildings blocks ob@5161.2,-848.7 (under the curb),
  ob@5146.7,-940.3 (the CIP hall's west porch), ob@5216.7,-795.9 (the stair box) and ob@5134.4,-919.7 (under the
  viaduct's deck) go; the generated compound walls that hugged the old outline (the red-brown band along the pier's foot
  and round the processor) go too, and the one plot wall under the deck at the frontage's south end.

## Numbers

- 14,238 triangles (the model it replaces had 16,633), of which 102 are glass and 2 the canopy's clear panels; GLB
  784 KB (was 898 KB). Three draws when in view (opaque, glass, and the canopy's clear panels; the old model had two).
- With the viaduct, the shed and the links (22 Oct 2026, second pass): 22,570 triangles (102 glass, 86 clear panels); GLB
  1,226 KB. Still three draws. The viaduct's sections are thinned where the route is straight and level (within 3 cm),
  the shed's light ribs are every 4.6 m and the bollards every 2 m.
- Frame cost: see the worklog line and the report (fixed poses, interleaved, landmark layer on and off).
