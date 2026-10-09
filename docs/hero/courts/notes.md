# The Supreme Court and the Law Courts Complex, Accra (M5 Track B, the next places)

Kobina asked for the Supreme Court and the High Court complexes (9 Oct 2026). Both are hand-built in Blender:
- the Supreme Court of Ghana with the Judicial Service blocks behind it: `blender/landmarks/supreme_court.py`, site
  `supreme-court`;
- the Law Courts Complex, where the High Court's divisions sit: `blender/landmarks/law_courts.py`, site `law-courts`.

The inventory of the district is `docs/hero/courts/inventory.{json,md}` (`tools/hero/inventory.py courts`).

## References (looked at only, nothing saved or traced)

- Commons, the Supreme Court:
  - "Supreme Court of Ghana.jpg" (Guido Sohne, CC BY-SA 2.0): the elevated view from the south-west, used for the
    sections;
  - "Ghana Supreme Court Accra.jpg" (Flickr upload, CC BY 2.0);
  - "Supreme Court of Ghana 01.jpg" (Amuzujoe, CC BY-SA 4.0);
  - "The supreme court of Ghana 1.jpg" (Shahadusadik, CC BY-SA 4.0);
  - "Supreme Court, Accra (IMG 20230201 140723 1).jpg" (Matti Blume, CC BY-SA 2.0+ / GFDL);
  - "Palace of Justice, Accra, Ghana.JPG" (Rjruiziii, CC BY-SA 3.0);
  - "Courts (3106530378).jpg" (Francisco Anzola, CC BY 2.0).
- Commons, the Law Courts Complex: "Law Courts Complex Ghana.jpg" (Amuzujoe, CC BY-SA 4.0).
- Street View (Sept 2024), looked at only:
  - Prof. Atta Mills High Street, for the Supreme Court's east portico and its fence, and the Law Courts' south
    wing, annex and fence;
  - Liberia Avenue, for the Law Courts' east front, its portal and the gatehouse.
- The satellite, looked at only, for the plan of the roofs (the Supreme Court's three hipped blocks, the two entrance
  bays and their towers; the Law Courts' courts, drum, skylit hall and the car park's blue shades).
- OSM:
  - the Supreme Court (way/1211246299), the Judicial Service blocks (relation/4007661), the covered way between them
    (way/1211246300), the garden's lawns, paths and memorial;
  - the Law Courts (relation/8448044, with its two courts), the annex (way/888719649), the gatehouse (way/888719650).

## Built

- **The Supreme Court of Ghana** (`sc-*` shots in `docs/screens/sc-v1/`):
  - **The building:** 119 m along the south front, in seven parts:
    - three blocks under hipped roofs of clay tile, joined by two entrance bays, with an end pavilion at each end;
    - every block stands on a base storey with small windows and a red-brown plinth band;
    - above that, a giant order of Ionic columns (a single column near each end, six pairs between) in front of a loggia
      two storeys high, with glazed doors below and windows above;
    - the east and west blocks end at the entablature under their roofs;
    - the middle block carries a balustraded terrace and a top floor set back behind it.
  - **The entrance bays:**
    - red steps up to a door behind an iron grille;
    - a round-arched recess with a window, a balcony rail and the coat of arms in the lunette;
    - Ionic pilasters and a pediment;
    - behind each bay, a square tower carrying an open lantern (corner piers, a column on each side, balustrades) under
      a pyramid roof with a finial.
  - **The end pavilions:** flat roofs behind balustrades; on the end faces, a portico of two columns between broad piers
    under a pediment (Street View on the High Street).
  - **Behind it:** the long Judicial Service block (a pediment with the arms on its east end) and the administration
    block, both three storeys under hipped roofs, joined by a covered way. A covered walkway runs from the main
    entrance over the road between them (way/1211246300, which OSM files at layer -1).
  - **The garden:**
    - two lawns edged with hedges either side of the red path;
    - the memorial in the middle on a stepped plinth, in a flower bed;
    - the flag;
    - the east lawn with its curved hedge and shrubs;
    - trees in the car parks.
  - **The fence:** white piers and black spear-topped railings on a stone base along the south road, with the main
    gate opposite the main entrance (its railed leaves swung open), and on a white base along the High Street with the
    car gate.
  - The coat of arms is drawn simplified (a gilt cartouche, the shield and its cross, the supporters, the star), and
    no lettering.
- **The Law Courts Complex** (`lc-*` shots in `docs/screens/lc-v1/`):
  - **The block:** seven storeys of cream render round two courts, on its own axes (about 10 degrees off north):
    - paired windows between pilasters;
    - a cornice and a parapet over low hipped roofs.
  - **The corner pavilions:** every outer corner notched, with a tall glazed strip down each face. On the east front's
    two corners the parapet sweeps up into a horn either side of the notch. The west corners are plain on Street View.
  - **The east front, on the car park:**
    - glazed curtain walls either side of the entrance;
    - the entrance a tall portal: deep piers, a lintel with the coat of arms, slender golden columns rising to it;
    - the portal stands over a glazed atrium and a canopy, with steps up to the doors.
  - **The west side:** the drum (five storeys banded with glass), the skylit hall behind it, and the car park's blue
    shades along the drive. Open Buildings took four of the shades for buildings; the registry drops them.
  - **The courts:** terracotta paving, planters and palms.
  - **Around it:**
    - the annex on the High Street with its breeze-block screens;
    - the gatehouse on Liberia Avenue under its canopy;
    - the guard house at the south-west gate;
    - the fence of white piers and arched black railings;
    - the row of palms along the High Street;
    - the acacias on the Liberia Avenue verge.

## Left

- The older court buildings south of the Supreme Court's garden: the Labour and Land Courts, the Commercial Court, and
  the Circuit and Family Courts. They are still procedural (white, hipped, as OSM tags them).
- The Supreme Court's back (north) faces and the courts' inner faces are from the plan only, with no photographs.
