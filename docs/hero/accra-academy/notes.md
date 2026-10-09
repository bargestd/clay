# Accra Academy, Bubuashie (M5 Track B, the next places)

The whole campus is hand-built in Blender by a script (`blender/landmarks/accra_academy.py`, site `accra-academy`), and
since 9 Oct the clock tower is part of it (it was `accra_academy_tower.py`). The registry clears every shipped
footprint on the campus (OSM way/339660117) and the generated compound walls inside it. `src/hero/areas/accraAcademy.ts`
only carries the building names for Fly-to.

## References (looked at only, nothing saved or traced)

- Commons, by Osy (CC BY-SA 3.0):
  - "Accra Academy Administration Block.jpg";
  - "Accra Academy campus.jpg";
  - "Accra Academy Science Resource Centre.JPG";
  - "Dining hall of Accra Academy.jpg";
  - "Nana Akuako Sarpong hall.jpg";
  - "K. G. Konuah hall of Accra Academy.jpg";
  - "S.S Sackey Block.jpg";
  - "Aglionby library of Accra Academy.jpg".
- Commons "South Gate- Main school entrance - panoramio.jpg" (Simon Ontoyin, CC BY-SA 3.0).
- The satellite, looked at only:
  - for each roof's colour, compared by eye with a plot of the footprints;
  - for the clock tower's place (at the K. G. Konuah Hall's west corner; the tower is in neither OSM nor Open
    Buildings) and the courtyard bust.
- OSM:
  - the campus and its 98 buildings;
  - the lawns, woods, the Astro pitch, the tennis courts and Interact Square (the parade square);
  - the service roads and paths (drawn by the road system);
  - 152 mapped trees.

## Built

- **Every building on its own ground.** The campus falls about 10 m from north-west to south-east. Each building is an
  object named `ground-b<k>-*`, so the runtime stands each on the lowest ground under it. The instanced windows and
  doors join the building whose box holds them, and the trees stand on the terrain (loader: Empties named `perch_*`).
- **The buildings:**
  - white walls, with the maroon base band on the newer red- and blue-roofed blocks;
  - dark-brown framed windows (instanced), and maroon doors along the verandas;
  - on 13 long classroom and dormitory blocks, a veranda along the side facing the middle of the campus, with columns,
    galleries and parapets on the upper floors, and breeze-block screens at their ends;
  - low sheet hip roofs with broad eaves and dark fascias, in brown-grey, red, or blue on the Nana Akuoko Sarpong Hall
    (with its black water tanks). The roofs are the union of hips over each plan's maximal rectangles, so L, T and U
    plans get their valleys.
- **The K. G. Konuah Hall:**
  - eight bays between white pilasters;
  - tall maroon double doors on a stepped plinth along both long sides;
  - clerestory windows under the eaves;
  - the crest over the middle of the east front;
  - breeze-block screens at both ends.
- **The clock tower** at the hall's west corner:
  - a plain white shaft with slit windows, its corners flaring under the eaves;
  - square clock faces with dot markers;
  - a copper-red skirt roof up to a white lantern with perforated screens;
  - a copper pyramid with a ball finial.
- **The grounds**, draped over the terrain:
  - the lawns and woods;
  - the Astro pitch with its markings, and the tennis courts;
  - the parade square with a flagstaff;
  - the roundabout's island with a monument;
  - the K. G. Konuah courtyard paved round a bust.
- **The perimeter wall:** white, with piers and coping. Its gates:
  - the main gate on Darko Kwame Close (rebuilt 9 Oct, below; the older Commons photograph showed blue sliding
    gates between white piers);
  - the east gate;
  - the north footpath gate.
- **The trees:** the 152 mapped ones and the woods filled at about 9 m (410 in all), as two canopy shapes.
- **Fly-to:** Accra Academy, the K. G. Konuah Hall and clock tower, the Dining Hall, the Nana Akuoko Sarpong Hall,
  the Science Resource Centre, the Computer Laboratory, the Canteen and the Administration Block.

