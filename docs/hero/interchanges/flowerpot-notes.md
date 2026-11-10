# Flowerpot (Flower Pot) Interchange, Spintex Road, Accra: survey notes

Look-only research for the Blender model. Local metres from `accra_pipeline.frame.to_local` (x east, y north).
Confidence tags: **[m]** measured (satellite scale bar or OSM), **[e]** estimated from photos with a ruler,
**[g]** guessed or inferred.

## 0. Summary (what the structure is)

- **One long dual-carriageway viaduct of about 800 m.** Officially 802 m. It is not a stack of tiers. It carries the
  north-south road Palace Mall / Martey Tsuru Rd → Boundary Rd (East Legon) over three things at ground:
  - the **Palace Mall roundabout**, centre (7448, 1670), island about 46 m across [m];
  - the **old Flowerpot junction on Spintex Road** at (7400, 1855). It is now a **signalised crossroads under the
    deck**; the roundabout is gone [m];
  - the **Tema Motorway (N1)**, crossed at about (7273, 2205), almost square on (about 95°) [m].
- **Two side-by-side decks**, one per direction, each about 13 m wide, 26 m out to out [m]. Each carries 3 lanes
  [m]. A concrete barrier runs down the middle.
  - Grey F-shape concrete parapets on the outer edges, about 1.1 m high [e].
  - Single-arm LED streetlights on both outer parapets, about every 30 m [e].
- **Piers.** Bents of two round columns, one under each deck. The columns are about 1.6 m across [e]. Each carries a
  flared cap (an upside-down truncated pyramid) with bearing plinths on top. Spans are about 25-30 m [g]. The span
  over the motorway is longer and has hammerhead piers [e].
  - Deck depth is about 1.6-1.8 m. The deck is a box or voided slab with sloping cantilever wings and a flat soffit
    [e].
  - Clearance is about 5.5 m over the frontage roads [e] and at least 5.5 m over the N1 [g].
- **Ramps** (official lengths; OSM ways in brackets):
  - **Motorway ramp, 80 m.** It leaves the northbound (NB) deck at (7343, 2022), drops to ground beside the deck,
    then curves east at grade onto the eastbound N1 near (7352, 2232) [OSM 720469670].
  - **Shiashie ramp, 140 m.** It runs from Boundary Rd west (7147, 2306), curves south and joins the southbound (SB)
    deck just north of the motorway [OSM 1348311814].
  - **North end.** Both decks bend north-east and land on Boundary Rd at about (7285, 2340) [m/OSM].
  - **South end.** The viaduct stops at an abutment at about (7435, 1580). Walled earth ramps (plain cast-concrete
    retaining walls) run down to grade at about (7437, 1497) [e].
- **Ground roads.** Frontage roads run at grade on both sides of the viaduct for its whole length:
  - west: OSM 637854684;
  - east: OSM 763505654.
- **The ornaments and murals Kobina means are real and plentiful.** They were painted Oct-Nov 2024, just before the
  commissioning on 19 Nov 2024.
  - **Painted columns and pier caps.** Dozens of round columns are fully wrapped in realistic murals of Ghanaian
    daily life and children's games: oware, ludo, leapfrog, cat's cradle, a man studying, women with threaded hair,
    "Water is Life", football fans, dancers. They sit on strong backgrounds of yellow, orange, pink, lilac, blue and
    green.
  - **Painted pier caps.** These carry Ghanaian wax-print (Ankara) patterns: yellow and blue swirls, a lilac flower
    print, a red swirl print, teal kente zig-zags.
  - **Two sculptures under the deck.**
    - At the Palace Mall roundabout centre: a tall sage-green A-frame with two gold ribbed "cocoa pods" on a white
      round plinth, in rings of white and black gravel.
    - A dark-green **"flower pot"**: a bowl held up by two tall curved blades on a 3-step plinth.
  - **Painted walls.**
    - A low graphic wall along the west road by Palace Mall: "POST NO BILL" in a target, "DON'T LITTER", tomato,
      terracotta and black shapes.
    - A long landscape mural on the east boundary wall: sky blue, maize, birds, sun discs.
  - **Under-deck furnishings.** A paved walkway under the decks with white concrete "pot" stools and benches, black
    palisade fences along the frontage roads, and black-star medallions on a half-round island at the Spintex
    junction.
  - **Where the murals are.** Most of the painting is between the Palace Mall roundabout and Spintex Rd. Columns north
    of Spintex were still plain white in Nov 2024 (yt2_0240).
