# The next places: La and Labadi (M5 Track B)

The beach hotels and La Road. Specs are in `src/hero/areas/laLabadi.ts` (area `la-labadi`).

Inventory: `inventory.json`, `inventory.md` here (`tools/hero/inventory.py la-labadi --box=5.5500,-0.1700,5.5760,-0.1330
--min-h=7`): 632 buildings of 7 m and more. La town is mostly one- and two-storey houses and compounds, which the
procedural kernel draws.

## References (looked at only, nothing saved or traced)

- Street View, Aug 2024; the panos are in each spec's comment.
- Commons:
  - "La-Palm Royal Beach Hotel 01.jpg" to "04.jpg" (daSupremo, CC BY-SA 4.0);
  - "Labadi Beach Hotel - panoramio.jpg" (seppotuomas, CC BY-SA 3.0);
  - "Labadi Beach Hotel pool 2015.jpg" (Mina Legend, CC BY 2.0).

## Built

- **La-Palm Royal Beach Hotel:** white render under terracotta tile hip roofs, drawn by the kernel over its whole
  plan.
- **Labadi Beach Hotel:** three white blocks under dark brown tile roofs.
- **La Beach Towers:** two bare concrete towers going up, of about sixteen and fourteen storeys.
- **Artists Alliance Gallery (Omanye House):** maroon render with a dark parapet. Its low hip roofs are left out,
  because a hip over its irregular outline overhangs the street.

- **La-Palm Royal Beach Hotel's gate, hand-built** (`blender/landmarks/la_palm_gate.py`, 9 Oct, from the "Left"
  list), from Commons "La-Palm Royal Beach Hotel 02.jpg" and "03.jpg":
  - **The towers:** two square white towers either side of the drive, where OSM traced them round their pent roofs.
    Each has a terracotta pent near the top, a small white lantern with openings, a second small pent, and a pointed
    bronze spire with a finial.
  - **The wing walls:** on each tower's outer side, a white wall whose terracotta-capped top sweeps down to the fence,
    with planters at their feet. The hotel's name on them is left out.
  - **The fence:** along La Road, on the car parks' edges: white piers on a white base, with panels of terracotta
    lattice blocks.
  - **In front:** six flagpoles a side, the flags as plain colours; the planted island; the lift gate.
  - The hotel itself stays the spec (white under terracotta hips).
  - Shots: `lp-gate.jpg`, `lp-gate-air.jpg`.

- **Zenith University College** on the Lagoon Bypass (9 Oct, from the "Left" list), Street View Aug 2024: five storeys
  of concrete painted pale green, deep floor bands over ribbons of windows, a mast on the roof. Shot `la-zenith.jpg`.

## Left

- **La General Hospital:** being rebuilt. OSM now maps the new building (w1474529185, 106 x 62 m), but Street View
  (Aug 2024) shows only the walled site, so it stays procedural until there is a picture.
- **No view yet:** the Regimanuel Gray block.

Shots: `docs/screens/la-v1/`.