## Added on 9 Oct (from the "Left" list)

- **The Science Resource Centre's stair tower:** at the right-hand end of the veranda front, standing proud. Its face
  has two panels of breeze blocks with horizontal slots laid like bricks; a strip of square blocks runs down its
  side; the maroon base; a small grey-green dome on top. From Commons "Accra Academy Science Resource Centre.JPG"
  (`aa-src.jpg`).
- **The Dining Hall:** an L, the hall (36 x 25 m) and its side wing, each under its own gable (they were hips). On the
  hall's gable end towards the middle of the campus: a lean-to of sheet along the eaves on slim posts, and broad steps.
  From Commons "Dining hall of Accra Academy.jpg" (`aa-dining.jpg`).
- **On the slope:** every building now stands on the mean ground under it, not the lowest. Its walls and plinth run
  4 m down, so the uphill sides are no longer buried. The Dining Hall's ground rises 4 m across its front and 9 m to
  the end of its wing; it now reads as a hall on a raised platform, as in the photograph. The loader's `mid*` ground
  groups (`src/render/landmarks.ts`) do this.

## Rebuilt on 9 Oct from Kobina's photos (the gateway, the gate with the avenue, the hall's front)

- **The main gateway** where Darko Kwame Close comes in from Dr. Busia High Street, square to the avenue:
  - two tall white pylons, battered at the foot and tapering;
  - on each, a brown pent ledge, a small white lantern of lattice screens and a brown pyramid cap;
  - between them a great round arch (14.6 m span, crown 8.3 m) with a brown archivolt on both faces and a soffit of
    terracotta tiles, the white attic above under a brown coping that curves up to the middle, and the crest as a gilt
    plaque (its lettering left out);
  - under the arch, two white gatehouses (maroon base, windows, a door at the back) and the black sliding gate;
  - hedges and white kerbs along the approach. The wall's opening was widened to take the pylons.
- **The avenue:** oil palms either side of the road from the gate up to the hall (38).
- **The K. G. Konuah Hall's front** (reworked the same evening from Kobina's marked-up aerial and his photo):
  - three sets of steps, white treads on white sides:
    - two steps along the doors;
    - a long landing, L2, the length of the front, which runs out about 10 m between the administration block and
      the block opposite;
    - a flight of six steps to a narrow landing, L1;
    - a second flight of nine down to the drop-off;
  - the landings are tan concrete; cheek walls step down beside the flights (rubble stone on the administration
    block's side, white on the other), and there is a planter at the administration block's end;
  - the drop-off in front: asphalt with a dashed white line;
  - behind the hall: a paved apron at the back doors, then two flights of four steps with a landing between, up to the
    higher ground and the building behind;
  - the hall's floor stands about 2.2 m over the drop-off: the hall, its tower and its steps go up together by
    0.5 m (`HALL_LIFT`);
  - the crest is on the front.
- **The clock tower,** now part of the campus model on the hall's ground and standing on its platform:
  - a slender shaft (3.2 m) with one slit on each face at three heights;
  - square dials under a low brown skirt roof;
  - a white lantern of lattice screens, a brown cornice, a low pyramid cap and a finial.
  - The separate model (`accra_academy_tower.py`) and its registry entry are gone.
- **The administration block** beside the tower stands on a terrace walled in rubble stone along its front and its
  end towards the hall, with a white coping. The mural on its gable is left out.
- Shots: `aa-gate.jpg`, `aa-gate-air.jpg`, `aa-hall-front.jpg`, `aa-hall-aerial.jpg`, `aa-hall-back.jpg`, `aa-air.jpg`.

## Left

- **Unverified:** which side of each block the veranda is on (taken as the side facing the middle of the campus),
  and which blocks have the maroon band.
- **Not paved:** the courtyard's exact shape, and the parade square's edges beyond OSM's outline.

Shots: `docs/screens/aa-v1/` (the gate, the hall and tower, the air).
