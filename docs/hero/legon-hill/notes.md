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

## The rest of the campus

- **University of Ghana Medical Centre** (`src/hero/areas/ugSouth.ts`, area `ug-south`):
  - the main block, the Women and Children Block, the Outpatients and Administration Block, the Surgical Unit and
    Buildings 7 and 8;
  - stone-panel cladding in grey and warm sand, windows set deep in rows of slots, dark-glass lobbies and rooftop plant.
  - References: Commons "University of Ghana Medical Centre.jpg" and "... 01.jpg" (Jwale2), "... 12.jpg" and
    "... 20.jpg" (Amuzujoe), all CC BY-SA 4.0; the satellite.
- **The four halls of 2010-2014** (Alexander Kwapong, Jean Nelson Aka, Dr. Hilla Limann, Elizabeth Frances Sey) and
  **Jubilee Hall**:
  - one plan for the four: a 158 x 79 m ring of four storeys round a courtyard;
  - white render and red-brown sheet hip roofs, through the procedural kernel, which draws courtyards; the authored
    generator only builds the outer ring.
  - References: Commons "Alexander Kwapong Hall.jpg" and "Elizabeth Frances Sey Hall.jpg" (Nanakwafoa, CC BY-SA 3.0);
    the satellite.
  - Their porticoes, arched entrance windows and recessed balconies wait for facade detail.
- **University of Ghana Sports Stadium** (hand-built, `blender/landmarks/ug_stadium.py`, built for the 2023 African
  Games):
  - a low bowl of green seats in four stands with openings at the corners;
  - the main stand on the west straight: red seats on a podium of rooms, two glazed levels of boxes, and a deep
    cantilevered roof, dark on top, white underneath, with steel ribs;
  - an eight-lane blue track with the sprint straight run on past the south bend, the pitch and its markings, and four
    lattice floodlight masts.
  - The pitch is flat in the terrain (`flatten_stadiums`), and the model stands on it. The stand building (an Open
    Buildings footprint) is skipped in `ugSouth.ts`.
  - References: Commons "UG Stadium 1.jpg", "UG Stadium 7.jpg", "UG Stadium 13.jpg" (Cca Raheem, CC BY 4.0); the
    satellite.

- **International Students Hostels 1 and 2** (`ugSouth.ts`):
  - a white frame round recessed galleries, louvred windows, a red base;
  - their L-shaped plans under tile hip roofs, which the kernel draws over the authored walls (`procedural.roofOnly`,
    new on 9 Oct).
  - References: Commons "International Students Hostel (1). 1.jpg" (Nanakwafoa), "International Students Hostel 2,
    University of Ghana.jpg" (Pre-inz), both CC BY-SA 3.0.
- **The rest of the old campus** (`src/hero/areas/ugCampus.ts`, area `ug-campus`):
  - 218 buildings between Mensah Sarbah Hall and the north of the campus: halls and their annexes, faculties,
    churches, the banking square, Vikings Hostel.
  - They are white with terracotta hip roofs, as the satellite shows, at the storeys of OSM or the height data.
  - Left as they were: the newer hostels (Valco Trust, Pentagon, Kampala Courts, the Ayido Valley flats) and modern
    blocks of four storeys and more. They wait for references.

Shots: `docs/screens/lh-v1/`, `docs/screens/ug-v2/`.
