# Street 2: the landmarks (M5 Track B)

Hand-built models of the landmarks in `docs/landmarks.md`, on High and Ultra (`?m5=1`), in place of the shipped
footprints. The Airport City towers came with their street (`docs/hero/airport-city/`).

## How they are made

- **Sites:** `tools/hero/landmark_sites.py <id>` writes `blender/sites/<id>.json`: the OSM buildings, parts and areas
  within a radius, in metres from the landmark's anchor (`public/data/v1/landmarks.json`), and the shipped footprints
  around it. Every model is drawn on these outlines, so it sits exactly where OSM has it.
- **Models:** one Blender script per landmark, `blender/landmarks/<id>.py`, run headless
  (`/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/<id>.py`), with the
  helpers in `blender/lib/accra.py`. Output: `public/data/v1/landmarks/<id>.glb` (generated data, git-ignored; rerun the
  scripts to rebuild). Material names carry the look: `op_<finish>_<rrggbb>[_r%][_m%][_w%]` for opaque surfaces,
  `gl_<rrggbb>_<refl%>[_rooms]` for glass. Objects named `drape_*` follow the terrain (pools, pitches, paving).
- **Registry:** `tools/hero/landmark_registry.py` (run from `pipeline/` with `uv run`) writes `src/hero/landmarks.gen.ts`:
  each model, its anchor, bounds, the shipped footprints it replaces (any that overlaps its OSM outlines by more than a
  third, or stands inside a `clear` area), and optionally where its ground level is sampled (`ground`) and where
  generated compound walls are left out (`nowalls`, open forecourts).
- **Runtime:** `src/render/landmarks.ts` loads a model when the camera comes within the streaming radius and turns its
  materials into the authored-building attributes (`src/render/heroMaterial.ts`, double-sided variants). Objects named
  `ground-<group>-*` stay rigid but stand on the lowest ground under their group instead of the anchor's. The workers
  leave out the replaced footprints and the walls in `noWalls` rectangles (`src/gen/walls.ts` `cut`).
- **Shots:** poses `lm-*` in `tools/hero/make_poses.py`; `node tools/m5shots.mjs --out=lm-v1 --posefile=tools/hero/poses.json
  --poses=lm-...`. Sheet: `docs/screens/hero-landmarks-v1-sheet.jpg`.

## References

Looked at only, nothing saved or traced: Wikimedia Commons photos (author and licence below), and the Google satellite
view for roofs and plan where no photo shows them. Signage and lettering are left out (the signage task decides).

| Landmark | Commons photos looked at |
|---|---|
| Black Star Square, Gate, Independence Arch | "The Independence Arch.jpg" (Bambiwa, CC BY 4.0); "Independence Square, Korle-Klottey (IMG 20230201 124359 1).jpg" (Matti Blume, CC BY-SA 4.0); "Ghanas 50th Independence Anniversary national parade.jpg" (CC BY 2.0); "Ghana 54th 2011 Pic003 B004.jpg" and "Ghana 54th Pic001 B003.jpg" (Ben Sutherland, CC BY 2.0); "Black stars square.jpg" (Youssefbhy, CC BY-SA 4.0); "Black Star Gate, Accra.jpg" (Celestinesucess, CC BY-SA 4.0); "The independence square of Ghana.jpg" (Shannon Kwabi, CC BY-SA 4.0); "Outside view of Independence Square, Accra, Ghana.jpg" (Ijon, CC BY-SA 4.0); "Independence Square, Ghana.JPG" (J3Lda77, CC BY-SA 3.0); "Independence Square, Korle-Klottey (IMG 20230201 120939).jpg" (Matti Blume, CC BY-SA 4.0) |
| National Theatre | "National Theater of Ghana - Accra.jpg" (Amuzujoe, CC BY-SA 4.0); "National Theatre of Ghana 20060826.jpg" (Guido Sohne, CC BY-SA 2.0); "Ghana National Theater (21927550006).jpg" (David Stanley, CC BY 2.0); "A drone footage of Accra central, Ghana.jpg" (Amanor kwaku, CC BY-SA 4.0) |
| Kwame Nkrumah Mausoleum | "Kwame Nkrumah Memorial Park & Mausoleum.jpg" and "... 3.jpg" (Fquasie, CC BY-SA 4.0); "Kwame Nkrumah mausoleum - panoramio.jpg" (Simon Ontoyin, CC BY-SA 3.0) |
| Jamestown Lighthouse | "Jamestown Lighthouse (Accra, Ghana 2017).jpg" (Dan Sloan, CC BY-SA 2.0) |
| Osu Castle | "Osu Castle (also known as Fort Christiansborg or Christiansborg Castle) in Accra, Ghana.jpg" (Twi inaccr, CC0); "Accra Christiansborg Castle (Osu Castle).jpg" (Danieljatuat, CC BY-SA 4.0); "Christiansborg Castle (also known as Osu Castle) 2 (cropped).jpg" (Owula kpakpo, CC BY-SA 4.0) |
| Accra Sports Stadium | "Ohene Djan Sports Stadium, Accra.jpg" (Celestinesucess, CC BY-SA 4.0); "Accra Sports Stadium, Ghana.jpg" (Fanti Salms, CC BY-SA 4.0) |
| Kotoka Terminal 3 | "Kotoka Int. Airport T3.jpg" (Enock4seth, CC BY-SA 4.0); "Jan 2019 Kotoka Airport Terminal 3.jpg" (Sm105, CC BY-SA 4.0) |
| World Trade Centre Accra | "World Trade Center, Accra.jpg" and "... 2.jpg" (Fquasie, CC BY-SA 4.0) |
| The Octagon | "The Octagon - Ghana.jpg" (Fquasie, CC BY-SA 4.0); "Octagon Ghana.jpg" (Amuzujoe, CC BY-SA 4.0); "The Octagon, Accra .jpg" (Enock4seth, CC BY-SA 4.0) |
| Balme Library | "Balme Library of University of Ghana, Accra, Ghana.jpg" (Rjruiziii, CC BY-SA 3.0); "The Balme Library, Legon 2.jpg" (Enock4seth, CC BY-SA 3.0) |

