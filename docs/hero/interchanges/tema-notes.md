# Tema Motorway Interchange: survey notes (look only)

Surveyed 8 Nov 2026 from Google Street View (Mar and Apr 2025), Esri World Imagery Wayback (Vantor/Maxar image of
**25 Feb 2025**, 0.30 m, stated accuracy within 8.5 m), Bing and Google satellite (both older, mid-construction), and
six news thumbnails. Local metres: x east, y north (`accra_pipeline.frame`). Confidence tags: **[m]** measured,
**[e]** estimated, **[g]** guessed.

## 1. Summary (what the modeller needs first)

Three tiers, built in two phases (phase 1 underpass about 2021, phase 2 flyover about 2024), centre about
**(22755, 8362)**, lat/lon 5.68558, -0.01458.

| Tier | Road | Form |
|---|---|---|
| -1 | **N1 Accra–Tema Motorway** (W–E) | Twin-cell **cut-and-cover box** about **188 m** long [m], between open **retained cuttings** about 36 m wide wall-to-wall [m]. Three lanes each way [e]. The west portal face runs straight N–S at x≈22665. The east portal face is skewed, from (22846,8402) to (22857,8367). |
| 0 | at-grade junction on the tunnel roof | The old big roundabout is **gone**. A **signalised crossing** sits above the tunnel and under the flyover. The four motorway slip roads come up beside the cuttings, and the frontage roads of Harbour Rd (S) and N2 (N) and the Aflao Rd arm (NE) meet there as a large **X of sweeping curved links**. Earth triangular islands, white hatched gores, red/white concrete barriers and mast-arm signals. **No roundabout island** (OSM's 28 m ring is wrong). |
| +1 | **Harbour Road (S) ↔ N2 Akosombo Rd / Ashaiman (N)** flyover, roughly N–S | Twin decks of 2 lanes each, about **770 m** long in all. **Only ~141 m is bridge**: a 3-span continuous **steel I-girder** twin deck (spans ≈ **42 + 53 + 46 m** [m]), carried by **2 steel portal frames** (Π-bents straddling the junction) and 2 **column-bent abutments painted with a Ghana–Japan mural**. Both approaches are **reinforced-earth (RE) wall embankments** (solid, no piers): S ramp ≈ y 7990→8297 (~310 m), N ramp ≈ y 8438→8715 (~285 m). Deck ≈ **10.5–11 m** above the junction [e]. |

The game today (see §9) draws the motorway **at grade**, with no cutting, portals or box. It draws the flyover as a
**generic low single viaduct on T-piers** along its whole length. Both are wrong.

## 2. Where (lat/lon → local)

| Point | lat, lon | local x, y |
|---|---|---|
| Junction centre (deck crest, Street View on deck) | 5.6855966, -0.014634 | 22749.6, 8363.9 |
| Flyover S foot (RE ramp starts, ≈ OSM bridge start) | 5.68221, -0.01334 | ≈22890, 7990 [e] |
| S abutment (deck end, mural bent) | – | median ≈ 22760, 8297 [m sat] |
| S portal frame (beam line) | – | y ≈ 8339; legs x ≈ 22736 / 22780 [m sat] |
| N portal frame | – | y ≈ 8392; legs x ≈ 22727 / 22773 [m sat] |
| N abutment (deck end) | – | median ≈ 22748, 8438 [m sat] |
| Flyover N foot (≈ OSM bridge end) | 5.68887, -0.01400 | ≈22825, 8718 [e] |
| Tunnel W portal face | 5.68552, -0.01562 | x 22665, y 8338–8374 [m] |
| Tunnel E portal face | 5.68588, -0.01346 | (22846,8402)–(22857,8367) [m] |
| W cutting starts (main line leaves grade) | – | ≈ 22410–22450, 8325 [e] |
| E cutting ends (main line back at grade) | – | ≈ 23040–23100, 8470–8490 [e] |

The positions are read off the Esri 2025-02-25 image with the OSM overlay (`ov_sat_*`). OSM's tunnel ends sit on the
real portals within about 3 m.

## 3. Tier +1, the flyover (Harbour Rd ↔ N2)

**Alignment**: from the S foot it bears about 340° (NNW). At the junction it is almost due N (355–360°). North of the N
abutment it curves right to about 20° (NNE) and comes down onto the N2. Two carriageways (NB on the east, SB on the
west; traffic drives on the right), **2 lanes each**, 3.5 m lanes, about 2.5 m outer shoulder and about 0.75 m inner
shoulder [e from SV]. Overall width about **24 m** [e] (the sat reads 24–27 m including the lean of an elevated
object). Each deck is about 11.5 m out to out [e].

**Vertical profile** (deck surface above local ground; from Street View camera altitudes and wall heights) [e ±1.5 m]:
- y 7990 = 0 (start of the RE ramp)
- y 8105 ≈ 3.5 m (the RE wall + parapet reads ~4.5 m tall in sv_28)
- y 8238 ≈ 8.5 m
- S abutment y 8297 ≈ 10 m
- crest y 8340–8392 ≈ 11 m
- N abutment y 8438 ≈ 10 m
- y 8504 ≈ 6.5 m
- y ≈ 8715 = 0

That gives grades of about 3.1% (S) and about 3.5% (N).

**Approach ramps (≈ y 7990–8297 and 8438–8715): reinforced-earth embankments**, retained on both sides
(sv_01, sv_28, sv_29, sv_14, sv_25):
- Facing: precast light-grey concrete panels with **interlocking jigsaw/cruciform edges**, in courses about 1.5 m tall
  and 2–3 m wide [e]. Above them run one or two plain horizontal bands (coping), then the parapet. Colour is a uniform
  light grey, about #C8C8C3. No paint or murals on the RE walls.
- Wall height runs from 0 to about 9–10 m at the abutments.
- Top: a **plain concrete parapet**, vertical faces, about 0.9–1.0 m above the deck and about 0.4 m thick, with
  vertical joints about every 2.5–3 m [e] (sv_04, sv_05, sv_18).
- **Median on the ramps** (sv_02, sv_03, sv_16, sv_17): a raised kerbed median about 1.8–2 m wide [e], concrete
  surface, with a **double-sided steel W-beam guardrail** on posts down its middle and **twin-head LED lamp posts**
  (galvanised, about 12 m tall, one head over each carriageway) about every **35–40 m** [e].

**Steel bridge over the junction (y ≈ 8297 → 8438, about 141 m)** (sv_08, sv_09, sv_19, sv_22, sv_23):
- **Two separate decks** side by side, each with its own concrete barrier at the median. There is a narrow
  longitudinal gap between the decks, about 0.5–1.5 m [e], with sky visible from below (sv_23). From the deck the
  median reads as **twin concrete barriers**, each about 1.0–1.1 m [e] (sv_07). Lamp posts continue on the median.
- Superstructure: **steel plate I-girders**, about 4 per deck [g], depth about 2.2–2.5 m [e]. They are painted
  **off-white / very light grey** (about #DADAD4), with visible **bolted web splices**, cross-frames and diaphragms,
  and a longitudinal drain pipe with downpipes on an inner girder (sv_23). Concrete deck slab edge about 0.3 m, with
  the parapet on top. The deck curves gently in plan.
- Spans (along the deck): S abutment 8297 → S portal 8339 ≈ **42 m**; → N portal 8392 ≈ **53 m** (this span crosses
  the tunnel box); → N abutment 8438 ≈ **46 m** [m sat ±3 m].
- **Portal frames (2)** (sv_09, sv_11, sv_15, sv_20, sv_21, sv_25, sv_27; web_03/05/06): **Π-frames** whose
  cross-beam runs under both decks, about perpendicular to the deck, with one leg each side, so the junction traffic
  runs between the legs.
  - Beam length out to out: about **45 m** (S, x 22736–22781) and about **47 m** (N, x 22726–22773) [m sat].
  - Beam depth about 3 m [e], plan width about 3–3.5 m [e].
  - Legs about 2.7 m across their face [e] by about 3–4 m deep [g], rectangular.
  - Clear height under the beam about **6 m** [e].
  - The **inside knee is a large rounded fillet** (radius about 1.5–2.5 m) [e].
  - Finish: matte **light grey/white with a fine dot-grid texture in vertical bands** (looks like a stud/perforated
    cladding pattern; sv_15). Probably steel box section (Japanese-built) [g].
  - The beam overhangs the deck by about 10–15 m on each side before reaching the legs.
- **Abutments (2)** (sv_13, sv_14, sv_12, sv_24, sv_25): at each deck end a **row of about 5–6 columns** (about
  1.2–1.5 m, square with rounded corners) [e] under a **cap beam** about 1.5 m deep. They stand in front of the RE
  embankment's end face, with RE wing walls returning along the ramp. Bearing level about 8 m above ground [e].
- **Mural on the S abutment** (painted on the columns and cap beam, the whole visible face, about 24 m wide × 8 m
  tall):
  - Background: sky blue with white cartoon clouds.
  - On the cap beam: a **Ghana flag** (red/gold/green with a black star) and a **Japan flag** (white with a red
    disc), side by side in the middle. Smaller pairs of the same two flags repeat along the beam.
  - A large **ship's bow, red hull with a white band and "MV …" lettering**, with a black **anchor**, breaking blue
    and white **waves** along the bottom.
  - A **yellow shipping-container stack** on the left columns.
  - The theme is Tema port and Ghana–Japan friendship.
  - The **N abutment** is painted in the same blue scheme, seen only at a distance (sv_19, sv_24, sv_25); its content
    is not resolved.

## 4. Tier -1, the motorway underpass (N1)

- **Cut-and-cover, twin-cell box** (web_01, web_02, web_06): two rectangular openings with a central dividing wall.
  - Each cell carries **3 lanes** (the blue overhead sign on the eastbound portal reads "**Aflao**" with **3 up
    arrows**) plus shoulders. Clear width about 14–15 m [e], clear height about **5.5–6 m** [e].
  - Plain light-grey concrete headwall with a deep top band. A steel handrail/fence on top of the portal.
  - The blue direction sign hangs on the headwall face over the cell. The westbound sign is not seen (presumably
    "Accra").
- **Box length** about **188 m** along the centreline [m]: from the W portal (x 22665) to the E portal (x ≈ 22850).
  OSM gives 185/191 m. Road level at the portals is about 7.5–8 m below the junction surface [e].
- **Portals**: W face straight N–S, 36 m wide wall to wall (y 8338–8374) [m]. E face **skewed** about 18° off N–S
  [m], from (22846,8402) to (22857,8367).
- **Approach cuttings**: vertical retaining walls, light grey, plain panels with a coping band (web_02).
  - Along the top runs a concrete parapet/barrier with white delineator posts. It shows in the sat as a dotted white
    line (sat_09, sat_10).
  - Width about 36 m wall to wall [m].
  - Inside: two carriageways of 3 lanes each [e from lane dashes], with shoulders and a central median strip. The
    median is low and planted/grassed, with a low concrete barrier and tall lamp posts (web_02, sat_10).
  - Length: west about **255–270 m** (the main line leaves grade at x ≈ 22410 where the south slip road's gore is,
    sat_12). East about **210–270 m** along the NE curve (gore near x ≈ 23040, sat_13). The press gives a "730 m
    underpass" (188 m box + 2 × ~270 m ramps), which fits.
- **Slip roads** run at grade outside both walls of each cutting, 1–2 lanes each. They leave or join the main line at
  the cutting ends and run straight into the junction (OSM 642301118/583263665 SW, 1067473334/941519529 NW, the
  637971178/1219362549 group NE, 1219362550/838382217 SE).
- Not seen: the inside of the box (lighting, wall finish) beyond one thumbnail, which shows plain concrete and a
  lamp pole on the central kerb.

## 5. Tier 0, the at-grade junction

- It sits on the tunnel roof between the two portal frames. The ground is roughly level, about 7.5–8 m above the
  motorway [e].
- What meets: the 4 slip roads; Harbour Rd at-grade frontage roads (S) along both sides of the S ramp; the N2/Ashaiman
  at-grade frontage roads (N) along both sides of the N ramp; the Aflao Rd arm (NE, "Accra–Aflao Rd" in Street View).
- Shape: two long sweeping curved diagonal links, NE↔SW and NW↔SE, which **cross under the flyover** between the
  portal frames (sat_14, web_03, web_04). The N–S frontage roads pass under the deck between the portal legs.
  - Large **earth triangular islands** (bare brown soil, a little grass in 2025) between the links.
  - White **chevron hatching** at every gore.
  - Raised kerbed islands with **twin tall lamp posts** (sv_26).
- Control: **signals on galvanised mast arms** with 2–3 heads each (sv_19–sv_21, sv_24–sv_27).
- In Mar 2025 the channelisation is still partly temporary: lines of **red/white painted concrete Jersey barriers**
  and orange water-filled barriers.
- **There is no roundabout.** The 2016 Street View (sv_00, and the ground near 22720,8430) shows the old large
  roundabout; it is gone.

## 6. Look

- Concrete: uniform light grey (RE panels, parapets, portal headwalls).
- Steel girders and portal frames: off-white / very light grey (cleaner and whiter than the concrete).
- The only colour is the **mural** on the abutments: sky blue, white clouds, the Ghana and Japan flags, a red ship,
  a yellow container, blue waves.
- Islands: bare reddish-brown earth. No landscaping or fountains seen.
- No ornaments on the flyover itself.
- Night lighting: no photos found.

## 7. Lights, signs, drainage, footbridges

- Deck: twin-head LED lamp posts on the median, about every 35–40 m [e], galvanised grey, about 12 m [e].
- Under the deck: no lights seen.
- Junction: tall single and twin lamp posts on the islands, plus signals on mast arms.
- Cutting: tall lamp posts on the median (web_02).
- Signs: a blue overhead lane sign on the tunnel portal ("Aflao", 3 arrows). No gantries seen on the flyover.
- Drainage: pipes along the girders with downpipes (sv_23).
- **Footbridges**: **none at the interchange core**.
  - One steel footbridge crosses Harbour Rd about 250–350 m south of the S ramp foot (seen far off in sv_29, not
    surveyed).
  - OSM has another on the Aflao Rd about 550 m NE (way 765455980).

## 8. OSM vs reality

- **Tunnel ways 512172784 / 838382218**: their ends match the real portals within about 3 m. The **lanes are wrong**:
  OSM says 2, reality is 3 per direction [e].
- **Flyover ways** (bridge=yes, layer 1, about 770 m): OSM marks the whole length as bridge. Really only
  **y 8297–8438 (about 141 m) is a bridge**; the rest is **RE-wall embankment** and should be solid walls down to the
  ground with no piers.
  - The two OSM carriageways also **wander**: they are about 15 m apart at the S foot, **3–5 m apart / nearly touching
    between y 8240 and 8340**, and 9–10 m apart further north. The real decks keep a constant centre spacing of about
    12 m.
  - Best practice: build from one median centreline (see plan.md) with each carriageway centre at ±6 m.
- **At-grade ring 1219362559–62** (Ø about 28 m at 22753,8362): **not real**. It is a signalised crossing of the
  diagonal links.
- The OSM at-grade links follow the 2025 sat within about 3–5 m (ov_sat_07, ov_sat_14).

## 9. The game today (own tab, `__accra.look`)

- game_01 (22700,8170, 110 m up, h15): the overall road layout from OSM is there.
- game_02 (22690,8300, 18 m, h50): the flyover is a **single generic light-grey viaduct on round T-piers at about 25 m
  spacing**, only about 5–6 m high. It has no portal frames, no RE embankments and no twin decks. It is visibly too
  low.
- game_03 (22560,8325, 14 m, h80): the **motorway runs at grade** right up to the junction, with a grass median and
  guardrails. There is **no cutting, no retaining walls and no portal**. The "Tema Motorway Interchange Tunnel (N1)"
  label floats over at-grade road.
- Kobina's "you didn't do this" is right: none of the three tiers' structures exist.

## 10. Not seen / conflicting

- Google and Bing satellite are both **mid-construction** (Bing shows temporary X diversions and portal foundations;
  Google shows the box built and the junction as a site yard). Use only the **Esri 2025-02-25** image for the plan.
- Motorway Street View exists only from **Mar/May 2016** (before construction); no 2025 coverage on the N1 here. The
  ground panos near the N2 north arm are 2016 too.
- Not seen: the inside of the tunnel; the westbound portal; the N abutment mural content; girder count/depth up close;
  whether the portal frames are steel (likely) or concrete; night views.
- Bing's lvl-19/20 images (sat_02–sat_06) do not match the finished layout. Don't use them.

## 11. Image index (Street View: lat, lon, heading, date)

| File | Pano lat, lon (local x,y) | Heading | Date |
|---|---|---|---|
| sv_00 | 5.685387, -0.0166345 (22528,8341) | 80 | May 2016 (pre-construction) |
| sv_01, sv_28, sv_29 | 5.683254, -0.0135923 (22865,8105) | 340 / 300 fov60 / 165 | Mar 2025 |
| sv_02, sv_03, sv_04 | 5.6844599, -0.0143354 (22783,8238) deck | 340 / 160 / 250 | Apr 2025 |
| sv_05, sv_06, sv_07 | 5.6855966, -0.014634 (22750,8364) deck crest | 270 / 0 / 90 | Apr 2025 |
| sv_08–sv_12, sv_15 | 5.6851475, -0.0146278 (22750,8314) ground | 45 / 0 / 270 / 320 / 160 / 280 | Mar 2025 |
| sv_13, sv_14 | 5.6850497, -0.0146357 (22749,8303) ground at S abutment | 165 / 135 | Mar 2025 |
| sv_16, sv_17, sv_18 | 5.6868644, -0.0146413 (22749,8504) deck N ramp | 10 / 190 / 265 | Apr 2025 |
| sv_19–sv_23 | 5.6853832, -0.0145448 (22760,8340) ground centre | 0 / 80 / 260 / 180 / up | Mar 2025 |
| sv_24 | 5.6855068, -0.0145271 (22761,8354) | 10 | Mar 2025 |
| sv_25, sv_26, sv_27 | 5.6855541, -0.0144508 (22770,8359) | 10 / 75 / 130 | Mar 2025 |

Satellite:
- sat_07, sat_08, sat_09–sat_14 = Esri Wayback 2026-10-29 release (image 2025-02-25), Web-Mercator levels
  17/18/19/20. Map centre at screenshot pixel (510, 281.5); m/px = 1.91 / 0.955 / 0.478 / 0.238.
- `ov_sat_*` = the same images with the game's OSM roads drawn on (magenta = bridge, cyan = tunnel, yellow = other)
  and a local-metre grid.
- sat_01 = Google (construction). sat_02–06 = Bing (construction).

Web thumbnails (news/JICA/YouTube, looked at only):
- web_01: eastbound portal, "Aflao" sign.
- web_02: portal and cutting, phase 1.
- web_03: JICA drone of the finished interchange from the SSW.
- web_04, web_05: design renders.
- web_06: drone from the west during phase 2 (portal frames).

Game: game_01–03.
