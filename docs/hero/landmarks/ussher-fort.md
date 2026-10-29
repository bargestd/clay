# Ussher Fort (Fort Crevecoeur), High Street

The Dutch fort of 1649, rebuilt by the British in 1839, a prison through the 20th century and a museum now: the long
street front with the 1924 gateway, the cell blocks and yards behind it, the north-east wing down the side street and
the seaward wing. `blender/landmarks/ussher_fort.py` (site `ussher-fort`, anchor (1295.0,-7895.0)), written 22 Oct 2026.
OSM has the fort only in fragments (ways 776059839, 776059838, 776442380, 776442379, 776442381, 776442382); the model
replaces them as one.

## References

Looked at only, nothing traced or shipped:

- Google Street View on High Street, Sept 2024: eight panoramas along the street front from site (-51.8,-11.6) to
  (-1.1,43.3), the gateway square on from (-30.5,11.3), and one each way along the street.
- Wikimedia Commons: "Ussher Fort.JPG" (RoySST, 2012, CC BY-SA 3.0, the gateway), "Ussher Fort 2.jpg" (Owula kpakpo,
  2016, the street front), "Ussher Fort, Ghana.jpg" and "Ussher Fort, Ghana 4.jpg" (Fquasie, 2021, the street front and
  the yard), "One of the entrances of Ussher Fort at Jamestown, Ghana.jpg" (Kinvidia, 2020), "Ussher Fort 7.jpg"
  (Esthee2010, 2023, a cell block), CC BY-SA 4.0.
- The satellite: Google 2026 at 0.07 m a pixel; OSM's fragments.

## Sizes, and how they were read

- **Plan.** The satellite turned into the fort's own frame (u along High Street, 47 degrees from east, v towards the
  street) with a 5 m grid; OSM's fragments sit on it within about a metre. The street front runs 81 m with its face 26 m
  north-west of the anchor, a range of cells 6 m deep behind it; the west and east cell blocks 28 x 13 and 30 x 11 m;
  the small square block 8 m; the seaward wing 44 x 9 m along the back; the north-east wing 5 m wide down the side
  street, skewed 10 degrees as OSM has it.
- **Heights.** The street wall 7.8 m to its coping with a 1.2 m black plinth, from the panoramas (the coping's and the
  plinth's rows at the panoramas' distances; "Ussher Fort, Ghana.jpg" with its car agrees). The gateway's frame 7.1 m
  wide to a cornice at 4.35 m, the arch 2.4 m wide, from the panorama 7.4 m in front of it. The cell blocks two storeys
  of 7.3 m (the pack has 6.8 m), their ground storey 4 m, from the 2021 and 2023 photographs.
- **Ground.** The game has the whole fort on the plateau at 12.2 to 13.7 m, falling 1.5 m to the north-east; the bluff
  to the beach begins beyond the seaward wing. The street front, the yards' walls and the yards follow the ground vertex
  by vertex; each block stands on the mean ground under it.

## What the model has

- The street front: whitewash over a black plinth, a grey coping, a row of small barred windows under it, the louvred
  shutters and hooded barred windows about the gateway, two grilled windows on the ground floor to its south-west,
  three small windows at mid-height further on; the flat roof behind the parapet; a pier at the north-east corner.
- The 1924 gateway: a white frame of four pilasters with black bands, an entablature and cornice, the round arch (ochre
  inside) with one dark door shut and one open, the black ogee painted over it rising to a point (its lettering left
  out).
- The two cell blocks: a cream ground storey on a black plinth with vents, wide barred windows under a cornice slab, a
  white upper storey with smaller barred windows, a flat roof behind a parapet with a spine and cross walls.
- The small square block with its pale roof, the seaward wing, the north-east wing (whitewashed for 14 m from the
  street, bare block beyond), the roofless rooms in the east yard, the walls between and round the yards, the yards of
  packed sand.

## Guessed

Everything behind the street front that no reference shows from the ground: the yards' walls (from the satellite), the
seaward and north-east wings' faces and windows, the roofs (flat everywhere; the satellite shows dark roofs with a
spine), the doors and windows in the yards. Left out: the lettering on the gateway, the signs, the "POST NO BILL"
stencils, the street's poles, the canopies on brackets in the yard.

## Numbers

3,502 triangles, 206 KB of GLB, no glass: one opaque draw. Four plants handed to the game's vegetation (the trees on the
seaward side, two of them OSM's mapped trees, and one at the west yard's corner).

Perf: a static landmark merged by the loader into one opaque mesh; 3,502 triangles against the ~15k a landmark may take.
Not measured in the game: it is not registered yet.

## Comparison sheets

In the session's scratch folder (`forts/`): `final_uf_street.jpg` (Street View beside the render from the same
panorama), `final_uf_overlay.jpg` (the render's edges in red on the photo, and a blend), `final_uf_top.jpg` (the
satellite and the render from above blended on it), `final_uf_air.jpg`.

## What still differs

- The cell blocks' and the wings' fronts to the yards are drawn from two photographs and the satellite; their window
  rhythm is a guess.
- The north-east corner block reads a little taller than the long wall in "Ussher Fort 2.jpg"; the model keeps them at
  one height.
- The roofs' surfaces (dark, patched) and the yard's lean-to canopies are left plain.