- **Street View is old.** Its newest imagery at the site is **Aug 2024**: the deck stands but is unfinished, there
  are no murals, and the south roundabout part is still on falsework. The look of the finished interchange comes from
  news photos (Nov 2024) and YouTube frames (Nov 2024 to Oct 2026). Their URLs are in §6.

## 1. Where it is

| Point | lat, lon | local (x, y) | conf |
|---|---|---|---|
| Brief's centre (Flowerpot) | 5.62912, -0.15405 | (7306, 2114) | - |
| Deck centreline at Spintex Rd crossing | 5.62674, -0.15321 | (7400, 1852) | m |
| Old Flowerpot roundabout centre (OSM 510151400, removed) | 5.62677, -0.15326 | (7394, 1855) | m |
| Palace Mall roundabout centre (deck over it) | 5.62510, -0.15277 | (7448, 1670) | m |
| South ramp at grade (walls end) | 5.62353, -0.15287 | (7437, 1497) | e |
| South abutment (viaduct starts) | 5.62428, -0.15289 | (7435, 1580) | e (OSM bridge ends at y 1582) |
| Motorway-ramp diverge (gore, NB side) | 5.62828, -0.15372 | (7343, 2022) | m |
| Motorway-ramp merge onto N1 eastbound | 5.63018, -0.15364 | (7352, 2232) | m/OSM |
| N1 crossing (deck centreline over motorway median) | 5.62994, -0.15435 | (7273, 2205) | m |
| Shiashie ramp start on Boundary Rd west | 5.63085, -0.15549 | (7147, 2306) | OSM; satellite says (7169, 2317) |
| Shiashie ramp meets SB deck (physical) | 5.63072, -0.15466 | (7239, 2292) | e (OSM merge node 7251, 2241 is about 45 m further south) |
| North landing on Boundary Rd | 5.63116, -0.15424 | (7285, 2340) | m/OSM |

## 2. Layout

### 2.1 The viaduct

- **Length.** Official 802 m, from the south abutment at y≈1580 to the north landing at y≈2340. The centreline runs
  SSE-NNW at about 165°/345°. It bends gently west north of Spintex (OSM SB nodes 7392,1849 → 7302,2104), then
  hooks north-east into Boundary Rd (radius about 60 m) [m].
- **Twin decks, one per direction.** Right-hand traffic: the SB deck is on the west, the NB deck on the east.
  - Out to out: 26 m [m, satellite at y≈1960: 73.75 px × cos 19° × 0.374 m/px].
  - Each deck: about 13 m [m].
  - Lanes: 3 per deck at about 3.5 m [m, two dashed lines per deck].
  - SB has 4 lanes between the Shiashie merge and y≈2158 [OSM].
  - NB gains a diverge lane for the motorway ramp from about y 1950 to the gore at y 2022 [m, satellite gore].
- **Median.** A concrete barrier about 0.8-1.1 m high is the only thing between the carriageways on top (web_13,
  web_01).
  - Underneath, the soffit shows a straight longitudinal joint or slot along the middle (sv_02, yt1_1560). Treat it
    as two decks a few cm apart under one barrier [e].
- **Surface.** Black asphalt. White dashed lane lines, solid edge lines, white arrows, a "50" speed-limit sign
  (web_01).
- **Parapets.**
  - Outer edges: solid concrete, F-shape or New Jersey profile, about 1.1 m above the deck. Plain light-grey or
    off-white concrete (web_13, yt4_0900) [e].
  - North of Spintex Rd the **east** parapet carries a **green screen** about 200 m long beside the factory: a green
    band in the drone views web_11 and yt3_0125. Height about 1.5-2 m [g]; it could be painted panels or mesh.
- **Fascia** (the outer face seen from the street). A smooth grey band about 0.6 m tall with a slight batter: the
  parapet base. Below it the cantilever wing slopes underneath (web_05, yt1_0760).
  - Colour: a **cool mid-grey** fascia with a lighter top edge (yt1_0760, yt2_0780).
  - A **grey PVC drain pipe** (about 150 mm) runs along under the wing, just inside the fascia (web_05, yt1_0760).
    Black cable or downpipe drops at some piers (yt2_0330).
