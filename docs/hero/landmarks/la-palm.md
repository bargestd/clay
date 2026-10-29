# La-Palm Royal Beach Hotel

The resort at La, between La Road and the sea, hand-built on 22 Oct 2026 (batch 2 of the landmarks, "other
buildings"). The model is `blender/landmarks/la_palm.py` (site `la-palm`, anchor at local (8564.0, -5271.3)); it writes
`public/data/v1/landmarks/la-palm.glb`, the planting `blender/sites/la-palm-plants.json` and the clipped beds
`blender/sites/la-palm-hedges.json`. The gate on La Road is its own landmark (`la-palm-gate`); this model draws and
plants nothing in the gate's box.

## References

Looked at only.

- Satellite: Google (2026, z19 to z21) and Esri (z18, z19), with OSM's outlines. Every plan in the model is read from
  them: the main building's wings and their vents, the comb of roofs over the restaurant, the lobby's pale roof, the
  conference hall, the pergola, the honeycomb, the restaurant hexagons, the chalets' two-tier roofs, the pool (its water
  traced by colour), the village, the beach gazebos, the marquee.
- Wikimedia Commons, "La-Palm Royal Beach Hotel 02.jpg", "04.jpg" and "05.jpg" (daSupremo, 26 Oct 2022, CC BY-SA 4.0):
  the gate, the conference hall's north face (a marble-clad ground storey, a glazed upper storey standing out over it, a
  grey band with the name, a tile roof on a blue fascia), a car park.
- Street View on La Road through the gate (Aug 2024): the hall's north face; its eaves come out at about 10 m and its
  ridge at about 13 m, scaled from the gate tower at a known distance.
- Visitors' photospheres on the grounds (Google Maps, Oct and Dec 2018): the south faces across the big lawn (the lobby
  and the hall's court face in three rows of windows, the spired tower, the glazed south-east pavilion with its
  balcony), the restaurant terraces on salmon podiums with black railings, the wings seen across the pool (one tall
  storey: the billboards on La Road show over them), a chalet across the lawn, the village (painted huts under thatch,
  the red mud tower), the thatched gazebos, the sea fence.
- Visitors' photos on Google Maps (Oct 2026): the pool from its south rim (the restaurant's row of hipped roofs, the
  corner turret with its spire, the arched white footbridge, the octagonal pool bar, red deck tiles with a white grid).
- Time Out Accra (text): the rooms are in round chalets, "a village complex".

## Sizes, and how they were read

- Plans: OSM's outlines where they exist (the main building, way 175996170; the sixteen chalets), the satellite for the
  rest, all in the site's metres. The main building is laid out on a 60-degree grid: wing A runs at +29.7 degrees, wing B
  at -29.2, the conference hall is three sides of a hexagon 62 m across (wings 18.6 m deep) round its service court; the
  chalets, kiosks and pavilions are hexagons.
- Heights from the photos: the hall's eaves 9.6 m and ridge 13.2 m; the lobby three storeys (eaves 9.6 m); the wings one
  tall storey (eaves 4.4 m) under steep roofs (ridges about 9.6 m; OSM says 10 m); the south-east pavilion two storeys
  (eaves 9.2 m); the chalets' eaves 4.9 m over the ground, their lanterns about 11 m.

## What the model has

