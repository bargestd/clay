# James Fort, Jamestown

The English fort of 1673 on its rock over Harbour Close, a prison from the 1900s to 2008, with its prison yard running
up to High Street and the yard's gate. `blender/landmarks/james_fort.py` (site `james-fort`, anchor (984.5,-8433.7),
OSM way 177958818), written 22 Oct 2026. The Jamestown Lighthouse 120 m to the south-west is its own model
(`jamestown_lighthouse.py`); nothing here overlaps it.

## References

Looked at only, nothing traced or shipped:

- Google Street View on Harbour Close, Feb 2016: four panoramas below the sea faces, at site (38.9,-16.1),
  (27.5,-21.6), (-0.2,-35.3) and (-20.5,-40.2).
- Google Street View on High Street, Sept 2024: seven panoramas along the yard's street wall, from (-57.9,-4.1) to
  (-12.0,84.0), the gate square on from (-34.7,31.2).
- Wikimedia Commons: "James Fort, Accra.jpg" (Newfoundlandguy, 2010), "James Fort Ghana.jpg" (Synth85, 2018), "James
  Fort Ghana 2" to "5" (Shahadusadik, 2016), all CC BY-SA 4.0; "James Fort.jpg" (Livinba, 2012), "Fort James at
  Jamestown. A view from behind.jpg", "GH038" to "GH040" (Adotey Hoffman, 2014), CC BY-SA 3.0.
- The satellite: Google 2026 at 0.07 m a pixel, Esri; OSM's outline of the fort.

## Sizes, and how they were read

- **Plan.** The satellite turned into the fort's own frame (u along 42 degrees from east, v landward) with a 5 m grid:
  the fort is 41 x 42 m, its corners pointing north, east, south and west, OSM's outline within about a metre. The
  south-east and south-west faces stand over the rock and the harbour; the north-east faces over a mound of rock with
  trees; the north-west face looks into the prison yard.
- **Heights** from the Street View panoramas, their field of view calibrated on the lighthouse (a capture at "fov 90" is
  118 degrees across), the distances from the plan: on Harbour Close the stone rises 8.2 m over the road to a ledge, a
  parapet of concrete block 2 m over that (its top 10.2 m over the road; the notes' 10 to 12 m), and the long block of
  the upper cells behind it 13.1 m to its eaves. On High Street the yard wall is 4.4 m with a 1.0 m black plinth; the
  gate's block 5.0 m with a 2.9 m arch; the two-storey block with the four windows 6.3 m to its eaves.
- **Ground.** In the game, High Street's plateau is at 10.5 to 12 m and the harbour at 3.8 to 4.2 m, the bluff between
  them running through the fort's north-western half. The fort is one rigid piece standing on the harbour's level (the
  lowest ground under it, 3.5 m), its walls and rock 2.5 m into the ground; its court is 7.6 m over that, level with High
  Street, so the plateau the game has inside the fort stays under it (the highest terrain inside is 10.8 m, the court
  11.1 m). The yard's walls and ground follow the plateau vertex by vertex; each of the yard's blocks stands on the mean
  ground under it.

## What the model has

- The curtain: battered rubble stone with a string course and a ledge, a parapet of concrete block over the sea faces,
  whitewash on the faces to the yards over a stone foot; raking buttresses on the south-east and south-west faces, a
  pier at the east corner, a battered apron at the south corner; the mound of rock and grass in front of the east faces
  behind a stone retaining wall along the road (its trees go to the game's vegetation).
- Inside: the south terrace; the long block of the upper cells behind it, two storeys of concrete block with a row of
  louvred vents under a low roof of sheets, the gabled block at its west end over the south-west face; the central
  block under a dark hipped roof; the north range against the landward curtain; the west corner building under a hipped
  roof; the west cells under a flat slab; the east cells roofless (the ruinous part), with a lean-to.
- The prison yard to High Street in packed sand: its street wall whitewashed over a black plinth, the gate in a return
  of the wall (an arched opening with black steel leaves and a wicket, two piers, a cornice band and coping), the
  two-storey block in the street front with four louvred windows under a low hipped roof, the tall block north-west of
  the fort with the twin concrete vent on its roof and broken windows, the long shed behind a low wall at the
  south-west end, the door near the yard's north-east corner, and the walls back to the fort on both sides.

## Guessed

The inside of the fort: the blocks are read from their roofs in the satellite; their heights, doors and windows are not
seen in any reference. The course of the yard's north-east wall and the south-west wall down the bluff (from the
satellite only). The north range's and the west buildings' heights. Left out: the lettering over the gate ("JAMES FORT
PRISON") and on the walls, the broken glass along the wall tops, the stalls on Harbour Close.

## Numbers

1,760 triangles, 112 KB of GLB, one material family (no glass): one opaque draw. Nine plants handed to the game's
vegetation (the mound's trees and shrubs, two trees outside the yard's north-east wall).

Perf: a static landmark (the loader merges it into one opaque mesh); 1,760 triangles against the ~15k a landmark may
take. Not measured in the game: it is not registered yet.

## Comparison sheets

In the session's scratch folder (`forts/`): `final_jf_sea.jpg` and `final_jf_street.jpg` (Street View beside the
render from the same panorama), `final_jf_overlay.jpg` (the render's edges in red on the photo, and a blend),
`final_jf_top.jpg` (the satellite, and the render from above blended on it), `final_jf_air.jpg`.

## What still differs

- The seaward stone is drawn as rubble in mortar; the real faces have patches of render and repairs, and the parapet's
  courses of block are larger than the brick finish draws.
- The fort's inside is a reading of the roofs, not of photographs.
- The yard holds more small structures than the model (the game still draws OSM's buildings in it, w883262318 and
  w880987958, and the Open Buildings footprint by the gate).
