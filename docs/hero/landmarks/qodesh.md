# The Qodesh, Lighthouse Chapel International

The headquarters of Lighthouse Chapel International on Kotei Robertson Street, North Kaneshie, built by hand on
22 Oct 2026 as one of the city's iconic buildings. The script is `blender/landmarks/qodesh.py` (site `qodesh`, anchor
at the hall's OSM centroid (-1124.7, -2439.6)). It writes `public/data/v1/landmarks/qodesh.glb` and the site's
planting, `blender/sites/qodesh-plants.json`.

## What is where

- **The hall** (OSM way 514527353, "Light House Chapel International - Quodesh"): the 87 x 41 m auditorium. Its long
  axis runs at 68 degrees, and its north-east end faces the street.
- **The chapels** round it, all white with steep tiled roofs:
  - Qodesh Adelaide Chapel (way 615188108) to the north, with a grey stone tower at its north-west corner;
  - a long chapel west of Adelaide (way 615188107);
  - a chapel at the hall's west end (way 615188109);
  - a chapel at the car park's west edge (way 514527352).
- **The range along Kotei Robertson Street**, about 230 m long from the north gate to the spire. From south to north:
  - the white block at the south corner, with the gold lattice spire and its cross;
  - five gatehouses with steep tiled roofs and passages through them;
  - low wings between the gatehouses, under hipped clay-tile roofs.

  The four Open Buildings footprints along the street cover it.
- **The compound**: the paved car park south-east of the hall, the courtyard north of the hall and the street front.

## References

All of these were looked at only. None was traced or shipped.

- **Google Street View along Kotei Robertson Street, Aug 2024**: eighteen panoramas, from site (19, 135) in the
  north to (113, -164) in the south, looking west, south and north.
- **Visitors' photos on Google Maps under "Qodesh Adelaide Chapel"**:
  - Sept 2019, at night: Adelaide Chapel's gable with the stone tower and the low range of doors and portholes, and
    the courtyard north of the hall;
  - Nov 2017: the hall's south-east side from the car park;
  - Apr and Aug 2025: the hall's east corner, close up.
- **Satellite**: Google and Esri, 2026, with OSM's outlines and the Open Buildings footprints.

## Sizes, and how they were read

- **Plans** are OSM's outlines. A render of the model's plan laid on Google's 0.15 m imagery agrees with them to
  about a metre.
- **The range** follows the Open Buildings footprints' street faces. To find where each block begins and ends, and
  where each gate and door is, a pixel column's bearing in a panorama was cast onto the footprints' street line. The
  fov in the Street View URL is vertical; this was checked on the hall's gable.
- **Heights** come from Street View angles: the pixel row's elevation at the distance the bearing gives, over a camera
  2.5 m up. They are good to about half a metre near the street and to a metre or two at the hall.

| Part | Height (m) | How it was read |
|---|---|---|
| Hall, north-east gable apex | 31 over the paving at its foot | the dark verge's top found in the image, 39 m away |
| Hall, the nave's eaves | 24 | Street View angle |
| Hall, the towers' tops | 27 sloping to 24 | Street View angle |
| Hall, the string course | 19 | Street View angle |
| Hall, long-side eaves | 22 | from the 9 m bays in the corner photo |
| Gatehouses | 6.5 to the eaves, 14 to the ridge | Street View angle |
| Low wings | 2.8 to the eaves, 7 to the ridge | Street View angle |
| Lattice spire | 32 to the top, 11 m square at its foot | two panoramas' bearings put it on the range's line, 138 m south of the hall |
| Adelaide Chapel | 22 to the ridge | its gables in the panoramas and photos |

The south chapel's height comes from its three storeys of windows.

**How the model stands on the terrain.** The game stands each ground group on the mean terrain under it. The 31 m
terrain grid rises 4 m from the street to the hall's far end. The hall is therefore set 1 m under its own mean ground,
so that from the street it stands over the range as it does in the panoramas. Each block of the range is its own
group, so the range steps down the street with the road.

## What the model has

**The hall**

- **Roof**: terracotta sheeting over a gabled nave and the aisles along the long sides. The pitch breaks over the
  nave's edges, which is where the gable between the towers has its own eaves. Under it, a deep dark fascia and white
  soffits.
- **North-east end, over the street**:
  - the nave's gable between two towers, the towers' tops sloping down outwards;
  - on the gable, pilasters, a string course and the cross in relief;
  - grilled slots up the towers' fronts, portholes up their sides.
- **Long sides**: eight bays between pilasters, with three string courses. Each bay has:
  - six small windows under the eaves;
  - two great round windows, one over the other;
  - a door and two portholes at the foot.
- **South-west end**: a gable with a round window over a two-storey lean-to wing (OSM's 9.4 m strip).

**The range**

- **Gatehouses**: two-storey white blocks under steep tiled roofs, with white gables and dark verge boards. Each has:
  - a passage through it between white piers;
  - black iron gates, which can be seen through;
  - a band of grilles and an octagonal window over the passage.
- **Low wings**: white walls on a rubble-stone plinth, with tall grilled windows and octagonal ones. Two of them have
  a door with steps.
- **South corner**: the white block with the gold lattice spire and the cross. The spire has legs, rings and a
  see-through screen.

**The chapels**

All four have:

- tall white walls with rows of grilled windows down the sides and across the gables;
- steep tiled roofs with dark verge boards;
- doors in the gable that faces the hall.

Each also has something of its own:

- **Adelaide Chapel**: a porch at that gable, a plain north gable over a low annex, and the stone tower.
- **The chapel west of it**: a long, low wall of doors and portholes along its north side, under a steep roof.
- **The south chapel**: a lower gabled wing beyond its south gable.

**The grounds** are draped on the terrain:

- pavers over the car park and along the hall's north-west side;
- crazy paving with squares of grass in the courtyard north of the hall;
- crazy paving through each gate, and beds and pavers in front of the wings on the street front.

Trees go to the game's vegetation (129 plants): those in the car park, along the hall and in the grove west of it,
plus the palms and agaves along the street front.

## Guessed

- **The hall's south-west end and north-west side.** These were seen only from the satellite and a night photo. They
  are drawn like the south-east side.
- **The chapels' window rhythm, and the sides that were not seen.**
- **Where the stone tower stands.** It is placed behind Adelaide Chapel's north gable, from the layout of the night
  photo. The north panorama shows nothing tall beside that gable.
- **The range's faces towards the compound.** No panorama shows them.

## Left out

- the "The Qodesh" sign boards and the lettering;
- the yellow meter house by the north gate (the game's own footprint draws it);
- the barbed wire;
- the hall's raised floor and steps at the street front (the terrain is too coarse to show them).

## Numbers

- **Triangles**: 7,295 in all.
  - hall: 1,526;
  - range, eleven blocks including the spire: 2,006;
  - chapels and the tower: 1,211;
  - draped grounds: 2,552.
- **Materials**: 20 looks.
- **Model file**: GLB of 471 KB.
- **Draw calls**: the game merges the parts into its opaque, glass and clear meshes, so the model adds a few draw
  calls, not one per part.

Perf was not measured in game: the model is not registered yet.
