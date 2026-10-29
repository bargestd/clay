# Accra Mall

Kobina, 21 Oct 2026: "let's build more of the city's iconic buildings, the Accra mall parliament house, job 600
building, and National cathedral". It was an authored spec (`src/hero/areas/airportNorth.ts` #59, 8 Oct 2026: one
mustard storey and three entrance towers); it is now a hand-built model: `blender/landmarks/accra_mall.py`, site
`accra-mall`, poses `mall-*`.

Kobina, 22 Oct 2026, with 15 pictures: "note that the accra mall is well built but not seated on the correct ground
shape and the entrances+gates and car parks are not that good." The buildings were kept (massing, roofs, towers,
materials); how they stand and everything round them was rebuilt: the ground design, the entrances, terraces, car
parks, fence and gates.

## References

Looked at only: Commons photos (Matti Blume, 8 Feb 2023, the whole mall from a high floor 500 m NNE, CC BY-SA 2.0;
Serieminou, 1 Dec 2019, tower 2 from its door, CC BY-SA 4.0; Nkansahrexford, 9 Apr 2015, a tower and entrance 1's
forecourt, CC BY-SA 4.0; jbdodane, 18 Sep 2013, the Shoprite gable, CC BY 2.0; Masssly, 4 Aug 2016, from the Tetteh
Quarshie footbridge, CC BY-SA 4.0); Street View, Aug 2024 (the W and N frontages, both towers, the NE block's NW gable,
the cinema box and the service yard from Spintex Road, Shoprite's S face; the gates on Tetteh Quarshie Road and Spintex
Road, the east yard's gate, the hedges and the mesh fence; tower 2 in Aug 2020); users' photospheres on the west car
park (Jul, Aug and Oct 2020) and in the open court (Apr 2018); the satellite (Esri; Google 2026, z20 and z21). Heights
from level Street View frames. The game's natural ground: the heightmap as the runtime samples it, every 5 m.

Kobina's pictures (22 Oct 2026; where each was taken, found by matching them to the satellite and Street View):

| | What | Where (site metres from the anchor, x east, y north) |
|---|---|---|
| 36 | tower 2's forecourt looking west along A1's north face (LC Waikiki, Jet in 2020): the bollard line, the low curved planter, the stair down to the aisle, the car park at grade beyond | about (-79, -17), looking W |
| 37, 43 | entrance 1's doors, potted palms, the stacked-stone piers (43 at night) | on tower 1's forecourt, about (-5, 89) |
| 38, 39, 41 | entrance 1 from the aisle: the red forecourt a kerb over the car park, the bollard arc, the yellow box junction, water barriers; the Decathlon gable (B) to the left at grade | about (-10, 92) to (-25, 105) |
| 40 | the north car park in front of the Decathlon gable: grey pavers, palms in planters, light poles | about (0, 125) |
| 42 | tower 1 from the north car park, a red island with a pole | about (-30, 120) |
| 44 | the louvred entrance from the car park, a palm in its gravel planter, light poles with CCTV and light boxes | about (-64, 54) |
| 45, 46 | the same photosphere (Aug 2020) west of tower 2: First National's four steps and planter, Woodin at grade, a red island, a drain grating, palms | about (-100, -15) |
| 47 | on the terrace south of tower 2 (photosphere Oct 2020): the curved stone planter and its three steps down to the aisle, the planter by the shop's wall | about (-89, -30), looking NE |
| 48 | the west car park looking east (2020): tower 2, the steps up to Jet's terrace and its two-tier planters, Shoprite's (A1's) blank west face and the casino door, red islands | about (-125, 0) |
| 49 | tower 2 and the terrace's curved stacked-stone wall with its coping and the lower planter (ixora, green hedge) | about (-100, -25) |
| 50 | the louvred entrance square on: the glass box, curved roof canopy, three piers, the stair with three handrails, white louvred screens, the hatching | about (-48, 46) |

The "Mall Entrance" Google Maps names (48 to 50) is the louvred entrance on the north-west frontage between the
towers, at (-39, 34).

## The ground

The game's natural ground falls about 9 m across the site (+5.2 at the north tip of the north car park, +3.5 at the
NE block's north corner, -5.3 in front of Shoprite's south face). The real mall stands level block by block on graded
car parks. The design (`blender/sites/accra-mall-ground.json`, which the roads stage lays into the terrain:
`pipeline/accra_pipeline/grounds.py`) has:

- the levels, over the datum (43.29 m, the ground at the anchor):

  | Floor | Level | Why |
  |---|---|---|
  | W: tower 2, Woodin, the shop south of the tower, Jet's terrace and the arm east to the cinema | -1.95 | tower 2's forecourt is at grade (46, 48, 49); the natural ground there is -2.2 |
  | M: First National's unit | -0.85 | four steps up from the car park (45), which climbs north |
  | N: the louvred entrance to tower 1, the court, round the cinema | +1.0 | five steps up at the louvred entrance (44, 50); tower 1's forecourt at grade (38); the natural ground at tower 1 is +1.4 |
  | A: Shoprite's south face, its line shops | -4.6 | at the south car park, a kerb up (Street View) |
  | B: the NE block | +1.4 | its gable's shops at grade with the north car park (Street View, 40) |
  | C: the cinema box | +1.5 | on the east yard |

- the car parks: the natural ground smoothed over 10 m and drawn to those levels along the blocks' feet (spot heights
  every 6 m along each block's foot and a second line under the building or slab beside it, so the terrain's 7.8 m cells
  that straddle a wall stay level across it), 14 m apart elsewhere, the boundary every 12 m at the natural ground. The
  car parks slope 2 to 6 %: the frontage climbs 2.9 m from tower 2 to tower 1. 544 spot heights; one level pad (30 x
  30 m, z 0) under the arcades round the anchor fixes the datum.
