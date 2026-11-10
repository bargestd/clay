# Flowerpot Interchange: plan sketch (local metres, x east, y north)

These numbers were read off Google satellite (0.374 m/px, scale bar measured) and checked against the OSM bridge
nodes. Nothing was traced. Tags: [m] measured, [e] estimated, [g] guessed.

## Centrelines

The **viaduct median** (the line between the two decks) runs through these points:

```
south grade start   (7437, 1497)  z≈0     [e]   walled earth ramps begin
south abutment      (7435, 1580)  z≈5.5   [e]   viaduct on piers begins (OSM bridge end y 1582)
                    (7440, 1650)
Palace Mall rbt     (7445, 1676)  z≈7.5   [m plan / g height]   deck over roundabout centre (7448, 1670)
                    (7441, 1722)
                    (7420, 1785)
Spintex Rd          (7400, 1852)  z≈7.5   [m / g]   signalised crossroads under the deck
                    (7372, 1930)
motorway-ramp gore  (7336, 2022)  z≈8     [m / g]   NB diverge at (7343, 2022)
                    (7300, 2125)
N1 crossing         (7273, 2205)  z≈9.5-10 [m / g]  N1 median about (7275, 2225); span about 40-50 m [e]
Shiashie merge      (7255, 2262)
north bend          (7258, 2295)   curve to the NE, radius about 60 m [e]
north landing       (7285, 2340)  z≈0     [m / g]   onto Boundary Rd (ENE)
```

Per-carriageway centrelines are about ±6.5 m either side of the median [m]. OSM nodes:
- **SB (west):** 7282,2346 → 7257,2320 → 7247,2290 → 7251,2241 → 7264,2206 → 7283,2158 → 7302,2104 → 7363,1926 →
  7392,1849 → 7435,1723 → 7439,1676 → 7429,1582.
- **NB (east):** 7440,1582 → 7451,1677 → 7447,1722 → 7431,1781 → 7390,1892 → 7351,2001 → 7343,2022 → 7282,2205 →
  7262,2263 → 7259,2281 → 7262,2299 → 7277,2325 → 7289,2335.

## Deck extents (cross-section)

Out to out 26 m: SB deck 13 m (west) and NB deck 13 m (east), with a median barrier on the joint [m].

```
   W  |par|<-- SB 3 x 3.5 m + shoulders -->|NJ|<-- NB 3 x 3.5 m + shoulders -->|par|  E
      |1.1|                                |1.0|                                |1.1|
       \__/  wing ~2.2 m   flat soffit ~8.5 m   \/   flat soffit ~8.5 m   wing ~2.2 m \__/
              (sloped)        depth ~1.7 m                                   (sloped)
                 O  column dia ~1.6 m under SB centre     O  column under NB centre (~13 m apart)
```

## Ramps

- **N1 ramp (NB → N1 eastbound).**
  - Gore (7343, 2022) → (7333, 2068) → (7322, 2114). Elevated part about 80 m, falling to grade [e].
  - → (7312, 2151) → (7307, 2173) → curve (7309, 2192) → (7316, 2206) → (7329, 2219) → merge (7352, 2232) at grade on
    fill with a retaining wall on the N1 side [OSM nodes; heights e].
  - Width about 6-7 m, one lane.
- **Shiashie ramp (Boundary Rd west → SB deck).**
  - (7147, 2306) → (7177, 2313) → (7207, 2315) → (7228, 2301) → (7234, 2287) → meets the SB deck about (7239, 2292).
  - The lane merges by (7251, 2241).
  - Elevated over most of its length [g]. 1-2 lanes, about 8 m [e].

## Piers (estimated layout; not measured one by one)

- **Bents.** Two columns each, at the carriageway centrelines (median ± 6.5 m).
- **Bent spacing.** About 25-30 m along the median [g], from the south abutment (7435, 1580) to the north landing.
  That is about 27 bents.
  - Suggested chainages from the south abutment: 0 (abutment), 28, 56, 84 ... up to about 600 m (just south of the
    N1).
  - Then the long N1 span: piers on the verges at about (7290, 2180) and (7262, 2245) [e].
  - Then about 3-4 more bents round the north bend to the landing.
- **Palace Mall roundabout.** Bents stand inside the roundabout island (46 m across) in the gravel rings; the A-frame
  sculpture S1 is at the island centre (7448, 1670) between the two column rows.
- **Spintex Rd.** Bents on both sides of the road. Spintex passes between bents (span over Spintex about 30 m [g]).

## Ground roads

- **Frontage roads.**
  - West: OSM 637854684. (7283, 2132) → (7304, 2072) → (7333, 1985) → (7359, 1900) → (7374, 1866), then on south past
    Palace Mall.
  - East: OSM 763505654. (7406, 1874) → (7380, 1947) → (7344, 2054) → (7323, 2144).
  - Each about 7-10 m wide [m], just outside the deck edges, with a 2 m palisade fence between road and under-deck.
- **Spintex Rd** at y≈1850-1868: dual carriageway, signals.
- **Palace Mall roundabout:**
  - ring centre (7448, 1670), island diameter about 46 m, circulating about 10 m [m];
  - east arm, dual with palms, towards (7537, 1677) ("Flower Pot Junction" place);
  - west arm into Palace Mall.
- **N1:**
  - eastbound OSM 1436994471 ... (7216, 2205) (7297, 2232) (7392, 2265);
  - westbound OSM 390798096 ... (7397, 2289) (7347, 2271) (7289, 2251).
- **South frontage roads** continue past the walled ramps to y≈1490.

## Ornament positions

| Item | Where |
|---|---|
| S1 green A-frame with gold pods | (7448, 1670), roundabout centre |
| S2 green "flower pot" bowl on a 3-step plinth, plus the plaque | under the deck, Palace Mall zone, about y 1680-1720 [g] |
| Zone A painted columns | bents inside the roundabout island, about y 1655-1690 |
| Zone B painted columns, walkway with concrete pot stools and benches | between the column rows, about y 1690-1845 |
| Zone C painted wax-print caps | same stretch, seen from both frontage roads |
| W1 low "POST NO BILL / DON'T LITTER" wall | along the west frontage road's west side, about x 7400-7425, y 1690-1840, curving into the roundabout NW quadrant |
| W2 landscape mural | east boundary wall of the east frontage road, south approach about x 7465, y 1500-1650, possibly further north |
| Black-star medallion half-island | NW corner of the Spintex junction, about (7385, 1865) [e] |
| LED totem (probably an advert) | SW corner of the Spintex junction, about (7378, 1838) [g] |
