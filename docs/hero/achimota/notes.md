# The next places: Achimota School (M5 Track B)

The 1927 campus north of the Achimota Forest. Specs are in `src/hero/areas/achimota.ts` (area `achimota`).

Inventory: `inventory.json`, `inventory.md` here (`tools/hero/inventory.py achimota --box=5.6100,-0.2400,5.6350,-0.2150
--min-h=7`): 1,402 buildings of 7 m and more round Achimota town. The town itself has no towers; its tallest
buildings are churches, still procedural. The school lies just east of that box (OSM area w452670362).

## Built

- **All 58 OSM buildings of the school**, in its style:
  - white walls under dark grey tile hip roofs, the kernel drawing the roofs over the plans, the courtyard houses
    included;
  - storeys from the height data.
- **Searchable in Fly-to:** Aggrey Chapel, the two Assembly Halls, and the houses (Aggrey, Livingstone, Lugard,
  Clark, Slessor, Macarthy).
- References: Commons "ACHIMOTA.jpg" and "ACHIMOTA SCHOOL.jpg" (Kandymotownie, 2009: the administration block),
  "Aggrey Chapel.jpg" (Kandymotownie, public domain).

- **The administration block, hand-built** (`blender/landmarks/achimota_admin.py`, site `achimota-admin`; 9 Oct, from
  the "Left" list):
  - **Which footprint:** way/146922939, a 61 m U open to the north. The satellite places the tower and the entrance
    about a third of the way from the west end, over the rear stair wing. OSM's path to it is drawn some 6 m further
    east; the model draws its own forecourt and tiled path on the entrance's axis.
  - **The block:**
    - white, the ground floor an arcade of round arches with a loggia behind;
    - the middle three storeys and the wings two;
    - tall windows in dark green frames over every arch;
    - broad-eaved hips of dark slate, with a teal cupola on the middle ridge.
  - **The entrance:** a wider arch under the carved cartouche, steps down to the paved forecourt (Commons "Founders'
    Day.jpg") and hedges either side.
  - **The clock tower:** a square shaft with quoins and string courses, a window on every floor, a cornice, the clock
    stage with a dial on each face, a flared eave, and the bell-shaped slate spire up to a railed platform and a rod.
  - **The registry** takes out the generated walls round the old plot (they crossed the forecourt and the path).
  - Shots: `docs/screens/ach-v1/ach-admin*.jpg`.

## Left

- The steps up to the block: in the photograph it stands on a terrace above the lawn, but here the ground is level.
- Achimota Mall, and the Achimota Hospital site.

Shots: `docs/screens/ach-v1/`.
