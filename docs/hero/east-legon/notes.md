# Street 5, other places: East Legon (M5 Track B)

East Legon, Shiashie and the Spintex end, east of the N4 and the University of Ghana. Specs are in
`src/hero/areas/eastLegon.ts` (area `east-legon`). The Signature, Gulf House and the towers by the Tetteh Quarshie
interchange are in the Airport North area.

Inventory: `inventory.json`, `inventory.md` here (`tools/hero/inventory.py east-legon --box=5.6230,-0.1780,5.6560,-0.1300
--min-h=7`): the 3,841 buildings of 7 m and more out of 24,986. East Legon is mostly villas and walled compounds, which
the procedural kernel draws well; the specs are the apartment towers, the hotel, the museum and the mall.

## References (looked at only, nothing saved or traced)

- Street View, Sept 2024 (Aug 2024 on Spintex Road); the panos are in each spec's comment.
- Commons:
  - "Despite Automobile Museum.jpg" (Juapa Home, CC0);
  - "A&C Mall- East Legon.jpg" (Jeremiahthegr8, CC BY 4.0);
  - "XGI, Ayawaso West (P1100113).jpg" (Matti Blume, CC BY-SA 2.0), a sculpted green glass tower near Shiashie, not
    yet matched to a footprint.
- Signs and brand colours are left out.

## Built

- **The Gallery** (Shiashie): four white apartment towers of nine to twelve storeys, with stacked balconies behind
  glass rails.
- **Oasis Park Residences:** white, with the balconies in projecting terracotta frames.
- **The block beside Clifton Place:** white apartments with balconies, under a brown tile hip roof.
- **Mensvic Grand Hotel:** tan render striped with terracotta bands, and round balconies on the corner.
- **Despite Automobile Museum:** glass behind close white fins, under a deep red band.
- **A&C Mall:** white blocks under hip roofs covered in solar panels.
- **The furniture store on Spintex Road:** a windowless panelled box (its brand red left out).

- **The "towers" of the first pass, found from other viewpoints** (9 Oct, from the "Left" list); none is a tower, so
  the height data ran far too high for all three:
  - **The office block on Boundary Road** (w1431912227; listed as "on Ange Hill Street"), Street View Sept 2024: about
    nine storeys, the west half grey-brown tile with punched windows, the east half blue glass.
  - **The block at 36 Garden Road by A&C Mall** (w1194104113 and its back, w1194104136; listed as "near the Despite
    museum"): five storeys, two of shops behind a dark band, three of charcoal flats with balconies.
  - **The unfinished frame off Spintex Road** behind the stacked containers (the "twin towers": Open Buildings found
    it twice): a bare concrete frame of about ten storeys.
  - Shots `el-boundary.jpg`, `el-garden.jpg`, `el-spintexframe.jpg`.

- **80 Spintex Road and Radford University College** (9 Oct, from the "Left" list):
  - **80 Spintex Road** (the GCB branch's building), Street View Aug 2024: seven storeys; wings in bands of blue glass
    and mauve cladding round a dark grey middle with square white-framed windows.
  - **Radford University College,** Lagos Avenue, from a visitor's photo sphere: about eight storeys of blue glass
    between tall orange piers, beside a white block of punched windows.
  - Shots `el-spintex80.jpg`, `el-radford.jpg`.

- **Accra STEM Academy, hand-built** (`blender/landmarks/stem_academy.py`, site `stem-academy`; 10 Oct) from Kobina's
  photos, where Street View has nothing. The architect's model and render show an earlier design and were not used.
  - **The classroom building** (OSM way/1492579168, an L with a chamfered corner and a notch between its end blocks):
    - four storeys in two double-loaded wings, under dark sheet roofs behind a white parapet, with a skylight strip over
      each wing's middle and a bridge across it at the stairs;
    - white walls with broad lemon-yellow pilasters, each window in a deep white box;
    - glazed stair towers of dark glass in the road front and the courtyard front;
    - at the south end of the west wing, two end blocks, each with a white frame on two slanted legs round stacked
      balconies with black railings over a yellow back wall.
  - **The corner block on the road:**
    - yellow walls with big black-framed windows;
    - a deep orange band round the top;
    - a loggia at the corner;
    - the orange "A" over the two-storey glazed entrance. The coloured drapes of the opening day are left out.
  - **The laboratory block** (way/1492579169, which OSM names "Asa Auditorium"):
    - three storeys of white under a broad low hipped roof, with grey piers at its corners;
    - on the courtyard end, the stair in orange bands with black railings, and round windows with deep orange rims;
    - on the long sides, a first-floor gallery behind black louvre screens over an arcade with orange walls and black
      V struts, and tall glazed strips framed in orange;
    - orange A-shaped piers on the side facing the classrooms.
  - **Round it:** the fence of white piers and black bars, the gravel, the red-earth courtyard, the flag.
  - **The ground:** the data falls about 3 m from the road front to the courtyard and the laboratory block, where the
    real site is graded. Each block stands on the mean ground under it and is lifted (the classrooms 1.3 m, to road
    level; the laboratory block 0.5 m), so the classroom building shows a plinth of about 2 m on its courtyard side.
  - **Placed from the satellite crop and OSM, not seen directly:** which wing each stair tower is in, the laboratory
    block's east end, the corner block's north side.
  - Shots: `docs/screens/el-v1/st-*.jpg`.

## Left (no clear view)

- **Knutsford University College:** its buildings are low (8 to 10 m) and stay procedural.
- **American House:** a three-storey mall (11 m), procedural.

Shots: `docs/screens/el-v1/`.
