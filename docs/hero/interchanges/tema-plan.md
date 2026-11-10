# Tema Motorway Interchange: plan sketch (local metres, x east, y north)

Read off the Esri image of 2025-02-25 (`sat_07`, `sat_08`, `sat_09`–`sat_14` and the `ov_sat_*` overlays with the
10/50/100 m local grid) and Street View. Nothing here is traced. Positions are ±3 m for things at ground level and
±5 m for elevated ones (the image leans slightly). Elevations are relative to local ground and estimated.

```
                         N2 (Ashaiman / Akosombo Rd)
                                  |  |
                       y 8715 ----+  +---- N ramp foot (deck = ground)
                                  |  |     RE-wall embankment, both sides, ~285 m, curving NNE->N
           NW frontage /          |  |          \ NE frontage + Aflao Rd arm
                      /           |  |           \
      y 8438 ======== N ABUTMENT [mural bent] ==== (deck end, about 10 m up)
                 W leg o====== N PORTAL beam y 8392 ======o E leg      (legs x 22727 / 22773)
   ---- W cutting ===|[W PORTAL x 22665]  ~~~~ box 188 m ~~~~  [E PORTAL skewed]|=== E cutting (NE) ----
   N1 from Accra      at-grade X of links on the tunnel roof, signals              N1 / Aflao Rd
                 W leg o====== S PORTAL beam y 8339 ======o E leg      (legs x 22736 / 22780)
      y 8297 ======== S ABUTMENT [ship / flags mural] == (deck end, about 10 m up)
                                  |  |
                                  |  |     RE-wall embankment, ~310 m, bearing ~340 deg
                       y 7990 ----+  +---- S ramp foot
                                  |  |
                          Harbour Road (to Tema port)
```

## A. Flyover (tier +1)

**Median centreline** (the line between the two decks; each carriageway centre sits about 6 m either side):

| Station | x, y | Deck level above ground | What is there |
|---|---|---|---|
| S foot | 22888, 7990 | 0 | RE ramp begins (the walls start at 0) |
| | 22862, 8060 | ~2.2 | RE |
| | 22843, 8105 | ~3.5 | RE (sv_01 stands at ground 22865,8105, east of the ramp) |
| | 22815, 8175 | ~6 | RE |
| | 22789, 8238 | ~8.5 | RE (deck pano sv_02 at 22783,8238 on the SB deck) |
| S abutment | 22760, 8297 | ~10 | deck end and expansion joint; column bent with mural; RE end face behind |
| S portal | 22755, 8339 | ~11 | Π frame; beam ⟂ deck from x 22736 to 22781 |
| crest | 22751, 8365 | ~11 | (deck pano sv_05 at 22750,8364) |
| N portal | 22749, 8392 | ~11 | Π frame; beam from x 22726 to 22773 |
| N abutment | 22748, 8438 | ~10 | deck end; column bent, blue mural |
| | 22754, 8504 | ~6.5 | RE (deck pano sv_16 at 22749,8504) |
| | 22770, 8580 | ~4 | RE, curving right |
| | 22800, 8660 | ~1.5 | RE |
| N foot | 22825, 8718 | 0 | joins the N2 |

- Deck out to out: about 24 m. Per carriageway: 0.4 parapet + 2.5 shoulder + 2 × 3.5 lanes + 0.75 shoulder +
  barrier/kerb. Median: about 2 m on the RE ramps (kerbed, with a W-beam); on the steel part, twin barriers with a
  0.5–1.5 m gap between the two decks.
- Steel part: y 8297 → 8438. Spans about 42 / 53 / 46 m. 2 portal frames + 2 abutments. No other supports.
- RE ramps: the walls follow the deck edges down to the ground at each foot. There are no piers on the ramps.

**Portal frame** (both alike): beam top under the girders at about 8.5–9 m; beam about 3 m deep, so the soffit is
about 6 m clear above the road. Legs rectangular, about 2.7 × 3.5 m. Rounded inside knees, R about 2 m. Overall
about 45–47 m.

**Abutment bent**: 5–6 columns about 1.3 m wide, spread across the full deck width (~24 m); cap beam about 1.5 m deep
at about 7–8 m.

## B. Tunnel and cuttings (tier -1, N1)

**Box** (cut and cover, 2 cells × 3 lanes, central wall):
- Centreline: W portal (22665, 8356) → (22760, 8368) → E portal (22852, 8385). Length about 188 m.
- Outer edges:
  - W portal: y 8338 (S) to 8374 (N), straight N–S face at x 22665.
  - E portal: skewed face from (22857, 8367) on the S wall to (22846, 8402) on the N wall.
- Cells: EB (south) cell centre at about y 8347 at the W portal; WB (north) cell centre at about y 8365.
  Each about 14–15 m clear, about 5.5–6 m high.
- Roof plus surfacing about 1.5–2 m, so the junction surface is about 7.5–8 m above the motorway road.

**West cutting** (retained both sides, about 36 m wall to wall):
- Main line from about (22410, 8340) (depth 0) to the W portal (22665, 8356) (depth about 7.5 m).
- EB carriageway along y ≈ 8343, WB along y ≈ 8364 (OSM 419690754 / 642301120 continue them west).
- Median: about 3 m, planted, with a low barrier and lamp posts.

**East cutting**: from the E portal (22852, 8385) curving NE through about (22950, 8430) to depth 0 at about
(23060, 8490). Same section.

**Slip roads at grade** outside the cutting walls. The OSM lines fit the 2025 image within about 3–5 m; use their
geometry:
- SW, EB off-ramp into the junction: 583263665 + 642301118:
  (22279,8291) (22399,8322) (22509,8332) (22573,8333) (22675,8333) (22712,8342).
- NW, WB on-ramp out of the junction: 1067473334 + 941519529:
  (22708,8375) (22655,8385) (22617,8389) (22535,8388) (22449,8381) (22357,8360) (22246,8311).
- NE, from the junction to Aflao Rd: 1219362549:
  (22891,8369) (22933,8390) (23001,8434) (23052,8478) (23127,8542) (23212,8624).
- NE, from Aflao Rd into the junction: 637971178:
  (23207,8643) (23120,8589) (23043,8532) (22951,8462) (22902,8436) (22800,8392).

## C. At-grade junction (tier 0)

- On the box roof between the two portal frames, about y 8330–8400 and x 22690–22830.
- Two long curved diagonal links cross under the deck:
  - NW↔SE, the line of OSM 1219362553 … 838382217:
    (22734,8399) (22751,8375) … (22754,8350) (22787,8302) (22821,8209).
  - SW↔NE, the line of 642301118 … 1219362556 / 583263661:
    (22712,8342) (22765,8364) (22806,8347) (22891,8369), and (22800,8392) (22858,8415) (22902,8436).
- N–S frontage roads run under the deck between the portal legs: Harbour Rd S (1219362550 / 637971181) and the
  N2 N (1219362553 / 136229574 / 583263666).
- The crossing is controlled by signals on mast arms. **No roundabout island**: drop OSM's ring 1219362559–62.
- Earth triangular islands fill the space between the links, with chevron-hatched gores.

## D. Things placed (one each, instanced)

- 2 portal frames (identical apart from length 45 / 47 m).
- 2 abutment bents (S one with the ship/flags mural; N one blue).
- 2 tunnel portals (W straight, E skewed about 18°).
- Twin-head deck lamp posts on the median: about 21 along the 770 m at about 37 m spacing [e].
- Mast-arm signals: about 8–10 [e].
- Concrete parapet run: about 2 × 770 m on the flyover, plus the cutting tops about 2 × (270 + 240) m.
