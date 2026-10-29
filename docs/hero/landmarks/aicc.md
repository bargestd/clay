# The Accra International Conference Centre

"The Pink Lady" on Castle Road in the Ministries district (OSM way 25414035). It was built in 1991 for the Non-Aligned
Movement's ministerial conference. Its front faces Castle Road, with Job 600 and Parliament beyond the gate.
The script is `blender/landmarks/aicc.py` (site `aicc`), and the model is `public/data/v1/landmarks/aicc.glb`. It
replaces the spec `w25414035` in `src/hero/areas/ministries.ts`.

## References

Everything below was looked at only. None of it was traced or shipped.

- **The satellite.** Google z21 and Esri z19 (2026), resampled into the building's own frame (u along Castle Road's
  line at bearing 132 deg, v towards Castle Road).
- **Street View on Castle Road, Aug 2024.**
  - The front, from the gate (5.5552057, -0.1924803, looking 222).
  - The east side through the flagpoles (5.5548234, -0.1920328, looking 240).
- **Visitors' photospheres.**
  - At the foot of the grand stair (Continent Kofi, Nov 2019).
  - On the west ring drive (Continent Kofi, Nov 2019).
  - On the forecourt (Krelov Franklin, Aug 2022).
- **Wikimedia Commons.**
  - Fkoku, "Accra International Conference Center, Accra.jpg" (20 Apr 2017, CC BY-SA 4.0). It was taken on the front
    lawn below the bank, and shows the north-west tower, the foyer's front face with its stair windows, the band and a
    top ribbon of windows, the portico, and the canopy beyond.
  - Fkoku, "Accra International Conference Center fore court.jpg" (22 Apr 2017, CC BY-SA 4.0).
  - Simon Ontoyin, a view from under the canopy (Panoramio, Dec 2012, CC BY-SA 3.0).
  - Wgsohne, two older views of the front (CC BY-SA 2.5 and 2.0).

## How the sizes were read

- **The plan is OSM's outline.** Its ground features match both images.
- **The two images' roofs lean in different directions.** In Google, tall roofs shift north-west (-u), about 0.15 to
  0.2 m for each metre of height. In Esri they shift south-west (-v). So the hall's position across the building comes
  from Esri, and its position along the building comes from Google. The hall is 38 x 40 m.
- **The front block is moved 3 m to the south-east of OSM's outline.**
  - The canopy and the stair are on the ground. OSM and both images agree that they span u -6 to 8.8.
  - The towers are symmetrical about the canopy in every photo.
  - OSM's front block was traced on the leaning tops, so it sits 3 m to the north-west.
- **The lanterns stand a metre in from the towers' centres.** The satellite's inner squares and the view from the gate
  both show this.
- **Heights come from the two Castle Road views, with my render laid over the photo from the same camera.**
  - Street View's fov is the vertical one, so f = 400 / tan(fov / 2) px.
  - The centre bay is 16.4 m and the towers 17 m over the floor. The lanterns add 1.6 and 1.2 m.
  - The foyer is 1.7 m under the towers.
  - The two-storey east wing is 7.2 m under the towers, with the pale grey band at its top.
  - From the gate, the hall is hidden behind the centre bay, so it can be no more than 20.6 m. It is modelled at
    18.4 m.
  - The towers are 7.2 m wide, measured from the gate view.
- **The building stands on a terrace.**
  - At the front, the terrace is 14 risers (2.1 m) above the forecourt at the stair's foot.
  - Around the rest of the building, it is 3.5 to 4.5 m above the ring drive. The photospheres show the grass banks.
  - The model stands on the mean of the game's terrain at its box's corners and centre, which is 19.6 m. The floor is
    set at 23.6 m, Castle Road's level at the gate.
- **Colours** are taken from the photos.
  - Wall tiles: albedo #d9b3a5. Sunlit they read #b19797 and under overcast #b19e90.
  - The band: #c8c6bf.
  - Roofs: the satellite's #ada39d for the hall, #878685 for the wings, and #cabfaa for the east rear block.

## What the model has

- **The massing steps up to the hall like a ziggurat, in salmon-pink square tiles.**
  - Two-storey wings and rear blocks carry the pale grey band at their top.
  - The three-storey foyer runs across the front of the hall, with the band at the same height part way up.
  - Three terraces step up the hall's sides and rear, each riser a ribbon of windows. From Castle Road they climb
    behind the east wing.
  - The hall sits on top.
- **The front block** has two square towers.
  - Each tower has a tall glazed slot on its front and outer side, and a two-tier glass lantern.
  - The centre bay between them has three cross windows over a glazing band.
- **The canopy** is deep and stands over the raised drive.
  - It has a slatted soffit.
  - Its front piers are painted red, gold and green, as in 2024. The inner pair by the doors are tiled.
- **The front approach.**
  - The grand stair has 14 risers between sloping tiled cheek walls.
  - A ramp on each side comes down to the forecourt's loop.
  - Between each ramp and the stair is a lawn bed with a dark star.
  - A flight of steps runs up the front bank west of the ramps.
- **Porticoes.** Square columns and deep beams form L-shaped porticoes round the foyer's two front corners. Smaller
  frames stand at the rear corners.
- **The four rear towers** have slots and stepped tops of two tiers.
- **The annex** is a one-storey block on the west.
- **The terrace** is paved, with the drive and the car parks to the north-east and south-east in asphalt.
  - Grass banks run down to the ring drive.
  - At the back, between the two rear projections, a service court sits at ground level, and the building's lower
    storey opens onto it.
- **Windows.**
  - The foyer's front faces follow Fkoku's photo: two columns of stair windows by the tower, a top ribbon of two rows
    of six panes at the outer end, and the ground floor glazed behind the portico.
  - The foyer's ends have windows above and below the band.
  - The wings' ground floors have tall single windows, as the east wing's front shows from Castle Road, with groups of
    two by two panes on the floor above.
- **Planting.** 44 plants are handed to the game's vegetation.
  - Palms on the two front lawns, on the west bank and along the south-west drive.
  - Trees on the lawns.
  - Trees along the forecourt's central drive and on the grass strip by the drain to the south-west. These are inside
    the site's bounds, where the vegetation plants nothing of its own.

## Guessed or left out

- **Guessed.**
  - The lean correction of the hall and the front.
  - The number of terraces and their heights.
  - The hall's height (only its upper limit can be seen).
  - The windows on the faces no photo shows: the south-east side and the rear.
  - The rear service court.
  - The star beds' shape. The satellite shows them round inside the drive's loops; here they are rectangles with
    rounded ends.
- **Left out.**
  - The forecourt's rows of flagpoles. They are bare in 2022 to 2024, and there are no designs for the nations' flags.
  - The hedge lettering on the front lawns.
  - The signs.
  - The temporary tents on the east lawn.
  - The hall's roof plant.

## Numbers

- **Triangles:** 4,320.
- **Download:** the GLB is 244 KB.
- **Draws:** the model is merged at load into the landmark's opaque and glass meshes.
- **Not measured in the game:** the model is not registered yet.