## Per landmark

- **Black Star Square** (`black_star_square.py`, site `black-star-gate`): the gate (piers, columns, entablature, attic,
  bronze rings, black star) and, rebuilt at Kobina's request (8 Oct, second pass, `docs/screens/lm-v2/`):
  - the **Independence Arch**: three parallel tan ribs (one ellipse, 16.3 m half-span, crown ~33 m from the front photo
    scaled by the 50.7 m deck) rising from two solid sloping legs through the upper deck and the roof; the upper deck
    cantilevered past the legs, closed towards the land (two rows of small square windows, a glazed loggia), open towards
    the square (cream back wall, the central VIP box and the east box, balustrade); the deep roof slab with masts; the
    lower stand on square piers with maroon tiers and the emblem; the steel tripod with its ring carrying the black star.
    The "BLACK STAR SQUARE" lettering on the roof fascia is left to the signage task.
  - the eight **grandstands** (third pass, on Kobina's side and back photo; the satellite shows the same valley line
    on all eight): concrete tiers raked from the parade ground (1.2 m) up to a cantilevered ochre back box (the back
    gallery) on posts and triangular fins, open underneath on raking beams; a butterfly roof (back edge 10.5 m, valley
    8.9 m, front edge 10.8 m, cantilevered over the front rows) carried along its valley by columns whose heads flare
    into haunches (the arcade seen from the front, "Ghana 54th 2011 Pic003 B004.jpg") and at each end by a **V-fork
    frame**: two leaning legs meeting under the coat of arms, the roof's V on top, rounded soffits; haunched ribs under
    the roof. The forks and the fascias are painted red over gold over green, the black star in the middle of the front
    fascia. Cross-section scaled from the photo by the 15.3 m footprint depth (`FORK`, `RIB` in the script).
  The parade ground is cleared of footprints detected in it (event tents). The arch and the stands are `ground-<group>-*`
  objects: rigid, on the lowest ground under each group (the square slopes about a metre from the gate).
- **National Theatre** (`national_theatre.py`): granite podium, three white flared hulls on short legs rising to the fly
  tower, from the OSM parts.
- **Nkrumah Mausoleum** (`nkrumah_mausoleum.py`): flared corner legs, arched openings, the statue, the moat and the
  reflecting pool draped on the terrain (both were detected as buildings; cleared).
- **Jamestown Lighthouse** (`jamestown_lighthouse.py`): banded tower, gallery, lantern, keeper's house with shutters.
- **Osu Castle** (`osu_castle.py`): crenellated fort with sparse arched windows, the keep, the turret.
- **Accra Sports Stadium** (`sports_stadium.py`): the horseshoe bowl on OSM's outline, yellow lower and red upper tiers
  with blue blocks, the covered main stand on the west, floodlights, a striped pitch with markings and goals, a grass
  surround. The model's ground is the pitch's (registry `ground`). **Waiting:** at 31.25 m the terrain spreads the
  stands' embankments over the pitch (14.3 m at the pitch, 18-21 m under the east stands), which buries the lower east
  seating and ramps the draped grass. A fix is proposed in `pipeline/accra_pipeline/terrain.py` (`flatten_stadiums`:
  pitches inside stadiums flat at the 10th percentile, 6 stadiums, 108 cells), reviewed by the terrain session; it needs
  your yes before `run terrain` and `pack terrain` (shared data).