- **Deck section** [e].
  - Flat soffit about 8-9 m wide per deck. Sloping cantilever wings about 2-2.5 m each side.
  - Depth about 1.6-1.8 m at the webs and about 0.3 m at the wing tip.
  - Soffit **painted cream or pale yellow** in the finished state (web_03, yt1_1260, yt1_1560). It was raw grey
    concrete in Aug 2024 (sv_03, sv_04).
- **Piers.**
  - **Bents.** Each bent is two round columns, one under the centre of each deck, about 13 m apart across. The pairs
    are seen in web_11 (drone side view: two columns at every bent) and sv_02 [e].
  - **Columns.** Diameter about 1.6 m [e]. Clear height about 4 m over the frontage roads in the Palace Mall-Spintex
    stretch [e: about 1.6-2× the 2 m palisade fence standing right beside them in web_05].
  - **Caps.** Mostly flared, like an upside-down truncated pyramid. They go from the round column to a square top of
    about 2.4 × 2.4 m, about 1.2-1.5 m tall, with two bearing plinths on top under the deck (yt1_1100, yt1_1062,
    sv_02, sv_05). Some caps in the walkway stretch are plain square blocks with a chamfered underside (yt1_1260,
    yt1_1500).
  - **At Spintex Rd** some columns go almost straight into the soffit with just a thin collar (sv_04). The span there
    may be continuous or framed.
  - **Spans.** About 25-30 m, which gives about 27 bents over 802 m [g; no official figure found, and the satellite
    cannot see under the deck]. Satellite transverse joints are about 200 m apart (sat_05), so the deck is in
    continuous units.
  - **Over the N1.** One long span of about 40-50 m. The piers sit on the motorway verges and look like hammerhead or
    T-caps (sv_08, sv_11). The girder looks deeper there, about 2-2.5 m [e]. I could not confirm whether there is a
    pier in the motorway median (no clear pano under it).
- **Heights.** These are profile estimates [g], to be checked against the game's ground.
  - South ramp: 0 m at y 1497, about 2 m at y 1530 (sv_10), about 5.5 m deck surface at the abutment (y 1580).
  - About 7.5 m surface at Palace Mall roundabout and at Spintex Rd. That is soffit about 5.7 m, plus deck 1.8 m,
    plus 1.1 m parapet on top.
  - About 9.5-10 m surface over the N1, falling to grade at Boundary Rd (y≈2340).
  - Grades about 5-7%.
- **Expansion joints.** Light transverse lines across both decks are visible on the satellite, e.g. at (7341, 2010)
  (sat_05 centre) [m].

### 2.2 Ramps

- **N1 ramp (northbound → motorway eastbound, "80 m ramp").**
  - Diverges from the east side of the NB deck at the gore (7343, 2022). This gore is in OSM and matches the
    satellite within 2 m.
  - Runs north as a separate one-lane deck about 6-7 m wide (dark strip with shadow in sat_05). It drops off the
    deck and reaches grade after about 80-100 m, near y≈2110-2130 [g].
  - Then curves east at grade (radius about 45 m, sat_03), on fill held by a retaining wall along the N1's south
    side (sv_07: tall plain concrete wall on the left).
  - Merges into the N1 eastbound carriageway about (7352, 2232) [OSM].
  - OSM tags the whole 234 m as bridge/layer 1. Only the first part, about 80 m, is elevated.
- **Shiashie ramp (Boundary Rd west → SB deck, "140 m").**
  - Leaves Boundary Rd west at about (7150-7170, 2306-2317) and curves south through about 90°.
  - Lands on the west side of the SB deck just north of the motorway at about (7239, 2292) (sat_04).
  - The 4-lane SB section (OSM 1427738211) follows.
  - Elevated for most of its length [g]. Under it a ground road links Boundary Rd west to the service road along the
    N1's north side.
- **North landing.** Both decks bend north-east and touch down onto Boundary Rd (dual carriageway heading ENE) at
  about (7285, 2340). The NB lanes continue as Boundary Rd eastbound; the SB decks start from Boundary Rd
  westbound (sat_04, OSM 1436994472 / 1427738212). The abutment and wall type at the north end were **not seen**
  (Street View there is Feb 2016).
