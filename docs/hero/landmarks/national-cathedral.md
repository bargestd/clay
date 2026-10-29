# The National Cathedral of Ghana

Built as designed (Adjaye Associates, 2018), not as it stands: the works stopped in 2022 at the piling. Kobina, 21 Oct
2026: "build ... National cathedral even though it's not finished. you can check it's intended site from google".
Script `blender/landmarks/national_cathedral.py`, site `national-cathedral` (`tools/hero/landmark_sites.py`), registry
entry in `tools/hero/landmark_registry.py`, poses `ncg-*`.

## Where it stands

OSM has the site as a construction area (way 1109043804): the strip between Castle Road and Jomo Kenyatta Road from the
Ridge roundabout to Haile Selassie Street, with the stretch of Gamel Abdul Nasser Avenue across it tagged construction.
The satellite (Esri, Google 2026) shows the strip cleared and the piling between Gamel Abdul Nasser Avenue and Haile
Selassie Street, its middle about 130 m south-east of Gamel Abdul Nasser Avenue along Castle Road.

The site plan Kobina sent shows the two cross streets that bound the cleared site (blocks broken on both sides of the
long roads, 1,417 px apart); they are 292 m apart in OSM, so the plan is 0.2061 m a pixel. Checks: the long roads, 652 px
apart on the plan, are 136 m apart in OSM (134 m on the plan's scale); a car on the drop-off is ~22 px (4.5 m). On that
scale the roof is 151 x 80 m, centred 125 m south-east of Gamel Abdul Nasser Avenue (the piling's middle: 128 to 131 m)
and 71 m north-east of Castle Road's centre line. The plan's top is north-east: the panels face Castle Road (the dusk
render looks across Castle Road and has the bell tower at the south-east end, as the plan does).

## What the model has

- The roof: thirteen bands across the site, one per panel. Each is a catenary from the south-west eave (the panels'
  tops, 26.5 m over the street) to its north-east corner (27.5 m at the ends, +1 m a band towards the middle; the
  middle band's corner ~7 m over the panels, the dusk render's highest peak), 11 m deep under the chord at the ends and
  shallower towards the middle, so the bands step up 2.2 m a tier at mid-depth. Glazed clerestories with white fins
  between the bands (lens-shaped, as the plan's shadows are). The seven middle bands are cut across their depth at the
  plan's staggered joints, each cell a 2 m scoop: the "ascending series of pitched roofs". Slats in two copper-browns;
  white fascias on every band's edge.
- The ends: the outer band is a porch, its front a white catenary fascia on raking legs at the corners, a timber soffit;
  the sanctuary's end wall under it is a screen of timber fins with doors at the foot.
- South-west side: thirteen dark stone panels (10.4 x 15.5 m, 1.2 m apart) on a white arched base (V struts, shallow
  arches), the sanctuary's glazing behind them; the stone plinth below (8 m), its north-western half a colonnade of
  brick-red piers before the glazed restaurant and events storey.
- North-east side: a three-storey wing of brick-red walls with glazed slots under the roof's edge (the dusk render shows
  its red end under the south-east porch), and a dark pergola along both plazas (the plan's dark band).
- Plazas at both ends at the plinth's height, oval pools (14 x 35 and 13 x 39 m, where the plan has them), curved
  amphitheatre steps (16 steps, 24 m run) down to a paved promenade.
- Bell tower on the south-east plaza (from the plan: 5 x 8 m): 52 m to the shaft's top, the belfry open through the long
  faces with a bell, a slot down the narrow faces, a 7 m cross.
- Gardens (draped on the ground): gravel, an oval of sand, two flower beds, lawns. The north-west one runs to the plan's
  edge (over the closed stretch of Gamel Abdul Nasser Avenue); the south-east one stops at Haile Selassie Street, which
  is open. Plants go to the game's vegetation (`blender/sites/national-cathedral-plants.json`, 123): the double rows of
  trees along Castle Road broken by the drop-off, palms by the drop-off and along Jomo Kenyatta Road, trees, palms and
  shrubs in the gardens. Vegetation pack 11,2 placed again for them.
- The registry clears every footprint in the construction area (27) and the generated compound walls in it.

## What differs from the design, or is guessed

- The renders do not agree with each other (they span the 2018 announcement and later video stills): the 2018 model
  and the landscape aerial sweep the roof up to a high north-east edge; the dusk elevation keeps it ~6 m over the
  panels; the aerial stills show deep stacked catenaries. The model follows the dusk elevation for heights and the
  aerial stills for the stacked look. The panels are dark (dusk render); in the day stills they read light grey.
- The north-east wing's height and the pergola are guessed (no render shows that side).
- The basement car park's ramp off Jomo Kenyatta Road, the drop-off lay-by on Castle Road, the crypt and the inside are
  left out.

## 22 Oct 2026, Kobina's corrections

- "a protruding long thing ... which shouldn't be there": the plaza's coping ran the podium's whole length, past the top
  step at both ends, so it stood out over the flights. It now stops at the top steps (the flights have their cheeks).
- "the material used for the 2 brown areas ... should be wood ... the same wood you used for the inside of the canoes":
  the porches' soffit and the end walls' fins and lintels are finish `wood` now: the props kit's timber scan (layer 5 of
  `public/textures/props_*.ktx2`, the canoes' insides), tinted to the soffit's and the fins' browns, with its grain in
  relief on the landmarks. See the worklog for the finish.

## Numbers

12,334 triangles, 675 KB. Parity (`tools/hero/landmark_parity.mjs`): the same as the old loader but for the lawn's
vertices (finish 14, which the reference loader predates).