- **Kotoka Terminal 3** (`kotoka_t3.py`; rebuilt 22 Oct 2026 from Kobina's pictures, see `kotoka-t3.md`: what follows is the
  first version): the 375 m pier (service level, glazed gate level, curved roof with a skylight),
  the processor behind the forecourt, the two halls north and south, the steel-and-glass forecourt canopy on splayed
  columns over a departures deck, six fixed links with rotundas and telescopic bridges, the two arched walkway canopies.
  Aprons B and C are cleared of footprints (parked aircraft and bare concrete were detected as buildings). **Open:** the
  departures road (OSM way 626883875, a bridge) is drawn by the roads layer at about 1 m, because nothing crosses it;
  it should be at the departures level (~6 m). Roads upgrade task.
- **World Trade Centre** (`world_trade_centre.py`): the banded slab with its teal glass cylinder, crown and mast on the
  brick podium with arched windows; the annex with pediment bays, three-storey arched windows, colonnades, horizontal
  windows and a recessed top floor.
- **The Octagon** (`octagon.py`): a U of office floors round a courtyard open to the south, on a podium of shops behind
  a colonnade and a band of louvres; the chamfered north-west and north-east corners are faceted bays of ribbon glazing
  between white pylons rising past the roof; the west front (Independence Avenue) a grid of dark glass in silver frames;
  the other faces a white grid of punched windows (flat quads, to keep the model under 1 MB). Twelve storeys, 40 m to
  the parapet, from the photos (OSM: 30 m). Signage left out.
- **Balme Library** (`balme_library.py`): the ranges round the courts under broad-eaved terracotta hip roofs, the
  timber-boarded end wings, the entrance range with its arched doorway and steps, the central block and the stepped
  clock tower. The forecourt's generated compound wall is left out (`nowalls`).

## Cost

Each model is one or two draw calls (opaque, glass), 0.8-1.0 MB of glTF, loaded only near the camera. Shots at the
landmarks: 54-157 draws, 0.4-1.9 M triangles (1080p, M3 Pro).

## Street 5: the city's other landmarks (9 Oct)

- **Ghana National Mosque** (Kawukudi, Kanda; `blender/landmarks/national_mosque.py`): the Ottoman-style mosque.
  - The prayer hall has sandstone walls with two tiers of paired arched windows behind lattice, under striped beige and
    red-brown arches.
  - A central dome sits on a drum of windows, with four half-domes, four corner domes and small domes along the side
    galleries.
  - Four pencil minarets, about 55 m, each with two balconies, stand at the hall's corners.
  - The courtyard on the west is ringed by arcades on marble columns, every bay under its own small dome, with a
    fountain in the middle. The OSM relation's inner ring is the courtyard.
  - References: Commons "Ghana National Mosque 2.jpg" (daSupremo) and "Architecture National Mosque Kanda, Accra
    Ghana.jpg" (Warmglow), both CC BY-SA 4.0; the satellite.
