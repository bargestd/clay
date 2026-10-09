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

- **Number One Oxford Street** (hand-built):
  - about sixteen storeys of white balcony slabs over a glazed podium;
  - every floor's slab edges stand out by a different amount on each side, so the corners zig-zag;
  - glass balustrades, a set-back top floor under a grey louvred crown, solar panels and a mast.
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
