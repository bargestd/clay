# ICGC Christ Temple, Abossey Okai

The International Central Gospel Church's headquarters church at Abossey Okai, on the east bank of the Odaw (OSM calls
it "Christ Temple West"), built by hand on 22 Oct 2026 as one of the city's iconic buildings. The script is
`blender/landmarks/icgc_christ_temple.py` (site `icgc-christ-temple`, anchor at local (-1120.0, -6100.0)). It writes
`public/data/v1/landmarks/icgc-christ-temple.glb` and the site's planting, `blender/sites/icgc-christ-temple-plants.json`.

## What is where

The campus is a walled compound of about 150 x 180 m, with the Body Temple and its courts 140 m north of it across the
open ground (the overflow car park).

- **The auditorium** (OSM way 251497742, about 49 x 56 m, its long axis at 159 degrees):
  - the **west wing**, the outline's western 12.4 m: five storeys of classrooms and offices over an open colonnade;
  - the **lobby** across the hall's north end, with the lime portico, facing the forecourt;
  - the **hall** between them and the outline's east side, under a long-span terracotta roof;
  - the **annex**, three storeys at the south-west corner.
- **The auditorium extension** (way 1065884718): a 20 x 54 m steel shed along the hall's east side.
- **The Youth Block** (way 1003273598): three storeys along the forecourt's east side. OSM says one level; the photos
  and Street View show three.
- **The Children's Block** (way 881017870): four storeys along the north wall, west of the gate.
- **A one-storey hall north of the Youth Block**, with a teal hip roof. It is on the 2026 satellite (Esri and Google)
  but not in OSM, and not in the 2016 panoramas, so it was built after 2016.
- **The generator shed** (way 887586974) along the south side.
- **The Body Temple** (way 879762031): a one-storey 58 x 12 m hall beside the basketball and tennis courts.
- **The grounds**: the brick wall round the compound with its gate on ICGC Drive, the car park, the forecourt, the
  west lawn with its rain trees, the fountain roundabout at the south-west.

## References

All of these were looked at only. None was traced or shipped. They are kept in the session's scratchpad
(`ref_iconic2/icgc-christ-temple/notes.md` lists them).

- **Google Street View, Mar 2016**, on ICGC Drive at the north gate and on the open ground north of it: the gate, the
  Children's Block's east end and north face, the Youth Block's north end, the lobby, the west wing's stair tower, the
  extension's north face, the Body Temple across the courts. No panorama goes inside the compound.
- **Google Street View, Aug 2024**, along Ring Road West across the Odaw: the west wing's west face over the trees,
  the hall's terracotta roof over the annex.
- **Visitors' photos on Google Maps under "Christ Temple, International Central Gospel Church"**:
  - Feb 2021: the forecourt, the Youth Block, the lobby and the stair tower;
  - Aug 2017: the Children's Block's south face from the car park;
  - Jun 2017: the west wing's west face over the lawn and its row of rain trees;
  - Oct 2019: the fountain roundabout, the "Wisdom" wall and the generator shed;
  - Mar 2018: the lobby and the stair tower.
- **Satellite**: Esri (z19), Google (z20 and z21) and Bing, 2026, with OSM's outlines. Google's 2026 image leans: its
  roofs stand about 0.6 m west for every metre of height, so the west wing's roof sits 13 m off its walls there. Esri
  and Bing agree with OSM, and the Street View bearings put the west wing's corners on OSM's, so OSM sets the plans.
  Wikimedia Commons has no photo of the church.

## Sizes, and how they were read

- **Plans** are OSM's outlines, in the auditorium's frame: u across it to the east-north-east (bearing 69.4 deg), v
  along it to the north-north-west. The west wing is the outline's western 12.4 m (Esri's pale hip roof between the
  hall's ribbed roof and the lawn); the lobby is the northern 6 m. A render of the model's plan laid on Esri agrees with
  the roofs, the lawn, the roundabout and the wall to a metre or two.
- **The compound wall** is read on Google's 2026 imagery at zoom 20 (ground features there agree with Esri and OSM).
  The gate's layout and the red sliding gate come from the 2016 panorama outside it.
- **Heights** are Street View angles: the pixel row's elevation at the distance the bearing gives. The fov in the
  Street View URL is vertical. The gate panorama's position was refitted to (-23.7, 56) on the corners of the
  Children's Block and the Youth Block, and its camera put 2.85 m over the forecourt (from the wall and the gate seen
  close up). Renders of the model from the same cameras were laid on the panoramas, and the heights moved until the
  outlines met.

| Part | Height (m) | How it was read |
|---|---|---|
| West wing, parapet | 24.6 (23.6 over the north stair core, 25.2 over the south end) | Ring Road West at 120-140 m, the gate panorama, the 2017 photo's proportions |
| West wing, floors | colonnade 6.75, then four floors of 4.35 | the window rows from Ring Road West; the 2017 photo |
| Stair tower | 25.8 | the gate panorama |
| Lobby | 12.4, the lime frame 10.4, the portico 6.5 | the gate panorama |
| Hall's raised north wall | 15.6 | the gate panorama |
| Hall's ridge | 15.4, eaves 12 (guessed) | Ring Road West, over the annex |
| Annex | 11.7, its corner raised to 13.5 | Ring Road West |
| Extension | 11 to the eaves, 11.9 to the ridge | the open ground north of the gate |
| Youth Block | 10.9 | the gate panoramas (two, overlaid) |
| Children's Block | 13.6 | the gate panoramas |
| Body Temple | eaves 4, ridge 7 | the open ground, 100 m off |
| Courts' floodlight poles | 8.5 | the open ground |

