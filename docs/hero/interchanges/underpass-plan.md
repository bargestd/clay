# Plan: East Legon to Spintex underpass (local metres, x east, y north)

I read this off the Google satellite at z20 (0.190 m per screenshot px, sat_03, sat_06, sat_07) and from Street View
rulers, in my own numbers. Nothing was traced. Accuracy is about ±1.5 m in plan unless marked otherwise.

```
            N (East Legon, Boundary Rd ~y 2270)
                      |
   (6972,2245) cutting starts (at grade) . . . two one-way roads + poster median
                      \
   (6950,2197)  pair merges into one 8.5 m 2-way road
                      |        stone-pitched cutting, about 16 m top-to-top
   (6942.2,2165.6) NW wing end      NE wing end (6951.1,2166.2)
   (6942.6,2158.6) NW +=========+ NE (6951.8,2159.2)      <- north headwall, 3.3 m sign
                   |  verge  ~7 m  bare double-truss billboard frame on verge
  ~~~~~~~~~~~~~~~~~|~~~~~~~~~~~~~~~~~~~~~~~~ WESTBOUND (to Accra), concrete, y ~2138.5..2151 at x 6950
  ~~~~~~~~~~~~~~~~~|~~~~~~~~~~~~~~~~~~~~~~~~
                   |  BOX 55.7 m x 8.5 m clear, ~3.9 m clear height, flat soffit, 2 lamp rows
   .  .  median  . |  .  dirt/grass ~12-13 m, y ~2125..2138.5 (solid, no light well)
  ~~~~~~~~~~~~~~~~~|~~~~~~~~~~~~~~~~~~~~~~~~ EASTBOUND (to Tema), asphalt, y ~2111..2125 at x 6950
  ~~~~~~~~~~~~~~~~~|~~~~~~~~~~~~~~~~~~~~~~~~
                   |  verge ~7 m, bare single-truss billboard frame
   (6946.7,2103.1) SW +=========+ SE (6955.9,2103.7)      <- south headwall, "2018", 3.3 m sign
   (6947.4,2096.1) SW wing end      SE wing end (6956.3,2096.7)
                      |   W: footway 2-2.5 m + shrubs | 8.5 m road | E: open drain ~1 m
                     /    curve, chevrons on the east side
   (6912,2030) cutting starts (at grade)
                    /
           S-W toward Spintex Road (~(6780,1740))

   Old 1965 tunnel (4.5 m clear, one-way southbound service lane):
     axis (6921,2101) -> (6923.5,2142.5), about 41 m long, 27 m west of the new box
```

## Box (single cell, buried)
- Axis: S face centre (6951.3, 2103.4) to N face centre (6947.2, 2158.9). Length 55.7 m, bearing 355.8°.
  - Along the axis: u = (-0.0737, 0.9973).
  - Across it: n = (0.9973, 0.0737), which points east.
- Outer corners (half-width 4.65 m): SW (6946.7, 2103.1), SE (6955.9, 2103.7), NW (6942.6, 2158.6),
  NE (6951.8, 2159.2).
- Clear (inner wall faces, half-width 4.25 m): SW (6947.1, 2103.1), SE (6955.5, 2103.7), NW (6943.0, 2158.6),
  NE (6951.4, 2159.2).
- Heights above the underpass road (taken as the portal road level; the box floor is about level):
  - soffit 3.9 m [estimated];
  - headwall band 3.9 to 5.15 m;
  - parapet 5.15 to 5.9 m;
  - motorway surface about 5.0 to 5.3 m [estimated].
- Wing walls in line with the outer wall lines, 7 m beyond each face [estimated]. Their tops fall from about 5.9 m
  at the face to about 1 m at the end. End points:
  - S-W (6947.4, 2096.1), S-E (6956.3, 2096.7);
  - N-W (6942.2, 2165.6), N-E (6951.1, 2166.2).
- North-west stair: up the embankment just west of the N-W wing wall, from about (6941, 2163) to (6938, 2156)
  [guessed position, sv_07].
- South-east electrical cabinet on the S-E wing wall face at about (6955.6, 2100) [estimated].

## Lamps (soffit, about 3.85 m up, 0.75 m in from each wall; spacing 6.5 m; rows offset half a bay) [estimated]
- West row (8): (6947.6,2106.1) (6947.1,2112.6) (6946.6,2119.1) (6946.2,2125.6) (6945.7,2132.1) (6945.2,2138.5)
  (6944.7,2145.0) (6944.2,2151.5)
- East row (8): (6954.3,2109.9) (6953.9,2116.4) (6953.4,2122.9) (6952.9,2129.3) (6952.4,2135.8) (6951.9,2142.3)
  (6951.5,2148.8) (6951.0,2155.3)
- The exact count and stagger are not confirmed. Two successive lamps in one row were read at about 6.9 m and
  14 m from the camera (sv_18).

## Approach centrelines and depth (road surface below original ground) [estimated]
- South:
  - Centreline: (6907,2025) 0 m; (6912,2030) 0 m (cutting starts); (6928,2046) about 2 m; (6936,2056) about 3 m;
    (6945,2069) about 3.5 m; (6950,2079) about 4 m; (6951,2088) about 4.5 m; S face (6951.3,2103.4) about 5 m.
  - The curve's centre is to the east; it sweeps from heading about 40° to 0°.
- North:
  - Centreline: N face (6947.2,2158.9) about 5 m; (6947,2175) about 4.5 m; (6947,2192) about 3.5 m; merge
    (6950,2197); then the pair runs to about (6961,2233) at 1.5 to 2 m and reaches (6972,2245) at 0 m.
  - Traffic keeps right. The southbound one-way (OSM 705654547, toward the tunnel) is the west road of the pair.
    The northbound one-way (OSM 120725687, out of the tunnel toward Boundary Rd to the NE) is the east road (sv_17:
    oncoming cars on the camera's left when looking SSW). The median between them, about 1.5 to 2 m and kerbed,
    ends at the merge.
- Slopes are stone-pitched at about 45 to 55°. Top width is about 16 m where the cut is 4 m deep. A 0.3 m concrete
  coping runs along the crest.

## Motorway over the box (at grade; OSM lines vs what I read)
Along the box axis at x ≈ 6950:

| Band | y from to | OSM centreline |
|---|---|---|
| south verge | 2103.4 to 2111 | |
| eastbound | 2111 to 2125 | 2116.7 (satellite centre about 2118) |
| median | 2125 to 2138.5 | |
| westbound | 2138.5 to 2151 | 2140.3 (satellite centre about 2144.7, so OSM is about 4 m south) |
| north verge | 2151 to 2158.9 | |

## OSM vs reality
- Tunnel 120725688: the S end (6951,2104) matches. The N end (6947,2163) sits about 4 m past the headwall (probably
  including the wing walls). Fine.
- Old tunnel 1352894214 (6922,2144) to (6921,2100): matches the satellite (6923.5,2142.5) to (6921,2101).
- North split point: OSM (6947,2175), real about (6950,2197).
- The game draws neither tunnel. The approaches stop at the motorway guard rails at grade.