- **The chalets:** sixteen hexagons about 28 m across on OSM's outlines, twelve in three columns west of the main
  building and four in the east palm grove. Each is one tall storey of rooms on a raised terrace with a low white
  parapet, three sliding doors in each face, and a terracotta roof in two tiers (17 and 24 degrees) with a ring of vents
  between them (the step the satellite's shadows show) and a small louvred lantern on top.
- **The main building:** the west wing along the pool, wing A and wing B, one tall storey under steep hipped roofs with
  small hipped vents in two rows; the two-storey corner block where the west wing meets wing A, with the hexagonal turret
  (a pent roof, a lantern and a green-grey spire); the restaurant on the pool under a comb of five pitched bays, glazed
  to the deck; the lobby, three storeys, its roof a band of tiles round a pale low middle; the north-west block and the
  entrance block on the car park, the service yard; two hexagonal kiosks at the porte-cochere; three hexagonal restaurant
  pavilions with raised lanterns on salmon podiums with railings; the conference hall with its ribbed tile roof and dark
  ribs, its marble ground storey and glazed upper storey on the outside and three rows of windows on its court; the
  court's low white buildings, a red-roofed block and four water tanks; the timber pergola over the terrace south of the
  court; the glazed south-east pavilion (OSM's elongated hexagon) and the spired tower beside it; the honeycomb of seven
  hexagonal pyramids to the north-east and its grey-roofed annex.
- **The pool:** two basins round a planted tongue (the water as the satellite shows it), a stone coping, the red-tiled
  deck with its white grid, the arched white footbridge, the octagonal pool bar with its curved white wall, rock
  cascades, ten white umbrellas.
- **By the sea:** the African village's nine round huts (red-brown walls with a yellow and a black band, tall thatched
  cones) and its red mud tower; eight thatched gazebos along the sea fence, two on the lawn, seven thatched umbrellas.
- **The events marquee** in the north-east of the grounds, 64 x 39 m of arched white bays on a green-carpeted platform
  with a chequered walk along its west side.
- **The gardens:** lawn over the grounds (greener on the big lawn and by the village, drier under the palms, sand in the
  village), kept off the buildings, the deck, the car parks, the drives and the forecourt; sandy paths round the big
  lawn, down the palm avenue to the village, from the pool to the sea, along the sea fence, between the chalets and to
  each chalet; the sea fence from the south-west corner to La Beach (a low white wall, white posts every 3 m, teal
  rails). To the game's vegetation: 646 plants (coconut palms in groves among the chalets, west and east, and east of the
  hall; the palm avenue; two rows along the big lawn's east side; round the pool, the lawns and the village; along the
  sea fence; palms on the islands at the porte-cochere; a few broad trees by La Road and a tree line along the west
  boundary; shrubs in the pool's and terraces' beds). To the game's hedges: 14 clipped beds of ixora and duranta along
  the big lawn's path and the palm avenue, and round the pool deck.

The chalets are drawn into the model's merged mesh once per placement, not instanced: each stands on the mean ground
under its own outline (the site falls about 6 m towards the sea), and in the merged mesh they ride the landmark's two
existing draws (opaque and glass) instead of adding one instanced draw per material (seven) and their shadow passes; 16
copies at about 218 triangles each cost 3,500 triangles either way.

## Guessed

The wings' and chalets' storeys and heights come from distant photos (no close view of a chalet's outside); the lobby's,
the north blocks' and the court's facades; the hall's roof pitch; the huts' sizes (from the satellite's thatch) and
their painted bands (the real ones are triangles); the marquee's height. Signs and lettering are left out.

## Ground (22 Oct 2026, after registering)

In the game the pool was buried: the game's terrain rises 2 m across it towards the sea and the pool stood on its mean.
Checked against the game's own terrain (`window.__accra.groundAt`):

- The pool, its coping and deck now follow the terrain (cut into triangles of at most 5 m), the water 0.08 m over it,
  the deck 0.32 m; the pool bar stands on its own ground.
- Each block of the main building, each chalet and hut is its own ground group; nine are raised (0.08 to 1.16 m) where
  the terrain under their walls is higher than the mean they stand on, so it never covers a floor.
- The game models the coast as a bluff about 8 m high whose top is 8 to 20 m inside the fence. The real grounds run
  level to a sea wall with the fence on it, so the model now draws that wall from the beach up, a terrace of lawn 24 m
  deep behind it at the level of the grounds, and puts the fence, the beach gazebos and the huts and umbrellas by it on
  that level. No palms are planted on the slope under the terrace.

These levels are read from today's terrain; if the coast is rebuilt, the script's SEA_T, G0 and LIFT need reading again.

## Numbers

- 15,847 triangles (the game's builder on the file), 0 instanced; 996 KB GLB. The pool is now 2,463 (draped), the
  terrace and sea wall 762.
- Frame time: not measured.
