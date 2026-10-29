# Mövenpick Ambassador Hotel

Batch 2 of the landmark builds (22 Oct 2026, "other buildings"). The hotel on Independence Avenue in Ridge, on the site
of the 1957 Ambassador Hotel: `blender/landmarks/movenpick.py` (site `movenpick`, anchor local (1918, -6120)). It
replaces OSM way 169866119 (the bent slab, which `src/hero/areas/independenceAve.ts` drew as spec `w169866119`) and way
175996663 (the two-storey podium that OSM names the hotel). Cedi House next door (way 155291679) is not part of it.

## References

Looked at only:

- Commons "Mövenpick Ambassador Hotel Accra.jpg" (Friedmut Abel, 1 Feb 2015, CC BY-SA 4.0), from the pool garden: the
  round tower of balconies, both wings, the crown, the glazed lower floors.
- Commons "Mövenpick Ambassador Hotel Accra Ghana.jpg" (Amuzujoe, 13 Mar 2022, CC BY-SA 4.0), from beside Cedi House:
  the entrance side of the bend, the glazed bay in brown frames, the crown's louvre panels.
- Commons "Ambassador Hotel Accra.jpg" (Zoomgh, 14 Mar 2017, CC BY-SA 4.0): the long view of the south-east wing's
  entrance face, used to count columns, bays and storeys.
- Commons "A drone footage of Accra central, Ghana.jpg" (Amanor kwaku, 24 Feb 2018, CC BY-SA 4.0): the whole slab from
  the south, the stair strip in the south end.
- Street View at the main gate on Independence Avenue (Sept 2024), from the north-east car park (Mar 2016), and a
  visitor's photosphere on a round-tower balcony (Apr 2019).
- The satellite (Google and Esri, 2026), with OSM's outlines and the imagery's lean measured (below).

## Sizes, and how they were read

- **Plan.** OSM's south-west lines are the wings' pool-side faces. Google's roof at ~36 m stands 6 m west and 8.3 m
  north of the base (measured on the south end, whose base matches OSM); with that lean a 20 m deep slab on OSM's lines
  fits both wings' roofs. OSM's north-east line of the north-west wing is 24 to 26 m out: that strip is the podium. The
  south-east wing is 70.5 m along its pool face, the north-west wing ~53 m.
- **The drum.** The crown's ring, read off the imagery at 11 points and fitted with an ellipse: centre (1.34, -23.06)
  in site metres, 42.9 x 27.0 m, its long axis along 140 deg (the wings' mean direction). The bend is concave to the
  pool and convex to the entrance; the drum bulges ~3 m into the pool side as the round tower and ~4 m out on the
  entrance side as the glazed bay. From the north-east the crown's north-west half hides behind the wing's parapet, as
  in Zoomgh's photo.
- **Heights** (storey counts and proportions in the pool view and Zoomgh's view): ground floor 4.6 m, first floor 4.6 m,
  eight room storeys of 3.3 m (the top one 3.9 m), roof 36.2 m, parapet 37.4 m, the crown 35.0 to 39.8 m.

## What the model has

- **The wings:** cream render, window columns 3.3 to 3.6 m apart. In the middle of each long face, bays of two French
  windows with black railings between brown pilasters, which run from the first floor to an orange-brown cornice under
  the top storey; plain columns at the ends (the entrance face of the south-east wing: 2 plain, 6 bays, 2 plain). The
  lowest room storey has shorter windows and no railings. Both wing ends have a glazed stair strip in the middle. The
  ground and first floors glazed (one mullion an opening) under a cream cornice, where the podium does not cover them.
- **The round tower** on the pool side: seven curved balconies with thick orange-brown slab edges and see-through steel
  rails, glass behind in three bays between two cream piers, framed by cream strips at both ends; under them an orange
  fascia, the first floor glazed, the ground floor recessed 2.5 m behind two columns.
- **The entrance side of the drum:** one window column, the glazed bay (~18 m, brown spandrels at every floor, broad
  brown frames dividing it narrow, wide, narrow), one window column and blank wall; the lobby's glass below, under the
  porte-cochère.
- **The crown:** a ring of bronze panels 4.8 m tall round the whole ellipse, overhanging the walls by 0.6 m, two dark
  louvre panels on the entrance side; plant on the roof inside it. The lettering is left out.
- **Roofs:** photovoltaic rows on the north-west wing, a plant enclosure and a darker membrane at the south end, lift
  motor rooms by the drum, a stair and lift tower at the north-west end.
- **The podium** on OSM's outline: 8 m with a 1 m parapet, glazed ground floor and windows above in 3.6 m bays, the
  ballroom's roof raised to 11.2 m, a strip of rooflights, a lantern.
- **The porte-cochère** from the satellite: 23.6 x 10.1 m, a deep fascia in two tiers, 6.5 m clear, six square columns,
  over a glazed lobby box (OSM's entrance box).
- **Planting** (`blender/sites/movenpick-plants.json`, 72 plants, read off Google's 2026 imagery): the ring of coconut
  palms round the round lawn east of the pool, palms along the pool deck, in front of the round tower and in the grove
  south of the pool; small trees along the lawn north of the pool; the forecourt garden's palms and shrubs; the row of
  trees along the north-east boundary towards Cedi House; trees by the car parks.
- **A Ghana flag** at the entrance (`public/data/v1/landmarks/movenpick.flags.json`); the other flags there are not in
  the game's flag set and are left out.

## Guessed

- The storey heights (from proportions, not measured); the ground floor of the round tower and the first-floor levels.
- The exact run of the drum's entrance face: it follows the crown's ellipse; the photos show it about where the model has
  it, the bay's facets drawn as a curve.
- The podium's facades (only seen behind trees and the porte-cochère) and its roof blocks' heights; the north-west
  wing's end face (not seen: drawn like the south end).
- The low glazed canopy south-west of the north-west wing (an Open Buildings footprint, ob@1865.2,-6125.8) is left to
  the game.

## Numbers

16,457 triangles, GLB 884 KB, drawn as the landmark system's three meshes (opaque, glass, clear). Not yet measured in
the game (not registered when written).
