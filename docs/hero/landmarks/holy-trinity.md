# Holy Trinity Cathedral, High Street

The Cathedral Church of the Most Holy Trinity (Anglican, 1894, Aston Webb), with its bell tower, the paving and lawns
along its north-west side, and the crucifix shrine in front of the tower. Script `blender/landmarks/holy_trinity.py`,
site `holy-trinity` (anchor at local (1552.3, -7593.2)). It replaces OSM way 546664046 and its two building parts
(p775888068 the nave, p1443189771 the tower), which were drawn as the specs in `src/hero/areas/cbd.ts`.

## References (looked at only, none copied into the repo)

- Wikimedia Commons, Category:Holy Trinity Cathedral (Accra):
  - Williams Penuku (Penwills), 8 Oct 2023, CC BY-SA 4.0, Nikon 36 mm equivalent: the north-west side square-on
    ("The Holy Trinity Cathedral.3/.4"), raking (".2"), the north-east gable (".5"), the tower from the north ("...,
    Accra's oldest church") and from the walk ("The Holy Trinity Cathedral.jpg").
  - Shahadusadik, Sept 2019, CC BY-SA 4.0: from the gravel car park to the north-east ("Holy Trinity Church 01/03"),
    the tower and shrine from the forecourt ("02"), the north-west side from the walk ("Holy Trinity church Accra").
  - Kwameghana, 2015 and 2023, CC BY-SA 4.0: the tower and its spire. Fkoku, 2017, CC BY-SA 4.0: the tower from High
    Street. Guido Sohne, 2006, CC BY-SA 2.0: the source of the old spec, when the roof was green-grey; it has been
    re-tiled in red clay since (2017 onward). The National Archives (UK), 1925: tower and gable.
- Street View on High Street, Sept 2024: the compound is behind a brick-pier railing and big trees; only the spire
  shows. There is no Street View inside the compound.
- Satellite, Google and Esri 2026: the plan, the ridge's position, the parapet between nave and chancel, the tower.

## How it was measured

- Plan: OSM's outline, 37.5 x 10.5 m along 34.9 degrees. The satellite has the ridge 0.55 m south-east of OSM's middle
  and the cross gables' stone copings inside OSM's north-west edge, so the two cross gables come out to that edge and
  the church's north-west wall stands 1.45 m behind it. The raking photos show the gables' returns about that deep.
- Heights and the positions of things along the north-west side: from the square-on photo. Its scale comes from the
  side door, about 1.0 m wide. Two things back that scale up: the camera distance it implies for a 36 mm lens, and the
  east gable's apex-to-eave ratio in the car-park photo. My first try assumed a 1.2 m door, which made everything 20%
  too tall; the overlays showed it.
- Cameras: I solved the camera for the car-park, raking and north photos from 6 to 9 points on the church (least
  squares; the points land within 2 to 25 px), rendered the model from each and laid the renders over the photos.
- The tower is 5.1 m square, measured from its door. The photos and the satellite's leaning roof put it about 0.85 m
  off the nave's north-west wall, at the south-west end. That is a little south-east of where OSM draws it (OSM's
  part is 8 x 6.1 m).

| | m |
|---|---|
| Chancel eave (on its corbel table) / ridge | 6.05 / 10.3 |
| Nave eave / ridge | 5.5 / 10.7 |
| Parapet between them, top | 11.1 |
| Cross gables: width, feet, coping apex | 4.8, 3.95, 6.3 |
| Gablet piers, top of cap | 7.4 |
| East gable's arch: width, crown, springing | 5.6, 7.7, 4.9 |
| Tower: side, spire eave, spire apex, top of cross | 5.1, 15.9, 22.4, 23.7 |

## What the model has

- Warm rubble sandstone walls. Dressed lighter sandstone for the plinth, bands, window surrounds, arch rings and
  copings. Red clay tile roofs with ridge tiles. Parapet gables with stone Celtic crosses.
- The north-east (liturgical east) gable: clasping corner buttresses with set-offs and gabled caps, and the deep
  round-arched recess with its three lancets (the middle one tallest), with bands at the springing and the sill.
- The north-west side, from the north-east:
  - a gablet pier;
  - the arch bay: a deep round arch under a corbel table, with two lancets and a window inside;
  - a gablet pier;
  - cross gable 1: two lancets, an oculus, and a small lancet in its north-east return;
  - the stone parapet between nave and chancel, over the valley, with a gablet pier in the valley and the red
    downpipe with its "18 AD 94" rainwater head (no lettering);
  - cross gable 2: the door north-east of its middle, a lancet and an oculus;
  - the nave's plain wall, with lancet pairs between low buttresses, to the south-west end.
- The tower:
  - a plinth;
  - on the north-west face, the door under a gabled stone hood;
  - paired louvred round-arched windows on every face, between two bands;
  - the clock on the north-west face;
  - the belfry stage: a panel set back between corner piers, with two louvred openings on each face and a timber band
    under the eave;
  - the tiled pyramid spire with a bell-cast eave and ridge tiles on its hips, and an iron cross.
- Grounds, draped on the terrain:
  - the red-grey paved walk along the north-west side;
  - the grey-paved forecourt round the tower;
  - the lawn strip along the wall, behind painted kerbs;
  - the path to the side door.
- The crucifix shrine before the tower: red low walls with white panels and a red gabled shelter over the cross. It
  stands on its own ground.
- Planting is handed to the game: `blender/sites/holy-trinity-plants.json` holds 10 cluster palms along the nave
  between the tower and the cross gables, the palm before the east gable and 4 shrubs along the lawn strip;
  `holy-trinity-hedges.json` holds 5 round clipped bushes. The big shade trees are mapped in OSM and planted by the
  vegetation stage.

## Guessed

- The south-east side: no photo shows it. It is drawn plain, with lancet pairs between buttresses about 4 m apart,
  where the satellite shows dark marks. The chancel's corbel table is carried round to this side.
- The south-west (liturgical west) gable: a door, three lancets and an oculus.
- The tower's south-west and south-east faces are drawn like the others.
- The tower's exact place is uncertain to about 1 m: the photos disagree with each other by that much.
- The shrine's size and place come from one photo.

## Numbers

5,672 triangles: 4,812 walls and roofs, 381 glass, 144 grounds, 335 shrine. The GLB is 307 KB with 21 materials, and
there are no textures.

## Comparison sheets (scratch, look only)

`ht_final_sheet1.jpg` (car park, north-west square-on, raking) and `ht_final_sheet2.jpg` (tower from the north and from
the forecourt), with overlays `ov_*.jpg`.