Colours are medians of the photos' pixels (the overcast panoramas lifted), and the satellite for the roofs.

## What the model has

**The west wing**

- **West face** (over the lawn, seen from Ring Road West): an open colonnade of round columns under the first floor,
  glazed doors and a glazed band behind it. Above, five bays between lime-green stair cores at the two ends; each core
  has a tall glazed strip up the stair and a window over it.
- **Windows** of 2.8 x 2 m: one a floor in the outer bays, pairs in the two middle bays framed in lime, the top floor on
  its own and the two below it together. Narrow stair windows in the south end.
- **North end**: one column of square windows in lime frames.
- **Stair tower** at the north-east corner, rising over the parapet, with a blue glazed strip up its north face.
- **East face** over the hall's roof: pairs of windows on the upper floors.
- **Roof**: a pale hip roof behind the parapet, which steps up from the north core to the middle and the south end.

**The lobby**: a lime grid frame of six bays, with slot windows in three rows. The lime portico is in the middle, with
a central post and the doors. The hall's north wall rises over the lobby as a flat raised parapet that hides the
roof's gable.

**The hall**: a long-span gable roof of faded terracotta ribbed sheet, its ridge along the hall with a ridge cap, white
fascias. The south end is a gable wall with three fire doors and high vents.

**The annex**: three storeys of windows, two framed in lime, a door with a lime surround, the raised corner. A
one-storey block stands beside it.

**The extension**: a steel shed in light grey ribbed cladding over a rendered base, with a brown band, a band of
windows and doors in the base, and a low gable roof.

**The Youth Block**:

- the upper two floors over a recessed brick ground floor, with lime columns, folding doors and glazing;
- windows on the upper floors, those on the top floor framed in lime;
- the big lime frame with four windows on its north end;
- the lime porch on its west face: a flat-roofed box, and the curved gable over the door with its green roof behind;
- green low hip roofs, with a flat middle carrying three water tanks.

**The Children's Block**:

- four storeys, the top one cantilevered over the north face, its paired windows framed in lime;
- two half-round lime stair towers on the north face;
- on the south face, open galleries behind solid parapets, the recessed wall with doors and windows behind them, the
  rounded lime stair tower in the middle, lime ends and lime pilasters;
- a green low hip roof behind the parapet.

**The one-storey hall** north of the Youth Block: white walls, windows, a teal hip roof, a lower flat-roofed link.

**The Body Temple**: one storey, cream walls with blue-framed windows, a grey-green hip roof with a deep overhang, the
gabled porch over the door facing the courts.

**The grounds** (draped on the terrain):

- the car park in asphalt, with its square of lawn;
- the forecourt and the paths in grey interlocking pavers;
- the west lawn;
- the fountain roundabout: a lawn ring with a stone kerb, and a stone basin with a jet;
- gravel elsewhere inside the wall;
- the generator shed: a dark green hip roof on posts, gensets, green shade net;
- the "Wisdom" wall: stone, its panel left blank;
- the brick wall with piers round the compound, with terracotta caps along ICGC Drive;
- the gate: piers, the 4.6 m opening with the red sliding gate half across it as in 2016, the wicket, the drain grating
  outside;
- the footbridge's gate on the Odaw;
- the courts: two basketball courts and a tennis court in blue on green, the lines, the hoops, a low green wall round
  them and six floodlight poles.

**Planting** (34 plants, to the game's vegetation): eight broad trees on the west lawn (the row of rain trees in front
of the west wing and the canopy behind it), two on the paving north of the lawn, two by the south-west corner, one in
the car park, palms either side of the portico and at the lobby's corner, a small tree at the stair tower's foot,
shrubs along the north wall and along the Youth Block's east side.

## Guessed

- **The hall's east side and south end, and the extension's east and south faces.** Only the satellite shows them.
- **The hall's eaves.** The annex hides them from Ring Road West.
- **The backs of the blocks, and the window rhythms that were not seen.**
- **The annex's south face.**
- **The one-storey hall north of the Youth Block.** Only the satellite shows it: its height and its faces are guessed.
- **The generator shed's open sides.**
- **Where the "Wisdom" wall stands**, from the layout of the 2019 photo.
- **The compound wall** where no view shows it.

## Left out

- signs, posters and lettering, and the poster boards' shapes;
- the empty flagpoles by the gate;
- the small sheds in the compound's corners (the game's footprints draw them);
- the footbridge over the Odaw (the terrain has no channel under it).

## Numbers

- **Triangles**: 7,269 in all.
  - auditorium, extension, generator shed and wall: 1,053;
  - Youth Block and the hall north of it: 488;
  - Children's Block: 509;
  - Body Temple: 197;
  - fountain: 160;
  - courts (draped): 506;
  - compound wall (draped): 1,890;
  - grounds (draped): 2,466.
- **Materials**: 42 looks.
- **Model file**: GLB of 493 KB.
- **Draw calls**: the game merges the parts into its opaque, glass and clear meshes, so the model adds a few draw calls,
  not one per part.

Perf was not measured in game: the model is not registered yet.
