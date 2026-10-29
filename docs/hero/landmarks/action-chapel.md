# Action Chapel International, Prayer Cathedral

The 110 m hall at 37 Spintex Road, between Spintex Road and the Motorway, about 950 m east of Accra Mall (dedicated in
1992, about 8,000 seats). Script `blender/landmarks/action_chapel.py`, site `action-chapel` (`blender/sites/action-chapel.json`,
anchor at OSM way 169117992's centroid), model `public/data/v1/landmarks/action-chapel.glb`.

## References

All looked at only; nothing traced or shipped.

- Google Street View on Spintex Road, Aug 2024: the front from three panoramas. The one at 5.6243256,-0.1642825
  (heading 342.6, pitch 5, fov 30), 145 m from the front, is the measuring camera. The ones at 5.6241635,-0.1648102
  (south-west) and 5.6243806,-0.1640864 (south-east) are the checks.
- Visitors' photos on Google Maps: the front close up (Oct 2017, before the steel cross, when a glass lantern with a gilt
  pyramid stood on the bell gable); the west annex's entrance (Feb 2018, Nov 2021); the front from the south-west in sun
  (Sept 2024).
- A visitor's photosphere in the west car park (Dec 2017): the west elevation, its brick gable and the annex entrance.
- Street View from the Motorway (Aug 2024): the back, behind trees.
- The satellite: Google 2026 at zoom 21, resampled into the hall's frame; Esri.

## Sizes, and how they were read

The plan is OSM's outline read with the satellite, in a frame turned to the outline's long axis (bearing 342.2 deg):
n runs along the hall to the back, e across it to the east, in metres from the anchor.

- The four towers stand on the outline's corner notches: 5.8 m square, centred 26.5 m either side of the axis, at the
  front corners of the nave (n -22.85) and the back ones (n +18.8).
- The sides step out 1.8 m for a 12.5 m bay in their middle (n -8.75 to 3.7). A brick gable stands there over the aisle.
- The roof's eaves are 22.8 m either side of the axis, once the satellite's lean (about 1.5 m) is taken out. Its gable
  ends are at n -26 and +24.
- The front is canted along the outline's chamfers. The brick wings stand on the two Open Buildings footprints along
  them, and the portico on the outline's front bay (14.8 m wide).
- The stage block at the back is the outline's rectangle, 30 x 18 m.

Heights come from the measuring camera. Its focal length was fitted on the two front towers (1535 px, a vertical field
of 29 deg). With that fit, the two back towers land where the photo shows them, to 2 px. The camera's height is 3.3 m
over the hall's ground, from the game's terrain. The south-west panorama gives the same tower and cross heights to a
pixel. The model was then laid over the photo as an edge overlay and corrected.

| Element | Height |
|---|---|
| Towers' brick shafts (white cornice) | 13.0 m, cornice to 13.4 m |
| Glass lanterns | to 16.5 m |
| Pyramid caps | to 18.4 m |
| Roof eaves | 10.9 m |
| Roof ridge | 16.4 m |
| Wings' cornice | 9.35 m |
| Wings' windows | 3.1-4.7 m and 6.3-7.9 m |
| Portico floor | 2.0 m |
| Portico columns | to 7.4 m |
| Portico entablature | 7.4-8.5 m |
| Bell gable's pediment | 11.55-12.6 m |
| Bell gable's upper stage, cornice | 15.1 m |
| Steel cross | 15.1-20.85 m, 3.9 m across |
| Brick pediment behind the bell gable | apex 12 m |
| Side gables' clipped tops | about 14 m (read from the photosphere) |

## What the model has

- **The roof.** The nave's long roof is ribbed grey metal, with the ridge along the axis and metal verges. The gable
  ends are cream. Brick walls stand over the aisles.
- **The canted front.** It sits behind the wings. Two roof planes rise from the wings' eaves to a ridge down the
  middle; this is the grey wedge in the satellite. Behind the bell gable, a brick pediment faces the forecourt under its
  own short gabled roof.
