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
- **Holy Spirit Cathedral:** grey render with tall windows under a pitched roof.
- **The mast tower off Cruickshank Road:** fourteen storeys, a glass face between panelled sides.
- **Height data that was wrong** (Street View shows them low):
  - the block south of the mast tower: 86 m in the data, drawn as four storeys;
  - the white block on Cruickshank Road: 71 m in the data, drawn as seven.

## Left

- **UBA and the Export Promotion Authority behind the World Trade Center:** 88 m in the height data, with no view.
  They may be the Heritage Tower complex, so they are left as they are.
- **Behind trees:** Premium Place and Advantage Place.
- The rest of Adabraka and Asylum Down (two- to five-storey blocks, still procedural).
- **The Holy Spirit Cathedral bell tower:** it needs its own footprint.

Shots: `docs/screens/circ-v1/`.