- **Jubilee House** (Flagstaff House; `blender/landmarks/jubilee_house.py`), on the Golden Stool, with its compound.
  Rebuilt on 9 Oct from four photos Kobina sent (the front from the main gate, the entrance canopy, a corner tower over
  the wing, an aerial from behind). They show four towers, not two:
  - **Four corner towers under one roof**, about 45 m square at the top:
    - each tower's two outer faces sweep out in a concave curve, meeting in a ridge at the corner: the sides about
      14 m at the podium, the fronts and backs about 7 m. The entrance photo shows nearly flat fronts, and the corner
      photo's ridge leans a little to the side;
    - the faces towards the slots between the towers are maroon and straight;
    - the slot at the front is 11 m wide (the OSM outline's notch), the slots at the sides and back 4 to 6 m;
    - the front towers are narrower than the back ones, as the photos show.
  - **The lattice:** cream ribs every 1.6 m on each face as it is at the top, a fan of ribs in the sweep from the top
    of the corner, slim golden members between them, golden rails every 1.2 m.
  - **The front slot:** two boxes of glass one above the other with a dark band between, the terrace open above under an
    arch. The narrow slots are glazed deep inside.
  - **The podium:** mint-green panels with a white band at the top (the sweeps land on it), the entrance of dark glass
    under a white cantilevered canopy (just over the podium, at about 7.5 m) on four columns banded in brown. At the back, a porte-cochère with glazed roofs
    sloping up to the podium.
  - **The roof:** a white space frame with light panels and a solid white edge, floating on slim columns, its ends
    sweeping up; a flag.
  - **The office wings** (the OSM outline beyond the podium): two storeys over grass berms, maroon walls between cream
    columns, a band of windows, a cream fascia and mint-green roofs floating out over them round the light wells.
  - **The compound** (drawn by the model, the ground draped over the terrain in triangles of at most 8 m):
    - the forecourt in beige paving with the red band, broken by the ring road;
    - the formal lawns (OSM landuse=grass inside the ring road) with rows of trees and small pavilions;
    - the dual-carriageway ring road with its four roundabouts;
    - the front wall on Independence Avenue: a low white plinth, black railings in a key pattern, white piers with
      lanterns, emblem panels;
    - the main gate with two closed sliding leaves;
    - the two gatehouses with their leaning cream frames (the Open Buildings footprints on either side of the gate);
    - rows of flags behind the wall.
  - **The registry** (`landmark_registry.py`) drops the footprints the model draws itself: the 7,400 m² block detected
    on the forecourt, the gatehouses, and those at the back. Its `nowalls` boxes keep generated compound walls off the
    grounds.
  - OSM's "Flagstaff House" points sit about 400 m off, east of Liberation Road. Google's satellite is blacked out
    over the compound; Bing's aerial (Maxar) was looked at for the layout.
  - References:
    - Kobina's four photos (9 Oct; looked at only, not kept in the repository);
    - Commons "Golden Jubilee House.jpg" (Jessica Gardner, CC BY 2.0);
    - Commons "The Golden Jubilee House.jpg" (James Cridland, CC BY 2.0);
    - Commons "Jubilee House.jpg" (Amuzujoe, CC BY-SA 4.0).
  - Poses `lm-jubilee-gate`, `-entrance`, `-wing` and `-back` match the four photos. Shots: `docs/screens/lm-v5/`.
- **The Bank Square**, the Bank of Ghana's head office (`blender/landmarks/bank_square.py`, Adjaye Associates, 2024),
  on its OSM outlines:
  - **The Tower** (about 100 m, 22 floors) and **the Urban Block** (nine storeys) share one facade: a deep grid of
    warm beige precast piers that taper from the wall to a narrow face, a projecting spandrel at every floor, tall
    windows set back between them, and a lantern crown of taller openings with a lit back wall.
  - **The ground floors** stand back behind the piers as colonnades.
  - **Around them:** the east block of six storeys in thin fins; the flat-roofed pavilions on slim columns (the
    entrance pavilion towards the north-east road with a round oculus, and the canopy over the south court); a solar
    canopy over the Urban Block; the site wall of ribbed precast.
  - **The registry** clears the sheds the Open Buildings data detected on the site during the works.
  - References: Commons "DJI 0062-Enhanced-NR.jpg" (Peoplelikeme2000, CC BY-SA 4.0); the Daily Graphic's photo of
    18 Nov 2024; Wikipedia "The Bank Square".
  - Shots: `docs/screens/lm-v5/lm-banksq-*`.
- **SU Tower** (`blender/landmarks/su_tower.py`, Boogertman + Partners): see `docs/hero/circle/notes.md`.
- **The Ministries district** (`src/hero/areas/ministries.ts`), as specs:
  - Job 600: the 152 m slab of twelve storeys with three glazed stair towers on its front, teal at the ends and blue in
    the middle; the coat of arms is left out. Commons "Ghana Job 600.jpg" (Fkoku, CC BY-SA 4.0).
  - The Accra International Conference Centre: stepped blocks of salmon render with porticoes. Commons "Accra
    International Conference Center, Accra.jpg" (Fkoku, CC BY-SA 4.0).
  - Kempinski Hotel Gold Coast City: cream stone with glass bays and timber louvres. Commons "Kempinski Hotel in
    Accra.jpg" (daSupremo, CC BY-SA 4.0).
  - The Galleria box beside the Kempinski, from the satellite only; low confidence.
- **Movenpick Ambassador Hotel** (`independenceAve.ts`): street 3 had it as an unnamed sand slab. It is now the bent
  cream slab with brown pilasters and the round balcony tower at the bend. Commons "Mövenpick Ambassador Hotel
  Accra.jpg" (Friedmut Abel, CC BY-SA 4.0).
- **Central Accra** (`src/hero/areas/cbd.ts`):
  - the Bank of Ghana tower, with full-height white fins and beige ends, and its annex of stone and glass block. Commons
    "Bank of Ghana High Street.jpg" (Natsubee, CC BY-SA 3.0).
  - Holy Trinity Cathedral: sandstone rubble walls with lancets under steep green-grey roofs, drawn by the kernel over
    the authored walls; OSM maps the nave and tower as building parts. Commons "Anglican Holy Trinity Cathedral
    Accra.jpg" (Guido Sohne, CC BY-SA 2.0).
- **The Supreme Court of Ghana** (`blender/landmarks/supreme_court.py`) and **the Law Courts Complex**
  (`blender/landmarks/law_courts.py`): see `docs/hero/courts/notes.md`.
- **Accra STEM Academy** (`blender/landmarks/stem_academy.py`): see `docs/hero/east-legon/notes.md`.