- the boundary: inside Tetteh Quarshie Road, Spintex Road (6 to 7 m in) and the east service road; feather 8 m.
- The terrain moves up to 1.9 m up (the west car park round the louvred entrance, the south car park) and 3.0 m down
  (the NE block's yard).

The flights of steps take their number of risers from the design at their feet: 3 at the terrace's curved stair (47
shows three), 10 at its west end, 4 at First National (45: four), 5 at the louvred entrance (44, 50: five), 2 and 3 on
the north-west walkway.

## What the model has

| Part | Plan (world metres) | Heights |
|---|---|---|
| A, Shoprite | between the S face (5080,1249)-(5153.6,1232.7) and a parallel N line 55.7 m away | barrel E-W, eaves 10 m, crown 13 m over its floor |
| A1, the W strip | (5059.8,1253.5) to A's W end, 12 to 14 m deep | flat, parapet level with A's eaves; dark boxes 8 m wide, 12 m high at both ends |
| B, the NE block | the rectangle on OSM's W (5192.9,1437.5), N (5231.8,1462.4) and E (5296,1362.3) corners, 119 x 46 m | barrel NW-SE, eaves 6.3 m, crown 9 m |
| C, the cinema box | E (5231,1313), S (5195,1277), W (5169,1303), N (5205,1340), +-4 m | flat at 16.5 m, a sunken plant well through the middle |
| E, the arcades | the rest of OSM's outline round the open court, on three floors (W, M, N) | parapet 6 m over each floor, a step in the roof where floors meet; clerestory ridges to 9.6 m on the two arms |
| T1, T2 | roof plates centred at (5182,1421) facing 305 deg and (5107,1319) facing 280 deg | base box 5.6 m, plate top 15 m |

The buildings as on 21 Oct (unchanged but for standing on their floors, A1's blank west face without the high windows
48 does not show, and Jet's shopfront in A1's north face).

The grounds (new):
- Tower 1's forecourt: red herringbone pavers a kerb over the car park, an arc of 13 black-and-yellow bollards, water
  barriers, the yellow box junction in the aisle in front.
