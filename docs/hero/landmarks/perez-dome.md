# The Perez Dome, Perez Chapel International

The gold dome at Dzorwulu / Abelenkpe, off Achimota Road (OSM way 403277958): Geometrica's Freedome, a lamella dome of
galvanised steel clad in gold-anodised aluminium, 59 m across on an octagonal plan, built in two months and opened in
2011, on a white base of three storeys. `blender/landmarks/perez_dome.py` (site `perez-dome`), the model in
`public/data/v1/landmarks/perez-dome.glb`.

## References

Looked at only, none traced or shipped:

- The satellite: Google (2026, Airbus / Maxar) at 7.4 cm a pixel, and Esri World Imagery.
- Street View on Alajo Link Road at the railway, Aug 2024: the south-south-east face and the dome over it, from the
  panorama at 5.6057554, -0.2081841 (38.5 m east and 104.3 m south of the anchor). Also Achimota Road at the gate (Aug
  2024), the dome over the next building.
- Visitors' photos on Google Maps: a drone over the roundabout from the north-east (Dec 2022), a drone at night from
  the south-west with the skylights lit (Dec 2017), and the curved glass front from the north-west car park (Feb 2020).
- Geometrica's page on the dome: renders of the dome and its frame, the construction photo, two interior photos
  (copyright).

## How the sizes were read

- **The satellite leans.** In both Google and Esri every metre of height shows 0.46 m further north-north-west: the
  south-south-east face shows as a 5 m strip of three rows of windows for its 11 m, and the crown ring sits 4 m north
  of the octagon's middle. Taking the lean out puts the ring in the middle. A camera fitted to the night drone photo
  (Python least squares on five points) agrees: there the ring and the octagon line up with the lean taken out.
- **The octagon** is not regular. Read from the satellite's corners with the lean taken out: 59.5 m across the
  building's long axis (Geometrica's 59 m) and 58.1 m across. The chamfers are 13.8 m a leg at the south-west, about
  10 m at the north-west and south-east, and shortest at the north-east, where the base steps in. The drone photo shows
  OSM's notch there is real: a short white wall across the corner and the blue stair core set back.
- **Heights** come from the Street View at the railway. The Maps viewer's fov is vertical over the window's height. I
  checked that on a kiosk at three zooms and on the end of a shed; with that, the dome's ring falls on the bearing the
  satellite gives it. The readings: the parapet 11.0 m, the balcony doors' heads 6.5 and 9.6 m, and the crown ring's
  top 19.6 m. These take the eye 2.1 m above the building's ground, the only height at which the parapet and the ring
  both agree. The drone photos and the satellite's lean (5 m of lean for the 11 m facade) agree too.
- **The dome** rises 7.6 m, from its gutter at 11.4 m to the crown ring. Along each ray from the ring to the octagon
  its profile is 1 - (r / L)^1.6, fitted to the silhouettes from the railway and the drone. The crown ring is 8 m
  across and 0.6 m tall, under a lipped cap.
- **The skylights**: eight pale strips at 45 deg, on bearings 40, 85, 130, 175, 220, 265, 310 and 355 deg, read off the
  satellite's bright lines and checked on the night photo. Sixteen ribs divide the dome into gores (the drone photo).

## What the model has

- **The dome** is a lamella mesh of 64 meridians by 14 rings. Each ring is staggered half a step on the one inside it,
  so the flat facets make the lamella's diamonds, and each of the sixteen gores dips a little between its ribs, so the
  ribs read as ridges. The cladding is gold-anodised metal (`op_metal_d6b06a`, metalness 0.75, roughness 0.36), not
  paint. The eight pale skylight strips run over their ribs. On top is the crown ring, and round the octagon a gold
  gutter on a white curb.
- **The base** stands on OSM's outline. It is white render with three storeys of windows in brown frames (brown
  louvres on the east-north-east face), the stairs' tall slots and blue cores, and a blue entrance in the south-west
  notch. On the south-south-east face are the stack of recessed balconies under a sign disc, the stair head behind its
  parapet, and the grey panel at its east end. A lower block stands at the south-east corner.
- **The curved front** on the north-north-west faces the car park. It has thirteen blue-grey panes in silver mullions
  over two storeys, between white wings, above a recessed entrance with yellow columns, red doors, a landing and three
  steps. The sign disc is over the middle pane.
- **On the roof deck round the dome** are air-conditioning units, stair heads at the north-west and south-west
  corners, and three black water tanks at the north-east corner.
- **The grounds**: the compound's paving (the car parks out to the service roads) is draped on the terrain in pieces
  of 8.5 m or less.
- **Trees**: thirteen trees and an oil palm inside the site's 100 m, read off the satellite and handed to the game's
  vegetation.
- The signs are blank discs, with no lettering or logo.

## Guessed

- The west-south-west face's windows, which are seen only at night and from far.
- The eastern part of the north-north-west face.
- The stair heads' shapes.
- The lower south-east block. The Street View shows the facade ending at u = 25.5 m with nothing at full height
  beyond, and the drone photo shows a terrace there.
- The floors behind the windows.
- The cladding's ribs, which are not modelled (the metal is brushed). The ribs between gores are drawn by the facets.
- The curved front's bow (2.4 m). From the photo and the satellite, its convexity is stronger than OSM's straight
  line.

## What still differs

- From the railway the model's dome stays visible over the parapet about 4 m further east than the real one. Its
  south-east quarter near the eave is a few tenths of a metre too full.
- The skylights' bearings are good to about 5 deg.
- The windows' rhythm on the faces seen only from the air or at night is approximate.
- The north-west and south-west stair heads are plain boxes; the real ones have curved walls and stairs.

## Numbers

- **Size**: 4,750 triangles, made of the dome 2,381, the walls and details 1,937, glass 312 and paving 120. The GLB is
  317 KB. There are no textures; 22 materials, all named looks.
- **Scratch tools**: `ref_iconic/perez_dome` and `pz/` in the builder's scratchpad hold the satellite in the
  building's frame, the lean-tilted orthographic comparison, the camera fits (`pnp2.py`), and the comparison sheets.
