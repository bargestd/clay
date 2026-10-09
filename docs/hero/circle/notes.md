# The next places: Kwame Nkrumah Circle, Adabraka, Asylum Down, North Ridge (M5 Track B)

Specs are in `src/hero/areas/circle.ts` (area `circle`). SU Tower and The Bank Square (the new Bank of Ghana head
office) are hand-built (`blender/landmarks/su_tower.py`, `bank_square.py`).

Inventory: `inventory.json`, `inventory.md` here (`tools/hero/inventory.py circle --box=5.5560,-0.2250,5.5790,-0.2000
--min-h=7`): 2,057 buildings of 7 m and more.

## References (looked at only, nothing saved or traced)

- Street View, Sept 2024; the panos are in each spec's comment.
- Commons:
  - "Kwame Nkrumah Circle, Accra, Ghana 3.jpg" (Oluniyi Ajao, CC BY-SA 2.0);
  - "Wesley Towers front view.jpg" (Joseph Baah, CC BY-SA 4.0);
  - "Holy Spirit Cathedral Accra 01.jpg" (Adoscam, CC0);
  - "DJI 0062-Enhanced-NR.jpg" (Peoplelikeme2000, CC BY-SA 4.0), The Bank Square.
- SU Tower: the architect's case study in Crown Publications' "Lighting in Design" ("Reflecting a modern Accra",
  10 June 2019, Boogertman + Partners' photos).
- Signs, murals and brand colours are left out.

## Built

- **SU Tower** (hand-built): eleven office floors of dark glass in mixed blue and teal shades over a glazed ground
  floor. On the corner facing the Castle Road junction, a recessed strip of clear glass rises the full height between
  two dark frames. From the third floor down, the frames curve out across both faces to the ground, with strips of
  warm light along them. Kobina pointed out the missing slanted parts; the spec version could not draw them.
- **Ridge Hospital** (the Greater Accra Regional Hospital, rebuilt 2018), added at Kobina's request:
  - the long main block on Castle Road, its first and second floors in staggered planks of timber-look panels in tans,
    browns and greys with long staggered windows (a 6 m mosaic);
  - the ground floor set back behind white columns, and the top floor of blue glass;
  - the floating white roof frame over the west end is left out, because as a canopy it covered the whole block;
  - its older buildings round the site keep the procedural look;
  - references: Commons "Ridge Hospital Accra.jpg", "Ridge Hospital Ghana.jpg" (Amuzujoe), "Greater Accra Regional
    Hospital.jpg" (Fquasie), "The greater Accra regional hospital in Ghana.jpg" (Sir Amugi), all CC BY-SA 4.0.
- **GCB Towers:** tan tile bands with telecom masts on the roof.
- **Trust Towers:** blue-green glass between brown piers, on a glazed podium.
- **Wesley Towers:** ochre bands with strips of blue glass over a yellow base.
- **Holy Spirit Cathedral, hand-built with its bell tower** (`blender/landmarks/holy_spirit.py`, 9 Oct, from the "Left"
  list); it replaces the spec, which drew a gabled box. Street View on Barnes Avenue (Sept 2024) and the Commons photo
  show:
  - **The east front:** a frontispiece 17.5 m high with rounded shoulders and a cross in relief, and in its middle the
    pointed oval window with white tracery, between two tall channels of slotted breeze blocks. Below the window a band
    of breeze blocks, a canopy and the main door. Either side, the lower east walls.
  - **The bell tower:** in the notch at the north-east corner of OSM's plan, set back behind the front. A slender square
    shaft, 5 m across and 30 m to the cap, with grooves of small openings down each face. On top, a louvred belfry with
    three openings a face, a projecting cap and a tall cross. The statue and a side door are at its foot.
  - **The rest:**
    - the nave and transepts under flat roofs behind parapets (OSM `roof:shape=flat`; the satellite's grey-green
      roofs with skylights);
    - the walls in bays between pilasters, each with a tall breeze-block panel over coloured glass;
    - the round chapel on the south side near the east end (the satellite);
    - the white breeze-block fence along Barnes Avenue and Castle Road.
  - **The registry** drops an Open Buildings ghost (18 m) at the south transept's end, where the satellite has trees.
  - Shots: `hs-front.jpg`, `hs-junction.jpg`, `hs-air.jpg`.
- **The mast tower off Cruickshank Road:** fourteen storeys, a glass face between panelled sides.
- **Height data that was wrong** (Street View shows them low):
  - the block south of the mast tower: 86 m in the data, drawn as four storeys;
  - the white block on Cruickshank Road: 71 m in the data, drawn as seven.

- **Premium Place and Advantage Place** (9 Oct, from the "Left" list; Street View from the other side of the trees):
  - **Premium Place,** King Tackie Avenue: about twelve storeys of blue glass between grey stone fins that rise past
    the roof.
  - **Advantage Place,** Mayor Road (Sept 2024): about twelve storeys of sand-coloured stone with a convex front, a blue
    ribbon window on every floor, over a double-height glazed lobby.
  - The height data's 57 to 60 m runs high for both (as elsewhere in Ridge).
  - Shots `circ-premium.jpg`, `circ-advantage.jpg`.

- **Heritage Tower and Africa Trade House** behind the World Trade Centre (9 Oct, from the "Left" list). These are
  the two footprints the height data put at 88 m; both are about 57 m by the published lists.
  - **Heritage Tower** (UBA Ghana's head office; OSM's "UBA", tagged a hut), from Street View on Cruickshank Road
    (Sept 2024):
    - a white podium of six storeys in ribbons of blue-green glass, on brown square columns;
    - a slimmer tower stepping back above it, to sixteen storeys.
  - **Africa Trade House** (the AfCFTA Secretariat since 2020, built as the Export Trade House of GEXIM and the Export
    Promotion Authority; OSM names it for the authority):
    - fifteen storeys;
    - blue glass in bands on the rounded front towards Cruickshank Road (the footprint's facets);
    - the rest a dark grey block in ribbons of windows.
  - Shots `circ-heritage.jpg`, `circ-tradehouse.jpg`.

## Left

- The rest of Adabraka and Asylum Down (two- to five-storey blocks, still procedural).

Shots: `docs/screens/circ-v1/`.