- **The four corner towers.** Each is a brick shaft with three narrow windows on each face and a white cornice. On top
  is a teal glass lantern: a wide box, a sloped glass skirt, a narrower box, and grey mullions. A grey-green pyramid cap
  sits on it.
- **The brick wings along the chamfers.** They have two rows of windows with sills and a white cornice. Low brown roofs
  sit behind the cornice. Beside the portico, a glazed bay is set back, as in the photos.
- **The portico.** It stands on a terrace 2 m up, reached by eleven risers. It has six white columns with gilt capitals,
  a cream entablature (the inscription band is left plain), a white cornice and a flat roof.
- **The bell gable.** The cream stage stands between white pilasters, with two arched windows in white surrounds. Above
  it are a white cornice, a brick pediment with white copings, and the upper stage. That stage is brick with white
  quoins, an arched window and a white cornice. The steel cross on top is an outline of square tubes with lattice
  rungs.
- **The sides.** Each aisle has two storeys: square cream columns before a glazed ground floor, an upper floor of
  four-pane windows, and a white slab edge and coping. The middle bay carries a brick gable, clipped flat at the top,
  with a cream half-moon at its foot and white copings. A pointed cream entrance front with an oculus stands by the
  front towers, on each side. Air-conditioning condensers sit on the aisles' roof decks.
- **The back.** The rear chamfers have two storeys of windows under a flat roof. The stage block is three storeys of
  cream with brick bands under a light grey hipped roof.
- **The annexes against the sides.** All are drawn on their Open Buildings footprints except the last on the list,
  which has no footprint in the data.
  - The west entrance annex: two storeys, with a white frieze and an entrance front. That front has white pilasters,
    an arch with an oculus, and a pointed top.
  - A single storey behind the west entrance annex.
  - Two east blocks under brown hipped roofs.
  - A single storey under a dark hipped roof, south of the west entrance annex.
- **The forecourt.** It is draped on the ground:
  - the kerbed island before the terrace, its south corners rounded;
  - the plaza a step up, cream paving with a 2 m joint grid;
  - the rock fountain: a stone basin, water and a stepped mound of dark rock;
  - paths, a paved panel in each lawn, a paved strip along the planters;
  - the chequered paving at the wings' ends.
- **The car parks' edges.** The lawn in the curve of the drive north-west of the hall, and the planted island in the
  west car park, each with white kerbs. The chequered paving east of the front runs to the drive's kerb.
- **Planting.** Everything in the model's bounds goes to the game's vegetation (`blender/sites/action-chapel-plants.json`,
  42 plants), read off the 2026 satellite:
  - the two big trees either side of the plaza;
  - the palms along the drive and the east drive;
  - the trees of the car parks and by the Motorway.

  The clipped bushes along the terrace's foot go to the game's hedges (`blender/sites/action-chapel-hedges.json`).

## Left out

Signs and lettering, the inscription over the portico, the gold emblems, the gilt praying hands on the rock fountain,
the empty flagpoles before the front, and the floodlight masts.

## What is guessed, or differs

- **The back of the hall and the stage block.** They are guessed. The Motorway view shows a cream block with brick bands
  behind trees; its roof shape is not seen.
- **The west side.** The photosphere puts the brick gable 3 to 6 m further south, and the annex's entrance north of the
  annex's middle. Its position is uncertain (a visitor's photosphere), so the gable stays on the outline's notch, and
  the entrance is placed at the annex's north end.
- **The east side.** It is mirrored from the west: the entrance front by the tower, the brick gable. No photo shows it
  closely.
- **The brick pediment behind the bell gable.** It is set from one Street View slope. In the 2017 close photo it shows
  a little more above the portico than the model's does.
- **The cross.** It is drawn as of 2024. In 2017 a teal glass lantern with a gilt pyramid stood there.

## Numbers

| | |
|---|---|
| Triangles | 6,162 (hall 3,314, glass 591, roofs 253, ground 2,004) |
| GLB | 346 KB |
| Materials | 25 named looks |
| Textures | none |