- **South landing.**
  - Two walled earth ramps, one per carriageway, with a raised median between. They touch down at about y≈1497,
    just south of Kojo Sro Link / Nii Martey Tsuru St (web_15, yt1_2250, yt1_2310, sat_08).
  - Retaining walls are plain cast-in-situ concrete, raw grey in Aug 2024, with vertical joints about every 4-5 m
    and a plain coping. They grow from 0 to about 4-5 m by the abutment (sv_10, sv_00). After completion they read
    light grey or off-white from the drone (web_15) [e].
  - Frontage roads run on both sides, each about 7-10 m (two lanes) [m], separated from the ramp walls by a kerb.

### 2.3 At ground

- **Palace Mall roundabout** (OSM ring 1349810062, 173 m circumference) [m].
  - Island about 46 m across, circulating road about 10 m.
  - The decks pass straight over its centre (sat_07; curved-looking decks in web_02/web_10/web_12 are wide-angle lens
    distortion).
  - Arms: N, the two frontage roads; S, the two frontage roads to the south ramps; E, a dual carriageway with a
    palm-planted median towards Kojo Sro (yt1_2250); W, the Palace Mall entrance.
  - Island finish:
    - concentric bands of white gravel and dark-grey/black stone, with a pebble (large white river cobbles) outer
      band;
    - the sculpture at the centre (§3.2);
    - painted bents standing in the gravel.
