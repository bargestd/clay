# Street 5, other places: Legon Hill, University of Ghana (M5 Track B)

Legon Hill, about 1 km west of the Balme Library: the Great Hall and its clock tower on the top, the old administration
courts on Vice Chancellor's Road below it, and Commonwealth Hall down the east slope. The campus core round the Balme
Library is in `docs/hero/n4-legon/notes.md`.

## How

- **The Great Hall** is hand-built in Blender (`blender/landmarks/great_hall.py`, site `great-hall` on way/720486436,
  registry entry `great-hall`). The registry's `nowalls` keeps generated compound walls off the hill, as in the core.
- **Everything else** (`src/hero/areas/legonHill.ts`, area `legon-hill`) goes through the procedural kernel in the Legon
  style: white render, terracotta tile hip roofs (pitch 0.42). The kernel's straight skeleton draws the courtyard
  plans of Commonwealth Hall correctly. Storeys and storey heights come from the photos and the height data.
- **Fly-to:** the Great Hall, Commonwealth Hall with its dining hall, library and chapel, and the University of Ghana
  Registry. The names come from OSM points inside the footprints.

## References (looked at only, nothing saved or traced)

There is no Street View on the campus roads.

| What | Looked at |
|---|---|
| The Great Hall and its tower | Commons "Legon Tower.JPG" (Rtevels, CC BY-SA 3.0), "Great Hall Tower.jpg" (Khobbyyyy, CC0), "Great hall university of Ghana.jpg" (Shannon Kwabi, CC BY-SA 4.0); satellite for the roof plan and the terraces |
| Commonwealth Hall | Commons "Side view of Commonwealth Hall Legon.jpg", "Entrance to Commonwealth Hall Legon 1.jpg" (Masssly, CC BY-SA 4.0); satellite |

## Built

- **The Great Hall:**
  - The hall rises in three tiers. Each tier is a white wall with a row of windows under a tile skirt roof, and the top
    is a broad hipped roof over a clerestory of square windows (about 20 m).
  - On the west side are semicircular terraces of low white walls, as the satellite shows.
  - The tower stands in the notch at the hall's south-east corner, where the OSM outline steps in, at about 45 m. It
    has:
    - a white shaft, slightly tapered, with small staggered slit windows;
    - a balcony on a slab with a grille parapet of posts and rails;
    - a clock stage with a black-framed face and a black star on each side;
    - a deep cornice;
    - a red lantern finial: a drum, a flared ring, a smaller drum and a spike.
- **Commonwealth Hall:**
  - four courtyard ranges of two storeys (the north-west one three);
  - the dining hall, the library and the chapel;
  - the small blocks round them.
- **The administration courts** on Vice Chancellor's Road, the Registry, the two ranges of the court east of the Great
  Hall, and the low blocks south of the hill.

## Left

- Facade detail beyond what the procedural shell draws: Commonwealth Hall's upper loggias, its gate lodges, and the
  arcades.
- The stairs and terraced gardens up the hill: terrain and landscape work.
- The other halls of residence: Legon, Akuafo and Volta are in the campus core; Mensah Sarbah is still to come.
- The main gate.

Shots: `docs/screens/lh-v1/`.
