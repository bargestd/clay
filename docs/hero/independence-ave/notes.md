# Street 3: Independence Avenue, the Octagon to the 37 junction (M5 Track B)

Street 3 runs from the Octagon to the University of Ghana: Independence Avenue north-east to the 37 junction, Liberation
Road and the Tetteh Quarshie Interchange (authored with Airport City), then J.J. Rawlings Avenue (N4) north to the
university's gate and Legon Road into the campus to the Balme Library. This file covers Independence Avenue.

Inventory and map: `inventory.json`, `inventory.md`, `map.png` here (`tools/hero/inventory.py independence-ave
--road="Independence Avenue" --buffer=110 --clip=5.5495,-0.2060,5.5905,-0.1790`): 696 buildings, 51 of 15 m and more,
119 of 8-15 m.

## How

The distinctive buildings are hand-built in Blender like the landmarks (`blender/landmarks/<id>.py`, sites from
`tools/hero/landmark_sites.py` with an explicit anchor, registered in `tools/hero/landmark_registry.py`); the ordinary
ones will be authored specs (`src/hero/areas/independenceAve.ts`). Every named building goes into the Fly-to search
(`tools/hero/name_index.py` -> `src/hero/names.gen.ts`, group "Building").

## References (looked at only, nothing saved or traced)

| Building | Looked at |
|---|---|
| CalBank head office (way/902213083) | Commons "CalBank Head Office.jpg" (Gradexx911, CC BY-SA 4.0); "North Ridge, Korle-Klottey (P1090870).jpg" (Matti Blume, CC BY-SA 4.0); Street View at the entrance (Sept 2018) and from Independence Ave (Aug 2024) |
| Ecobank Ghana head office (way/1306326896) | Commons "Ecobank Ghana Limited - Head Office.jpg", "... - 2.jpg" (Fquasie, CC BY-SA 4.0); "New Ecobank Ghana Head Office in Accra.jpg" (Fkoku, CC BY-SA 4.0) |
| Standard Chartered head office (way/766565426) | Commons "Standard Chartered Bank Headquarters Accra 01.jpg" to "05.jpg" (Owula kpakpo, CC BY-SA 4.0); "Charter-night.jpg" (Kallulu, CC BY-SA 4.0) |
| Accra Ghana Temple (way/295287636) | Commons "The Church of Jesus Christ of Latter-day Saints Ghana.jpg" (Amuzujoe, CC BY-SA 4.0); "Accra Temple - panoramio.jpg" (Nate N., CC BY-SA 3.0) |

## Built

- **CalBank head office** (`calbank_hq.py`): a three-storey podium wrapped in white bands that undulate over the glass;
  the tower, eleven glazed floors of blue glass, carries on each face the **Nsaa** adinkra in deep gold bands (Kobina,
  8 Oct, with a Street View close-up): two full-width bands bound the middle square and its two verticals; the corner
  squares are closed by their outer edges and their top and bottom bands, but their inner edges stop halfway (open
  hooks), where the louvred slots of the top gap (up to the white top floors) and the bottom gap end. On the side faces
  (north-north-east, south-south-west) the corner squares are filled with gold up to the hook lines. Positions
  measured on Street View from Independence Ave (5.56398,-0.19455 h294, Aug 2024); the face (31 m) is about as wide as
  the glazing is tall, so the tower is about 60 m to its roof frame (Open Buildings: 76 m). Two white floors on top.
- **Ecobank Ghana head office** (`ecobank_hq.py`): the round tower of the OSM plan, its east half to 66 m behind close
  vertical silver fins, its west half to 60 m in dark horizontal bands, a silver spine where they meet and a mast; the
  bronze band over a dark glass ground floor round the whole plan; the bronze drum (five storeys, curved bands).
- **Standard Chartered head office** (`stanchart_hq.py`): a fifteen-storey tower of pale green-grey glass in a square
  grid with grey floor bands, between two seven-storey wings standing forward of it, wrapped in a white diamond
  lattice over their glass.
- **Accra Ghana Temple** (`accra_temple.py`): the granite block with slim dark windows, the front pavilion with its
  arched window, the four-stage spire with slots, the gold sphere and statue (about 39 m).

## Specs (src/hero/areas/independenceAve.ts)

South end: Accra City Hotel, Ministry of Roads and Highways, GCB Bank head office, ADB House, the sand slab west of the
National Theatre, Accra Metropolitan Assembly. Ridge: MTN House, GNAT Heights (rounded west end), Zenith Bank head
office, the beige slab behind it, the red-framed block, CalBank's car park, the white and blue block by MTN, Republic
Bank head office, the curved tile block on Castle Rd, the four-storey courtyard block between Castle Rd and Gamel Abdul
Nasser Ave (Open Buildings' 36 m is wrong), the new finned building at 57 Independence Ave (crane up in Aug 2024) and
its gatehouse, the cream hip-roofed blocks beside it, the insurance company's open-deck block by GNAT, the Latter-day
Saints chapel by the Temple. Most from Street View on Independence Ave (Aug/Sept 2024); the avenue's trees hide much
of the frontage, so several come from side roads (Castle Rd, Gamel Abdul Nasser Ave).

Kanda to 37: the 1970s government estate flats (four-storey slabs, access galleries on the long sides, blank end
walls), Adinkra Heights (white blocks of twelve and eight storeys, balcony parapets green, yellow and orange by floor),
the 37 Military Hospital blocks on Liberation Rd (grey-blue metal cladding, curved roofs; Street View Mar 2016), the
cream apartment blocks south of 37 (half hidden, low confidence), and Christ the King Parish hand-built
(`blender/landmarks/christ_the_king.py`: the hall under a ribbed gable roof and the free-standing pylon with its
cross-shaped head; Commons "Christ the King Parish in Accra.jpg", Fkoku, CC BY-SA 4.0).

Left procedural for now (no clear view): the College of Physicians and Surgeons, the Netherlands Embassy (behind trees
at the Kanda end), a few North Ridge villas.

## Roads: the Ako Adjei (Kanda) interchange

Three tiers: Ring Road on the ground, the roundabout one level up, the Independence Avenue flyover on top. OSM tags
only the roundabout arcs over Ring Road as bridges, so the elevation solver kept the rest of the ring on the ground
under the flyover and the ring went up and down. Fixed in `pipeline/accra_pipeline/roads.py` (8 Oct): a roundabout with
any bridge arc is lifted whole as one flat deck (one absolute height), the slip roads ramp up to it, and a deck over a
lower deck clears it. Three roundabouts in the city were lifted. Shots `docs/screens/kanda-v1/`.

Next: Kanda to the 37 junction, then Liberation Road is done (Airport City), then J.J. Rawlings Ave (N4) to Legon.
