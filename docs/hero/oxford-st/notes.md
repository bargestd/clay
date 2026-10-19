# Street 5, other places: Oxford Street, Osu (M5 Track B)

Oxford Street (OSM: Oxford Street; Cantonments Road), from Danquah Circle south through Osu. Specs are in
`src/hero/areas/oxfordSt.ts` (area `oxford-st`). Number One Oxford Street is hand-built in Blender
(`blender/landmarks/number_one_oxford.py`).

Inventory: `inventory.json` and `inventory.md` here (`tools/hero/inventory.py oxford-st --road="Oxford Street"
--buffer=90`): 766 buildings. Most of the street is two to four storeys of shops behind stalls; a few towers stand out.

## References (looked at only, nothing saved or traced)

Street View on Oxford Street and at Danquah Circle, Aug 2024 (the panos are in each spec's comment); the satellite for
plans and roofs. Signs, billboards and brand colours are left out.

## Built

- **Number One Oxford Street** (hand-built; rebuilt 18 Oct 2026 from Kobina's two pictures, the hotel's own exterior
  photo and Street View, after "looks ok but not like the original"):
  - the first model had sixteen storeys with every slab staggered round all four sides; the real tower has twelve
    storeys of 3.42 m over a 11.1 m base (main roof 52.1 m, crown 58.1 m), from slab angles at known distances in five
    Street View panoramas (Danquah Circle 5.56727,-0.18074; Ring Road 5.56669,-0.18062; the gate 5.56637,-0.18106;
    13th Lane 5.56673,-0.18206 and 5.56682,-0.18223; 14 Oxford Street 5.56555,-0.18115; all Aug 2024);
  - its plan was fitted to the silhouette's bearings in those panoramas (eleven edges, 0.1 deg rms): 39.9 x 20.1 m on
    bearing 100.2, about 2 to 4 m smaller each way than the OSM outline, which was traced on the leaning satellite;
  - the long faces (north, south) are plain: continuous balconies, frameless glass balustrades, curtained glazing
    between white piers. Only the short faces step: one-storey white boxes on alternate storeys (east 1, 3, 5, 7, 9,
    10; west 0, 2, 4, 6, 8, 10), standing out 4.2 m east and 2.7 m west, each half balcony and half room, the east
    ones overhanging the south corner and the west ones the north; the corner each leaves free carries a small balcony,
    so the corners zig-zag; open roof frames on the top storey at both ends;
  - the crown (grey cladding, a window band, louvres, solar panels) triangulated from three panoramas: 17.7 x 12.4 m,
    its north face on the glazing line; the lattice mast at its south-east; a water tank;
  - the base: on the east a frosted green glass box cantilevered over the entrance; on the west a glazed podium with
    the pool deck and five curtained cabanas;
  - the curtained glazing is drawn as an opaque glossy surface (finish `glassy`, now read by the landmark worker too):
    by day the curtains make it read pale, not dark. The night LED strips round the boxes are left out (Kobina).
  - 19 Oct, Kobina: the cantilevers alternate direction storey by storey (his picture 1 numbered 1 to 13 with arrows):
    the odd storeys (the glass box, then 1, 3, 5, 7, 9 and the roof frame) stand out east and west as 5 m trays, with
    the end bays of the long faces closed by white walls on the trays' side line and shallow balconies between; the
    even storeys (0 to 10) stand out north and south as deep slabs the length of each long face, white side walls at
    their ends, and are set back at the ends behind a terrace on the tray below.
  - 19 Oct, later, Kobina: the north and south cantilevers are the same depth as the east and west ones, and covered
    like them, not open balconies. Now every storey above the first is a covered 5 m tray, east-west on the odd
    storeys and north-south on the even ones, each set back where the other kind stands out; the core between is
    29.6 x 10.3 m. The crown, mast and tank moved onto the narrower core.
  - Then (Kobina, after seeing 5 m and a 15 m test) the north and south trays are 7.5 m deep (`NSDEP`).
  - 19 Oct, the glazing (Kobina: "make them transparent with a tiny green tint like all transparent glass"): the
    balustrades, the glass box over the entrance and the windows are clear glass with a light green tint, drawn
    see-through (a new landmark material, `A.clear` / `cg_`). Behind each window, 0.2 m in, sheer white curtains drawn
    to the sides (a quarter closed, a few open, as in his pictures), and 0.4 m in the room (the glass shader's
    interiors, as the model has no rooms to see into). The glass box shows a lounge (floor, back wall, low seats). The two earlier versions (ends only;
    every odd storey out on all four sides) were wrong. Checked by laying the game's own screenshot on his picture
    through a camera fitted to seven corners (13 px rms; the photo is a cropped marketing shot) and on Street View from
    Danquah Circle, 13th Lane and Ring Road.
  - still not like the real one: the glazing is one flat tone (no curtain folds, no reflections); no balcony furniture;
    the boxes' order on the west face was read from one panorama and may be off by a storey in places.
- **14 Oxford Street** (the banks below, Penta Hotel above): about eleven storeys of aqua-green glass folded into three
  prismatic bays. The OSM outline carries the folds, and the generator splits runs at sharp corners, so they come out
  as built. Below is a podium of clear glass.
- **Oxford Street Mall:**
  - three storeys of pale grey panels round a curved corner, with a glazed entrance tower;
  - a bare concrete frame of six more storeys going up behind it, which explains the height data's 63 m.
- **37 Oxford Street** (First Atlantic Bank): seven storeys of stone spandrels and dark ribbon glazing round a rounded
  corner.
- **Urbano Hotel and the Hemingway block** (one footprint): the north half terracotta with louvred panels over a band of
  glass, the south half grey with punched windows.
- **The block at Danquah Circle:** seven storeys behind billboards, with a bare top storey.
- **Piccadilly Casino:** peach render under a tile hip roof.
- **Mark Cofie House:** silver panels and blue-green glass.

## Left

- The two- and three-storey shops along the rest of the street, still procedural.
- La Maison's plot, behind a hoarding in Aug 2024.
- The buildings set back from the street.