- Tower 2's apron, one level from the forecourt along Woodin to Jet's terrace and round to A1's north-west corner: the
  bollard lines, the curved stacked-stone planter at the terrace's corner with its three-step stair and handrail, the
  stone retaining wall with a coping and the lower planter in front of it (hedges: ixora with red flowers, the green
  hedge), the raised planter by the shop south of the tower, the ten-step stair at the west end, the ramp down A1's west
  face behind a parapet to the casino door and its small canopy.
- First National's raised walkway, its four steps and handrail, its planter.
- The louvred entrance: a glass box under a curved roof canopy on hangers, three stacked-stone piers, a flat canopy with
  a white soffit over the two door bays, a glazed upper storey; its landing on a stone plinth and the five-step stair
  the box's width with three handrails; white louvred screens (16 blades on frames every 4 m over a stone plinth) on
  both sides; the yellow hatching in front (50).
- The north-west walkway to tower 1 with its steps; the walkways along the NE block's gable and NE side, Shoprite's
  south face.
- The car parks: grey pavers (one material, no texture) cut on the terrain's cells and stopped 1.95 m either side of
  every aisle OSM maps (the road layer draws those) and under every slab; 565 white bay lines (a thin strip each);
  13 red-paver islands with kerbs (3.2 m wide, rounded corners) at the double rows' ends; 25 palm planters (round, dark
  kerb, white gravel); 41 light poles (one archetype: a 5.2 m galvanised pole, a two-sided light box, two CCTV heads,
  instanced); drain gratings at the entrances; the overflow yard behind the NE block in asphalt.
- The boundary: a black welded-mesh fence 1.9 m high (posts every 4 m) behind the game's hedge along Tetteh Quarshie
  Road and Spintex Road; the north-west gate (an 18 m opening, mesh leaves swung back, banded posts, a kerbed middle
  island with a palm) and the south gate on Spintex Road; the east yard's steel double gates in a block wall; the north
  car park's blue attendants' cabin.
- Planting through the game's systems: 38 fan palms (`blender/sites/accra-mall-plants.json`), 9 hedges
  (`accra-mall-hedges.json`: the boundary, the terrace's two tiers, the corner and wall planters, First National's).
- Signs, logos and lettering are left out.

The OSM aisles inside the site (service, parking_aisle: 112260632, 141959463, 141959467, 413842867, 413842872,
456203311 to 456203322, 413842866, 526035519, 659303347, 1228554643 to 1228554648) are the road layer's: the paving
stops at their edges. The parking areas OSM maps (w20918723, w1337970096, w1337970097) are also paved by the roads
stage (worn asphalt at 0.05 m); the model's pavers lie 0.12 m over the terrain, over them.

## Guessed or uncertain

The floors' levels within about 0.3 m (from steps counted in the pictures and the natural ground, not measured); that
the arcades step between W, M and N where the frontage does (the inside of the mall not seen); the NE block's yard:
the heightmap has the hillside 3 to 4 m over the block's floor at the east service road, so the yard is level for 11 m
behind the block and then climbs to the road at 15 to 20 %; if the real yard is level, the service road's ground is
what is wrong. The islands, poles and palms are placed by rule along the rows (the satellite's rows, ends and spacing)
rather than one by one. The louvred entrance's stair may be narrower than the box (44 against 50). The cinema box's
NE face and corners, B's SE end, Shoprite's crown and A1's parapet as before.

## Numbers

23,967 triangles drawn (16.6k unique): the buildings 9,955; the forecourts, terraces, steps and planters 1,163; the
paving 2,568; lines, islands, hatching, gratings 1,980; fence and gates 630; instanced: poles 2,870, palm planters
2,100, bollards 1,536, fence posts 1,130. Draws: the merged opaque, glass and clear-glass meshes plus 7 instanced
archetypes. GLB 998 KB (was 547 KB). The terrain design is built by the roads stage; until it runs, the model stands
on the old natural ground.