- **Spintex Rd junction** (old Flowerpot roundabout, now signals).
  - Spintex Rd is a dual carriageway passing E-W under both decks with signals. The old roundabout ring in OSM
    (510151400) no longer exists (sat_06, sat_09, yt3_0145).
  - NW corner, under or next to the west deck: a half-round paved island (beige) with **about six circular
    medallions, each a black five-point star on a white disc**, about 2 m across [e] (yt3_0135 crop).
  - SW corner (by Palace Mall's NE corner): a tall three-sided illuminated sign on an orange tapered base,
    probably an LED advertising totem rather than interchange art [g] (yt3_0135, yt3_0145).
- **Frontage roads.**
  - Two-lane roads at grade along both sides, west (OSM 637854684) and east (OSM 763505654). Concrete kerbs,
    sidewalks.
  - Black steel palisade fence about 2 m high (vertical bars, two rails) separates them from the under-deck space
    (web_05, yt1_1260, yt2_1140).
  - Ghana flags on tall poles along the west sidewalk at Palace Mall (web_14, yt1_1920).
- **Under the deck between the Palace Mall roundabout and Spintex Rd.**
  - A paved pedestrian walkway in light-grey concrete with a yellow edge stripe and pavers (yt2_0960). It runs along
    between the two column rows.
  - White precast concrete **"pot" stools**: tapered cylinders about 0.5 m tall, about 0.6 m across the top.
  - **Benches**: a slab between two pots (yt1_1200, yt1_1260, yt1_1560).
  - Gravel beds around some columns.
- **Tema Motorway (N1).** Dual carriageway about 40-50 m across including widening works and verges [m, sat_03].
  - Concrete safety barriers (Aug 2024 works).
  - Slip roads at grade on both sides: south service road and motorway link (OSM 637867933, 1427738215); north
    service road (Boundary Rd lower).

## 3. Ornaments and murals (detail)

Painted Oct-Nov 2024, before the commissioning on 19 Nov 2024. The artists are not named in any source found. The
Ministry of Roads (X post) lists "murals painted on piers and retaining walls". GHANA NEWS TV calls them "African
murals". Ben Archer TV calls the place a "public art museum".

**Style.** Hand-painted acrylic, wrapping the full column circumference.
- Each column has **one strong background colour**: chrome yellow, orange, hot pink, lilac/purple, sky blue, cobalt,
  mint, grass green. Some have stripes or blocks of a second colour.
- On it, **one realistic figure or scene**: painterly, life-size to 1.5× life-size, warm brown skin tones, soft
  shading.
- Smaller decorative motifs (bubbles, dots, flowers) fill the rest.
- Pier caps are painted separately with **wax-print / kente patterns** in bright flat colours.

Model each column as one cylinder with its own picture (one atlas cell per column) and each cap as a patterned box.

### 3.1 Columns: catalogue of what was seen

Zone A is the island of the Palace Mall roundabout, about (7448, 1670). Zone B is the walkway under the decks from
the roundabout north to Spintex Rd, about y 1690-1840. Zone C is caps seen from the frontage roads in the same
stretch. Several shots per item where they existed.

| # | Zone | Background | Picture | Images |
|---|---|---|---|---|
| A1 | A | speckled off-white/grey | large light-blue rings with dark centres, like Krobo glass beads, all over the column and its flared cap; a red pair of lips with a green leaf near mid-height | yt2_0330 |
| A2 | A | grass green with darker leaves | farm/village scene: a man raising a hoe or cutlass, a girl with a basket, figures in yellow and orange cloth | yt2_0510 |
| A3 | A | yellow, with black-and-white football pattern | a girl holding a football, face painted red-yellow-green (a Ghana fan), patterned dress at the bottom | yt2_0510 |
| A4 | A | light blue, caps blue | large white lettering and figures | web_10, web_12 |
| A5 | A | yellow (two columns) | a man in a red top with black-and-white face paint (portrait, waist up); a group of small figures in green, red and yellow | web_02 |
| A6 | A | white; green; light blue | further painted columns behind | web_02 |
| A7 | A | orange to yellow, wavy brown-orange water band at the bottom | **"Water is Life"**: a boy in a red T-shirt lettered "Water is LIFE" raising both fists; a boy in purple shorts climbing on another boy's back; a third boy swimming in the water band | yt1_1860 |
| B1 | B | orange | a boy in a blue T-shirt, red shorts and sneakers jumping high, knees bent (skipping or "ampe") | yt1_1260 |
| B2 | B | yellow with a red vertical stripe and green/orange blocks | a man in a blue shirt seated at a wooden desk, writing or studying (seen from behind and side) | yt1_1260 |
| B3 | B | chrome yellow with orange "bubble" circles | a young woman in profile, eyes closed, hair in **threaded** knots (African threading), white top, blowing a bubble from a raised hand | yt1_1320 |
| B4 | B | yellow with orange bubbles, teal panel | a woman laughing with her head thrown back, red top | yt1_1320 |
| B5 | B | yellow with orange bubbles | **leapfrog**: a laughing small boy in an orange T-shirt and teal dungarees leaping over a child in a blue dress who bends down | yt1_1440 |
| B6 | B | yellow-orange with green and purple stripes | a smiling boy in a green vest holding a white string figure (**cat's cradle**) towards you | yt1_1470 |
| B7 | B | chrome yellow | a boy crouching (seen from behind, white T-shirt, black slippers) playing a ground game. Close-up: hands placing a stone on a chalk-line board on the ground ("zara"-type game) | yt1_1500, yt1_1290 (no file; see video) |
| B8 | B | sky blue top, maroon city-skyline silhouette, orange/yellow lower part | a girl in a pink dress with braids, kneeling and drawing or playing | yt1_1500 |
| B9 | B | landscape bands: green field at the bottom, white band, yellow sky | green hills | yt1_1560 |
| B10 | B | purple fading to lilac | tall slender plants or mushroom-flowers in white and red at the top | yt1_1560 |
| B11 | B | light blue | figure (not seen close) | yt1_1560 |
| B12 | B | dusty pink | a large **spiral horn or ram's-horn motif** (Akan "dwennimmen"-like) in maroon and pink | yt1_1620, yt1_1560 |
| B13 | B | white top, grey bands below | grey drum or stool shape near the top | yt1_1620 |
| B14 | B | hot pink | a woman dancing in a white top and purple wrapper, arm raised; red hibiscus flowers at the base; a green spiral at the side | yt2_0960 |
| B15 | B | cobalt/dark blue | yellow flowers and blue leaves at the top; a grey ribbed horn or cone (gramophone-like); a big orange ring (record/coil) at mid-height; a light-blue wave at the bottom | yt2_0960 |
| B16 | B | blue and violet | a huge hand gripping a blue tube seen end-on, with swirling rings | yt1_1980 |
| C1 | C | cap: yellow ground, blue swirl, black dotted circles, wavy yellow stripes (classic Dutch wax print) | column ochre-yellow painted as an **oware board**: brown wooden panel with two rows of round pits, each holding grey-blue seeds | yt1_1100, yt2_1140 |
| C2 | C | cap: lilac with big yellow-and-white flowers, orange and blue swirl print | column lilac/white with a yellow bird (Sankofa-like) and a white **dice**; lower down a **ludo board** (red, yellow, green, blue triangles) | yt1_1062, yt2_1140 |
| C3 | C | caps along the east frontage road | red-on-pink swirl print; teal and yellow kente zig-zag; olive, yellow and blue circles. Columns pink, teal, green | yt1_0760 |
| D1 | near the plaque (zone A/B?) | mint/pale-green columns | big white letters (fragments "ay", "me" read) and a portrait; a red band with dark-green kente-like pattern at the base | yt1_0850, yt1_0950 (no file), yt2_0240 |

**Count.**
- Seen and catalogued: about 30 painted columns and about 8 painted caps.
- With about 27 bents × 2 there are about 54 columns in all [g]. Murals cover the stretch from the south roundabout
  to about Spintex Rd.
- Columns north of Spintex were **plain white** (yt2_0240, web_11). Whether they were painted later is **not known**.
  The Oct 2026 drone (yt3_0125) is too far to tell.

### 3.2 Sculptures

- **S1, Palace Mall roundabout centre, under the gap between the two decks**, about (7448, 1670) (web_12, web_10,
  yt2_0330, yt4_0420).
  - A tall **sage / pale-green A-frame**: two slender legs about 0.4 m square leaning together, joined at the top
    like a tall narrow triangle. About 6 m tall and about 4 m wide at the base [e].
  - Inside and at its foot: **two big golden-bronze ribbed oval pods** (cocoa-pod or seed shapes, about 2 m long)
    leaning on each other.
  - On a **round white plinth** about 5 m across and about 0.5 m high, with a low black metal railing.
  - Around it, concentric rings: white gravel (about 3 m), a black/dark-grey stone band (about 2 m), white gravel,
    then the pebble edge.
  - At night it is lit warm from low fittings (yt4_0420).
- **S2, "flower pot" sculpture** (yt1_0850).
  - A **dark-green shallow bowl** about 3 m across held up between **two tall curved green blades** (leaf or horn
    shapes, about 4.5 m tall), like a stylised flower pot or plant.
  - On a **3-step square grey concrete plinth** about 5 m wide, about 1 m high.
  - In a bed of black stones with a white gravel border, under the deck.
  - Close to the black granite **commemorative plaque** on a low plinth. The plaque was unveiled by the President
    (web_07) and reported vandalised and stripped of its coat of arms in a Nov 2026 video.
  - Exact position not fixed: under the deck in the Palace Mall zone [g].
- **Black-star medallions** at the Spintex junction NW island (§2.3).

### 3.3 Walls

- **W1, low wall along the west frontage road by Palace Mall, curving into the roundabout** (yt1_1920, web_06,
  web_14).
  - About 1.0-1.2 m high, about 150 m long [e]. It is the retaining wall between the road and the Palace Mall
    footway, which has Ghana flags on poles behind it.
  - A **bold flat-colour graphic band**:
    - cream, terracotta orange, brick red and black organic stripes;
    - a pink/red/white bull's-eye with **"POST NO BILL"** lettered round it;
    - a red tomato;
    - **"DON'T LITTER"** in black lettering further along;
    - stylised faces or figures at the north end.
- **W2, boundary wall along the east frontage road on the south approach, possibly also further north** (yt1_0900,
  yt1_2310, yt3_0125, web_08).
  - About 2.5-3 m high, several hundred metres long [e].
  - A **landscape**: sky-blue/teal ground, pale pink and cream sun discs, flying black birds, **maize stalks** and
    cassava/plantain leaves in greens, a terracotta/orange band of hills or walls at the bottom.
  - Fan palms were newly planted in front (yt1_0900).
- The ramp retaining walls themselves (south ramps) look plain light grey in the drone photos. No mural confirmed on
  them.

### 3.4 Lighting

- **Deck.** Single-arm streetlights about 10-12 m tall, galvanised grey, on **both outer parapets** (none in the
  median), about every 30 m, cool-white LED (web_13, yt4_0420/0900, yt3_0125). They carried blue banners at the
  opening (temporary).
- **Under the deck.** Warm-white lights wash the soffit and fascia (night: warm glow along the deck underside,
  yt4_0420). Fittings were not identified [g]; uplights on the pier caps or soffit downlights are likely. No
  dedicated spotlights on the murals were seen.
- **Seasonal (Nov-Dec 2024).** A giant Christmas tree by Palace Mall and festoon lights along W1 (night video at 780 s, no file; web_06).
  Not permanent.

## 4. Images

**Street View panos.** All are **Aug 2024** (newest available) unless marked. Local is (x, y).

| File | pano | lat, lon | local | heading | shows |
|---|---|---|---|---|---|
| sv_00_west_road_s_end_h0_aug2024 | kgqO6xqzc1GbH-zXID8o0A | 5.62443, -0.15306 | (7416, 1596) | 0 | south viaduct from the west road: deck elevated already at the abutment |
| sv_01_west_frontage_n_of_spintex_h340_aug2024 | CmUOYm8Y6jlFMsFBJ62fTg | 5.62713, -0.15361 | (7355, 1894) | 340 | west frontage road, column rhythm |
| sv_02_twin_decks_piers_from_west_h60_aug2024 | same | same | same | 60 | two decks, round column with flared cap, raw concrete |
| sv_03_spintex_rd_under_deck_h100_aug2024 | aqgoWCpC_BSeZkZfoLGwKw | 5.62686, -0.15338 | (7380, 1865) | 100 | Spintex Rd under the deck, flat soffit |
| sv_04_west_deck_edge_soffit_columns_h165_aug2024 | same | same | same | 165 | west deck edge, wing soffit, columns |
| sv_05_south_roundabout_deck_falsework_h85_aug2024 | rk8O_NLqJ57Ly4haSVCCKQ | 5.62536, -0.15304 | (7419, 1698) | 85 | roundabout section on falsework, twin columns with flared caps |
| sv_06_motorway_crossing_from_sw_h65_aug2024 | NmGrUmsTse4RLfjBt8n4eQ | 5.62972, -0.15486 | (7217, 2181) | 65 | N1 crossing from the SW |
| sv_07_motorway_wb_approaching_flyover_h245_aug2024 | 01oZ6q2zaeOZUNBBEHA4pw | 5.63042, -0.15337 | (7381, 2259) | 245 | N1 westbound towards the crossing, ramp retaining wall on the left |
| sv_08_motorway_wb_flyover_span_h245_aug2024 | yoYkh0L2i9R0J1c5ToYXWA | 5.63023, -0.15390 | (7323, 2238) | 245 | the span over the N1, piers on the verges |
| sv_09_s_of_motorway_east_edge_falsework_h160_aug2024 | 1EY5up0wmm4hc7BsGeCCXQ | 5.62954, -0.15396 | (7316, 2161) | 160 | east edge south of the N1 on falsework |
| sv_10_south_approach_west_road_retaining_wall_h355_aug2024 | hCLdehbHFHGqpsDZuMbWGg | 5.62382, -0.15306 | (7416, 1529) | 355 | south ramp retaining wall (plain cast concrete, joints) |
| sv_11_flyover_side_over_motorway_from_sw_h72_aug2024 | FQktufNyeXK8pKjJRmqNew | 5.62972, -0.15497 | (7205, 2181) | 72 | side elevation over the N1, hammerhead pier |
| sv_old_spintex_roundabout_feb2016 | 4USWkCamOI-ekXqUaJpbpw | 5.62669, -0.15300 | (7422, 1846) | 340 | **Feb 2016**: the old roundabout before the flyover |

**Satellite** (Google, imagery ©2026, date not shown, finished deck with markings).
- 228 m views (0.374 m/px; scale bar measured): sat_02/03 motorway crossing, sat_04 north end, sat_05 middle and
  ramp diverge, sat_06 Spintex junction, sat_07 Palace Mall roundabout, sat_08 south end.
- sat_01 overview.
- sat_09: pin at an interpolated OSM point to check the frame.

**Web photos** (look only):
- web_01, web_02 (wide-angle under-deck, Zone A), web_05 (frontage road, fence, columns, fascia, drain pipe): Pulse,
  21 Nov 2024.
- web_03: MRH, under the deck.
- web_06 to web_15: Graphic Online, 21 Nov 2024 (photos Samuel Tei Adano / MRH drone).

**YouTube frames** (look only):
- yt1_*: GHANA NEWS TV, Nov 2024. Mural tour plus drone.
- yt2_*: BEN ARCHER TV, about Dec 2024.
- yt3_*: Owura drone, about 30 Oct 2026, dusk.
- yt4_*: Gold GH night walk, about Dec 2024.
- The number in each name is the second in the video.

## 5. OSM compared with what is there

- **Bridge ways are good to about 5 m in plan.** SB 1348311810, NB 1348311812, 1436994472, 1427738211/12 match the
  deck centrelines (checked at Spintex: OSM median (7399, 1849) vs satellite (7404, 1858); at the Palace Mall
  roundabout: OSM (7445, 1677) vs satellite (7448, 1670)).
- **The bridge ends at y≈1582 in the south.** The walled earth ramps from y≈1497 to 1582 are untagged and must be
  modelled as retained fill with ramps.
- **The Flowerpot Roundabout ring 510151400 is obsolete.** The junction is now signalised under the deck, with only a
  decorative half-round island at the NW corner.
- **Motorway ramp 720469670.** Tagged bridge/layer 1 for all 234 m. Only about the first 80 m from the diverge is
  elevated; the rest descends to grade and curves onto the N1 at grade.
- **Shiashie ramp 1348311814.** OSM merges into the SB deck at (7251, 2241), over the N1's north edge. The imagery
  shows the ramp deck meeting the SB deck about (7239, 2292). The difference is the lane taper.
- **Palace Mall roundabout** (ring 1349810062) is in OSM as tertiary; it matches.

## 6. Sources (web, look only)

- https://en.wikipedia.org/wiki/Flower_Pot_Interchange: 802 m viaduct, 140 m Shiashie ramp, 80 m ramp to the
  motorway, walkways, streetlights, signals; commissioned 19 Nov 2024; China Railway No. 5 Engineering; consultant
  Deoke Consult.
- https://www.pulse.com.gh/story/spintexs-flower-pot-interchange-a-masterpiece-of-function-and-art-2024112108463675074
  (photos web_01, web_02, web_05; MRH photo web_03).
- https://graphiconline.com/news/general-news/flowerpot-flyover-opens-to-traffic-in-accra.html (images
  https://www.graphic.com.gh/images/2024/nov/21/flowerpot1..12.jpg → web_06 to web_15).
- https://www.ghanabusinessnews.com/2024/11/20/president-inaugurates-flower-pot-interchange/ and
  https://gna.org.gh/2024/11/president-akufo-addo-inaugurates-flower-pot-interchange-14-others-in-progress/: walkways,
  cycle ways, crash barriers, streetlights, signals.
- https://x.com/mrhgovgh/status/1858948391130071308 (Ministry of Roads; per search summary, "murals painted on piers
  and retaining walls"; not opened).
- YouTube:
  - https://www.youtube.com/watch?v=0oTqElQsyCA (GHANA NEWS TV, "Exclusive Tour of African Murals at the Flowerpot
    Interchange"): the best mural close-ups (yt1_*).
  - https://www.youtube.com/watch?v=ftbO3gEgc6w (BEN ARCHER TV, "The Public Art Museum @ the Flowerpot
    Interchange") (yt2_*).
  - https://www.youtube.com/watch?v=uNvNpYiH6hI (Owura, "Spintex, Accra From Above", Oct 2026 drone) (yt3_*).
  - https://www.youtube.com/watch?v=tbWQIOX9StA (Gold GH, night walk) (yt4_*).
  - https://www.youtube.com/watch?v=-1saF_EDNLM (Yaw Obeng, Nov 2026, plaque vandalised; not sampled, the frames
    timed out).

## 7. Not seen and conflicting evidence

- **Street View.** Nothing newer than Aug 2024. No pano on the deck itself. The north end and Boundary Rd have only
  Feb 2016. The finished state comes from photos and video only.
- **Spans and pier count.** No official numbers. 25-30 m is a guess from the rhythm in photos.
- **The N1 crossing.** Exact span and whether there is a median pier are not confirmed. Clearance is estimated.
- **North abutment.** The type (wall or open) and the exact landing points on Boundary Rd were not seen up close.
- **Exact column-by-column mural order.** It is not known beyond the zones. Mural positions are by zone, not by bent.
- **Northern columns.** Whether columns north of Spintex were painted after Dec 2024 is not known.
- **Green screen.** The green band on the east parapet north of Spintex may be painted parapet panels or a
  mesh/anti-glare screen.
- **Wide-angle photos.** web_02, web_10, web_12 make the straight decks look curved. The satellite shows the
  decks straight over the roundabout.
- **Murals have changed with time.** By Nov 2026 the plaque was vandalised and hawkers had been cleared (Yaw Obeng
  video titles). Mural condition in 2026 is unchecked.
- **The game.** Not opened (optional), so there is no "what is wrong now" from the game view.
