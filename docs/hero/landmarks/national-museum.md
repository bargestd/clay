# The National Museum of Ghana

Barnes Road, Adabraka. Opened in 1957 for independence; architects Drake & Lasdun. Script
`blender/landmarks/national_museum.py`, site `national-museum` (`blender/sites/national-museum.json`, OSM way 187124244),
its planting `blender/sites/national-museum-plants.json`, hedges `national-museum-hedges.json`, the flag in
`public/data/v1/landmarks/national-museum.flags.json`. Built 22 Oct 2026.

## References (looked at only, none traced or shipped)

- Google Street View on Barnes Road, Sept 2024: the dome over the fence and the hall's north-east face (several
  panoramas between the gate and the north end), the drum close to through the trees, the gate, and the canopy from
  the south-east corner by the exit gate.
- Commons, Livinba, Sept 2012 (CC BY-SA 3.0): "National Museum of Ghana" (the entrance front, the relief, the dome's
  panels), "Main entrance of National Museum of Ghana" and "Museum2" (the porch, the doors, the drive's passage under
  the canopy, the cannons), "Sculpture garden of the Ghana National Museum" and "Part of the Sculpture garden".
- The Conversation, 2022 (copyright, look only): the hall inside, the dome's triangulated grid and the clerestory.
- The satellite: Google 2026 (0.15 m a pixel) and Esri (0.3 m), with OSM's outlines on them.

## How the sizes were read

- **Plan.** OSM's outline of way 187124244 is the roof's edge: it matches Esri's roof to about 1 m. Google's image was
  warped into the site's metres by a fit to five corners of OSM's outline (0.075 m a pixel on its 2x crop, 1 to 2 m
  residuals) and read for what OSM does not have. The hall is an elongated hexagon 35 m across, its west and east
  corners on one line; a link 17 m wide runs north to the gallery wing, with a notch of open ground between them; the
  canopy is the outline's south tip.
- **Dome.** The disc is 24.8 m across on Google (24.4 to 25 m on Esri), centred 8.5 m east and 8.9 m south of the
  anchor, on the hexagon's widest line.
- **Heights.** From Street View, with each camera fitted to what is known in plan (the fence and its gates, the
  canopy's end, the dome's limb, the wing's gable): the hall's fascia from 4.55 to 5.3 m; the drum's glazing from 5.65
  to 7.25 m; the dome's eave 7.5 m and its crown 10.5 m. The drum seen close from the north-east (glazing about as
  tall as the dome rises over it) favours the higher crown; 10 to 10.8 m all fit the cameras' uncertainty. The
  proportions were checked on the view from the south-east: fascia, glazing and dome come out in the same ratios as the
  photo (1 : 1.25 : 1.8). The gallery wing's east gable shows ~1.5 m over the hall's fascia from the road, so its eaves
  are ~7.6 m and its ridge ~9.1 m.
- **Bays.** The hall's north-east face in Street View: a slot every ~4.2 m.
- **The entrance.** The 2012 photos and the 2024 view from the south-east, read together: the canopy carries the roof
  on south over the drive; the drive passes under it between the hall's south face and a white room at the canopy's
  south end, which has the relief on its east face; the doors are in a porch at the south end of the hall's south-east
  face, with a column at the roof's corner.

## What the model has

- **The hall.** White rendered walls set 0.9 m under the roof's edge, in bays: a white panel with a strip of dark high
  windows under the soffit and a dark louvred vent at its foot, and a tall narrow dark slot at every joint. A dark
  blue-grey plinth. A white fascia and soffit all round; the fascia was dark in 2012 and has been white since the
  restoration. The flat roof is grey-green, with seven rooflights and a dark rooflight by the north-east edge.
- **The drum and the dome.** A white upstand ring on the roof. The clerestory (glass louvres, seen close) between 48
  white mullions, with a transom. The eave is 1.1 m out over the glass. The saucer is a spherical cap in 48 x 6
  triangulated facets, as the inside's grid is, with 24 darker ribs and two ring ribs, as the 2012 photo shows its
  panels. Aluminium, #9f9c95.
- **The entrance.** The canopy, with a small block on its top. The room at its south end has white walls, high windows,
  and the dark relief panel on the north part of its east face; the horn-blower stands before its south part. The
  porch's glazed wall is 2 m in, with dark frames, a transom and big dark timber doors, and a white column stands at
  the corner. A low wall of crazy paving runs along the drive's south side.
- **The gallery wing.** 39 x 12.5 m on OSM's outline. White walls with a band of high windows, a door on the south
  side, a low tan gabled roof with white gable parapets, a round vent in the gables, and a paved walk along its south.
- **The grounds**, draped on the terrain in pieces of at most 7 m:
  - The fence on Barnes Road: white piers, blue panels with a white patch at their foot on the street side, a band of
    blue breeze blocks and a white coping. It has two gates with white leaves open inward, and a wicket. It stands on
    the line through OSM's two gate nodes, where the satellite shows it, from the south of the exit gate to the north
    of the museum.
  - Lawns east of the hall inside the gate, in the west courtyard and south-west of the hall, and on the island between
    the drives, with a bed in a hedge.
  - The paved walk west of the hall, and the terracotta path from the gate to the porch.
  - Two old cannons by the path.
  - Three sculptures as simple forms: the horn-blower, the seated figure in the island bed, and a statue on a granite
    plinth in a round kerb on the west lawn, where the satellite shows a plinth.
- **To the game's systems:**
  - 66 plants to the vegetation. They are trees from the crowns on the satellite inside the model's bounds; crowns over
    Barnes Road's carriageways go to the verge or the median. There are also three big trees on the verge before the
    fence, palms and shrubs in the west courtyard, and shrubs by the hall and in the island bed.
  - 3 hedges: the island bed's, and clipped golden duranta along the drives inside the gates.
  - One flag, Ghana's, on a 10 m white pole in the island bed (2012).
  - The drives are OSM's service roads and are drawn by the game.

## What is guessed or left out

- The hall's west and south-west faces have no photo and are drawn as the north-east face.
- The wing's windows and doors are guessed, and so is its exact height (only its gable's top is seen).
- The relief room's plan and its west side are guessed.
- Where the sculptures stand is placed from the photos' framing.
- The present colours under the white paint (2024) are not known closely; Street View is in partial shade.
- Left out: lettering, banners and signs; the relief's carving; and the sculpture garden's red walls and shed, which no
  image places.

## Numbers

- 4,761 triangles in three objects: the hall, wing and dome (`ground-midnm-*`, standing rigid on the mean ground under
  them, walls 2.6 m below ground), its glass, and the draped grounds (`drape_nm-grounds`).
- 32 looks, no textures.
- GLB 286 KB.
