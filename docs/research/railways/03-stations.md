# Railways research 03: the stations and halts in the game's area

Web research and map data, 10 Dec 2026. No code or game data was changed. The question, in Kobina's words: "no train
stations ... AAA is the goal ... list everything that will be needed". This file is item 3 of section 2 in
`00-what-is-needed.md`. It lists every station and halt in the game's area, on the old Cape-gauge (1,067 mm) lines
(Accra to Tema, and Accra to Achimota to Nsawam) and on the new standard-gauge (1,435 mm) line from Tema to Mpakadan
as far as the game reaches (Afienya). For each it says what is in the map data, what the station looks like, what
state it is in, and what happens there, so that section 6 of `00-what-is-needed.md` (stations in the game) can be
built from it.

Companion files in this folder: `01-track.md`, `02-level-crossings.md`, `04-the-train.md`.

## How to read the marks

- **[Source]**: an agency, a contractor, an official record or an encyclopedia said it.
- **[Press]**: a journalist reported it. **[Press, summary only]**: I saw only a search engine's summary of the
  page, not the page itself. **[Press, via a blog]**: a news item copied onto a blog; the original was not found.
- **[Forum]**: a traveller's blog, a vlogger's video description, or an enthusiast's photo caption.
- **[Photo]**: the caption of a picture I did not open.
- **[Seen]**: I looked at the picture myself. The pictures are in `docs/screens/rail/refs/stations/` (git-ignored),
  listed with their sources and licences in its `sources.md`. Sizes read off a picture are marked "by eye".
- **[Rumour]**: said somewhere without backing.
- **[Mine]**: my own inference, estimate or arithmetic.
- **[Ours]**: our own data. That is the OpenStreetMap extract on this machine (`ghana-261006.osm.pbf`, cut on 6 Oct
  2026), read with the game's own frame (`pipeline/accra_pipeline/frame.py`: x east, y north, in metres). It also
  covers `public/data/v1/rail/routes.json`. Where live OpenStreetMap differs, I checked it with Overpass and the OSM
  API on 10 Dec 2026, and it says **[Ours, live OSM]**.

What this file does not cover well, plainly:

- **I could not look at Google Street View.** I was asked not to run a browser. Every station has a Street View link
  built from its map position, but I have not checked what each one shows, or whether there is coverage at all.
- **No station drawings were found.** No platform height, canopy section or building plan for any station, old or
  new. The sizes here are from the map (lengths and widths of platforms and buildings) and by eye from pictures.
- **No pictures** were found for Baatsona, Addogonno, Community 1, Ashaiman, Tema Industrial Area or Dome.

---

## 0. The short version

1. **There are 12 stations and halts in the game's area, on three lines.** The old Accra to Tema line has Accra
   Central, Odo (Odaw), Baatsona, Addogonno, Asoprochona and Tema Harbour. The old Nsawam line has Accra Central, Odo,
   Achimota and Dome. The new line has Tema Harbour, Community 1, Ashaiman and Afienya. A thirteenth, Tema Industrial
   Area, is on the new line's timetable but is not on the map. Shai Hills, the next station north, is 1.8 km outside
   the game's area **[Ours]**. The full table is in section 1.
2. **Our map extract is out of date for the new line.** On 19 Oct 2026, 13 days after our extract was cut, one OSM
   edit made four changes:
   - it added the real Afienya and Ashaiman stations, with their buildings and platforms;
   - it deleted Tema Fishing Harbour station;
   - it lengthened Community 1's platform from 132 m to 190 m.

   The game's routes still stop at Fishing Harbour, and at town-centre stand-ins for Ashaiman and Afienya. Those
   stand-ins are 0.7 km and 1.5 km from the real stations **[Ours, live OSM]**. The pipeline should read a fresh
   extract before any station is placed.
3. **Accra Central is the one real landmark.** It is a long single-storey building of 1910, about 62 × 19.5 m, with
   these parts:
   - a deep veranda on square maroon posts;
   - cream walls with a maroon dado;
   - a corrugated roof;
   - a small clock tower with a red pyramid roof and clock faces in little gables;
   - an entrance wing with a big round arch and an arcade of five arches.

   One covered platform, 180 m long and 3.6 m wide in the map, runs along its back. The map holds the full outline,
   with its two wings **[Ours] [Seen]**. Traders are everywhere: on the platform, on the tracks and in the yard. In
   2022 people were living in the parked trains **[Press] [Forum]**.
4. **Tema Harbour is the hub.** The old line ends there and the new line starts there. It has two long platforms of
   255 m and 234 m, each 7 to 8 m wide, and a building of 12 × 32 m **[Ours]**. It looks modern:
   - a high platform of grey pavers with a light concrete coping;
   - a concrete canopy on square columns;
   - a precast concrete panel wall about 2.4 m high (by eye) against the container yard;
   - a tall floodlight mast **[Seen]**.
5. **The new line's stations are one design, so build it once as a kit.** Afienya and Ashaiman are mapped the same
   way: one platform about 250 m long, with a 28 m covered piece in the middle by the building **[Ours, live OSM]**.
   Afienya's pictures show the parts **[Seen]**:
   - herringbone pavers in terracotta and grey;
   - a yellow band about 0.3 m wide, about 0.5 m in from a light concrete coping (by eye);
   - a platform level with the train floor;
   - a steel canopy on grey tube columns with lattice trusses and a maroon roof;
   - a hanging name board in black capitals on white;
   - a cream building with a red band at the top and stone cladding at the foot;
   - a precast panel boundary wall.
6. **The old line's halts are a second kit.** Each is a low platform of interlocking pavers, grey at Achimota and
   red-brown at Asoprochona, with a concrete coping, and has these fittings **[Seen]**:
   - a name board in black capitals on white, on two posts;
   - slim lamp posts;
   - a chain-link or mesh fence;
   - at Asoprochona, a flat canopy with a white fascia.

   Odo, Baatsona and Asoprochona have small station buildings of 5 × 38 m to 13 × 30 m in the map; Achimota has none
   **[Ours]**.
7. **Life is a large part of how the old line looks; the new line looks clean.**
   - Old line: stalls and umbrellas up to the rails, second-hand clothes laid on the sleepers, women selling from
     head pans on the platform, and squatters in Odaw's waiting room. The Circle settlement was cleared by police and
     soldiers on 25 Nov 2026 **[Press]**.
   - New line: fenced and walled, with staff in hi-vis vests, a tap card at the gate and no traders in the pictures
     **[Seen] [Forum]**.
8. **The game's routes need fixing before stations go in.** Four things are wrong **[Ours] [Mine]**:
   - The old line's train turns back 190 m short of Achimota's platform and does not stop there. In 2019 the timetable
     stopped at Achimota for 2 minutes, and that is very likely where the real train changes ends.
   - The new line's 2025 timetable stops only at Tema Harbour, Tema Industrial Area, Ashaiman and Afienya. It does not
     stop at Fishing Harbour or Community 1.
   - Tema Industrial Area is mapped nowhere. My guess is that it is the Community 1 site, rebuilt; section 3.2 gives
     the reasons. That is not confirmed.
9. **Build order: Accra Central, Tema Harbour, Afienya, Ashaiman, Achimota, Odo, Baatsona, Asoprochona, Community 1,
   then Addogonno and Dome.** The reasons are in section 5.

---

## 1. Every station in the map data

Positions are the station node; x, y are the game's local metres **[Ours]**. "Line" is worked out from the track the
station stands on. The Accra to Tema line shares the Nsawam line's track from Accra Central north to a junction near
Alajo (x -94, y -731). There it turns east onto the "Tema Branch Line" **[Ours]**. Platform sizes are the long and
short sides of the smallest rectangle round the platform's outline. Where a platform is mapped only as a line, its
length is given.

| # | Station (OSM name) | Line | OSM node | lat, lon | x, y (m) | Platforms in OSM | Building in OSM | Street View |
|---|---|---|---|---|---|---|---|---|
| 1 | Accra Central ("Accra") | both old lines, terminus | n1375249822 (Wikidata Q65053142) | 5.548916, -0.211020 | 995, -6755 | w388245643: 180.5 × 3.6 m, covered, "wheelchair=no"; also as a line w1084457379, 180 m | r14435106: 948 m², about 62 × 19.5 m | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.548916,-0.211020) |
| 2 | Odo (Odaw) | both old lines | n9937596018 (a "stop") | 5.565422, -0.219012 | 109, -4930 | w666919258: 208.4 × 8.0 m | w666919263 "Odo": 37.5 × 4.9 m, 173 m² | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.565422,-0.219012) |
| 3 | Achimota ("Achimota Junction") | Nsawam line; Tema trains very likely change ends here | n9937596017 | 5.607399, -0.223728 | -413, -288 | w1084457374: a line, 114 m | none | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.607399,-0.223728) |
| 4 | Dome | Nsawam line | n9937562413, "Location Approximate" | 5.648279, -0.237813 | -1973, 4233 | none | none | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.648279,-0.237813) |
| 5 | Baatsona | Accra to Tema | n9937963687 | 5.619866, -0.119617 | 11121, 1092 | w666916896: 121.0 × 9.0 m | w666916895: 29.2 × 12.6 m, 258 m² | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619866,-0.119617) |
| 6 | Addogonno | Accra to Tema | n7046135590 | 5.619529, -0.091954 | 14186, 1055 | none | none | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619529,-0.091954) |
| 7 | Asoprochona ("Asaprochona") | Accra to Tema | n9937963686 | 5.614397, -0.055086 | 18271, 489 | w666916186: 117.4 × 3.6 m | w666916187: 30.1 × 12.3 m, 281 m² | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.614397,-0.055086) |
| 8 | Tema Harbour | old line's terminus, new line's start | n9937916704 (Wikidata Q133492039) | 5.631063, 0.001870 | 24580, 2334 | w666986846: 254.6 × 8.0 m; w1536574200: 233.8 × 7.1 m | w666986845: 31.9 × 12.3 m, 305 m² | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.631063,0.001870) |
| 9 | Tema Fishing Harbour | old line's extension to Community 1 / new line | n9937916700 (**deleted in live OSM**) | 5.644639, 0.011544 | 25651, 3836 | w666986849: 125.4 × 5.6 m (deleted) | w666986847: 47.4 × 5.4 m (deleted) | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.644639,0.011544) |
| 10 | Community 1 | old line's extension / new line | n9937916699 (Wikidata Q133492151) | 5.652431, 0.003606 | 24771, 4697 | w666986856: live 190.3 × 7.1 m (extract 131.6 × 6.6 m) | w666986855: live 24.7 × 13.4 m, 330 m² (extract 29.4 × 13.7 m, 403 m²) | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.652431,0.003606) |
| 11 | Ashaiman | new line | n14300273862 (**live OSM only**) | 5.690424, -0.010892 | 23164, 8898 | as lines: w1569791345 42 m, w1569791346 28 m (covered), w1569791344 176 m; end to end, one 246 m platform | w1569791341: 26.0 × 19.5 m, 427 m² | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.690424,-0.010892) |
| 12 | Afienya | new line | n14300257085 (**live OSM only**) | 5.784507, 0.004995 | 24920, 19303 | as lines: w1569791308 118 m, w1569791309 28 m (covered), w1569791305 113 m; end to end, one 259 m platform | w1569791306: 33.0 × 13.8 m, 408 m² | [link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.784507,0.004995) |
| – | Tema Industrial Area | new line | not mapped | – | – | – | – | – |
| – | Shai Hills (outside: y 25,782, the area stops at 24,000) | new line | n14300273957 (live only) | 5.843091, 0.018046 | 26362, 25782 | – | w1569791362: 31.4 × 10.7 m | – |
| – | Amasaman, Adjen Kotoku, Nsawam (outside) | Nsawam line | n2360467122 (approximate), n9937562412, n9937562411 | – | -9159, 10498; -15187, 14358; -14770, 22199 | – | Adjen Kotoku w666945150: 45.2 × 8.4 m | – |

The axis of each platform, as a compass bearing, is useful for placing a kit **[Ours]**:

| Station | Axis | Notes |
|---|---|---|
| Accra Central | 121° / 301° | runs along the building's south-west face |
| Odo | 7° / 187° | almost north to south |
| Achimota | 144° / 324° | from (-391, -324) to (-458, -231) |
| Baatsona | 91° / 271° | east to west |
| Asoprochona | 123° / 303° | |
| Tema Harbour | 80° / 260° | both platforms |
| Community 1 | 130° / 310° | |
| Ashaiman | 172° / 352° | from (23172, 8954) to (23205, 8710) |
| Afienya | 3° / 183° | from (24936, 19431) to (24922, 19173) |

Other things in the map near the stations **[Ours]**:

- **Accra Central:**
  - a footway tunnel w666914876 under the tracks (layer -1, 19.5 m);
  - buffer stops n133038805 at (1019, -6781) and n3914593851;
  - a car park w316141752 at (1002, -6726) on the street side;
  - three gabled one-storey sheds beside the yard: w388245680 (30.8 × 8.3 m), w388245684 (55.6 × 12.3 m) and
    w388245696.
- **Achimota:**
  - a footbridge w288179148, 27 m long on layer 1, 83 m from the station node, from (-353, -345) to (-332, -328);
  - a 319 m siding w644486041, and the crossovers where the Tema trains change track;
  - many small informal buildings 30 to 60 m to the west.
- **Odo:** two 40 m footbridges (w356778617 and w758942473), about 400 m north at Circle.
- **Asoprochona:** a gate node n13987298890.
- **Addogonno:** a level crossing n1586329632, 45 m from the station node.
- **Tema Harbour:**
  - a switch n9937963676 and a standard-gauge siding w1084495655;
  - railway yard land-use all round;
  - the two platforms are about 18 m apart, edge to edge. That is room for three tracks, which the pictures show
    **[Mine] [Seen]**.
- **Ashaiman:** a 63 m footbridge w765455980, 210 m from the station node. I could not tell what it crosses.
- **The old Nsawam line:** OSM carries two train routes (relations 14435104 and 14435107, "Nsawan - Accra"), checked
  in May 2019. Their notes say "4 times a day", 1 h 40 min a trip.

### 1.1 What changed in live OSM after our extract

One edit, changeset 190753215 on 19 Oct 2026, by a mapper with over 22,000 changesets, was made in iD over Esri
imagery and titled "Eastern Railway Extension, improvemments". It did all of this **[Ours, live OSM]**:

- added Afienya station: node, stop position, building and three platform pieces;
- added Ashaiman station: the same;
- added Shai Hills station;
- deleted Tema Fishing Harbour station: node, stop, building and platform;
- reshaped Community 1's platform (132 m to 190 m) and building (29 m to 25 m long).

The OSM history of the Fishing Harbour node shows it was added in 2022 and edited in Jan 2024, then deleted in this
edit. The edit gives no reason. The station may have been demolished for the new line, or it may never have been
built as mapped. I could not tell which.

### 1.2 The game's routes against the real stops

From `public/data/v1/rail/routes.json` and `pipeline/accra_pipeline/rail_routes.py`, with the stations above projected
onto each route **[Ours] [Mine]**:

**Accra to Tema (old line), 33,565 m.** The game stops at:

| Stop | Distance along the route |
|---|---|
| Accra | 34 m |
| Odo | 2,399 m |
| Baatsona | 19,154 m |
| Addogonno | 22,219 m |
| Asaprochona | 26,453 m |
| Tema Harbour | 33,480 m |
| "Tema" | 33,564 m, 83 m on, the end of the track |

Each matches its real station to within 17 m. The route runs north on the western track to a crossover at (-273,
-475), turns back, and runs south-east onto the Tema Branch. **Achimota is not a stop.** Its platform's south end is
192 m on from the turning point.

**Tema Harbour to Afienya (new line), 20,195 m.** The game stops at:

| Stop | Distance along the route | Against the real station |
|---|---|---|
| Tema Harbour | 6 m | matches |
| Fishing Harbour | 2,089 m | deleted in live OSM |
| Community 1 | 3,341 m | matches |
| Ashaiman | 8,569 m | real station at 7,866 m: the game's stop is 703 m too far on |
| Afienya | 20,136 m | real station at 18,637 m: the game's stop is 1,499 m too far on, at the route's end |

The last two come from `TOWNS` stand-ins (town names searched within 2.5 km of the line), because the extract had no
stations there.

The real timetables, for comparison:

| Year | Line | Stops |
|---|---|---|
| 2019 | old line ([MyJoyOnline](https://www.myjoyonline.com/see-the-schedule-for-the-new-accra-tema-train-service/)) | Community 1, Tema, Asoprochona, Baatsona, Achimota, Odaw, Accra |
| 2025 | new line ([Graphic](https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html)) | Tema Harbour, Tema Industrial Area, Ashaiman, Afienya |

Details in sections 2 and 3.

---

## 2. The old lines (Cape gauge, 1,067 mm)

### 2.1 Accra Central

**History and state.**

- Built for the Accra to Mangoase line, completed in 1910 on the site of a marshy valley, with offices nearby. The line
  reached Kumasi in 1923. Traffic fell from the 1950s, and by 2011 there was no service. Market traders took over the
  site, and people lived in old trains. A once-daily service to Tema began in January 2019 **[Source]**
  ([Wikipedia](https://en.wikipedia.org/wiki/Accra_Central_Station); Wikidata Q65053142 gives 1910 and 5.5487,
  -0.2109).
- July 2022 ([MyJoyOnline](https://myjoyonline.com/dead-in-our-tracks-government-cannot-tell-when-trains-will-work-in-accra-tema-and-nsawam))
  **[Press]**:
  - the clock tower no longer tells the time;
  - squatters sleep in a parked DMU and under coaches;
  - the rails are used as drying lines;
  - the yard manager's office has been taken over.
- No train ran on either old line from 20 Mar 2020 to the middle of 2022. Kantamanto, beside the station, is named as
  a place where the track is heavily built over **[Press]**
  ([Graphic, 6 May 2022](https://graphic.com.gh/news/general-news/accra-train-shuttle-fails-to-bounce-back-7-months-after-rehabilitation-completed.html)).
  The shuttle came back in July 2022 **[Press]**
  ([Graphic, 6 Sep 2022](https://www.graphic.com.gh/lifestyle/life/business-picks-up-along-accra-railway-line-following-resumption-of-services.html)).

**The building, from the map.**

- Relation r14435106 is 948 m², and its box is 61.8 × 19.5 m.
- The long walls run at 121° / 301°, parallel to the platform.
- It has two end wings about 15 m deep, and a front piece about 8.7 m wide that stands about 4.5 m out on the
  north-east (street) side.
- The platform runs along the south-west face. Outline in local metres, for whoever models it **[Ours]**:
  `(987.5,-6753.2) (960.2,-6736.7) (969.4,-6724.5) (991.0,-6737.9) (993.4,-6733.9) (997.3,-6736.3) (1000.8,-6738.4)
  (998.5,-6742.1) (1020.6,-6756.4) (1012.8,-6768.5)`.

**The building, from the pictures** (2019, `accra-central-2019-warofdreams.jpg`) **[Seen]**:

- one storey, long and low, under a corrugated sheet roof, sand to rust in colour;
- a deep veranda on square posts painted maroon (oxblood);
- walls in cream with a maroon dado;
- **the clock tower**, small and square, rising from the roof ridge:
  - a grey rendered base, then a stage of grey louvres;
  - a steep red pyramid roof with a spike on top;
  - on each face a small red-trimmed gable holding a round clock face, grey with age;
  - thin spikes at the gable tips;
- an entrance wing with a gable end and one big round arch, cream with a maroon rim;
- a small arcade of five round arches on maroon piers;
- in front, a bare laterite forecourt with rubble.

The 1914 view (`accra-central-1914-tna.jpg`) shows the station area from high ground **[Seen]**:

- a long, low, gabled goods shed of boards;
- behind it, a two-storey building with an upper veranda and fretwork rail.

Whether that building is today's station I could not tell. Today's is one storey.

**The platform and canopy.**

- The map says one covered platform, 180.5 m × 3.6 m, not suitable for wheelchairs **[Ours]**.
- In 2000 the canopy was a long run of corrugated sheets on steel I-beams and tube posts. Under it **[Seen]**
  (`accra-central-2000-platform-canopy-rce.jpg`):
  - the station wall, terracotta below and pale above, with grilled windows;
  - a concrete platform;
  - traders on reed mats and blue tarpaulins.
- In 1974 a lighter canopy of steel posts stood over a low platform, with an "ACCRA" board in black capitals on white
  on posts **[Seen]** (`accra-central-1974.jpg`).
- In 2020 there were two kinds of platform **[Seen]** (`accra-central-2020-botar-*.jpg`):
  - a low grey concrete platform beside blue and light-blue coaches;
  - a higher concrete platform with a coping edge, beside DMU 1312 and a sandcrete block wall painted cream and
    yellow.
- The 2020 "ACCRA" board is black capitals on cream, framed, on concrete posts, under a rusty Milo advertisement.
- A 2024 visitor found a single platform in use and no timetables posted **[Forum]**
  ([Trains to Beyond, Nov 2024](https://trainstobeyond.com/2024/11/21/2024-ghana-accra-station/)).

**Gates and tickets.**

- In Nov 2024, entry was through a gateway in the perimeter fence, and a platform ticket cost 50 pesewas **[Forum]**
  ([Trains to Beyond](https://trainstobeyond.com/2024/11/21/2024-ghana-accra-station/)).
- A later visit by the same writer **[Forum]** ([Trains to Beyond](https://trainstobeyond.com/return-to-accra/)):
  - a barrier of a wooden pole;
  - a ticket seller with a handheld machine, and a flat fare of 7 cedis;
  - the main gates locked at night, with the way out by a side gate.

**The yard.**

- In 2000, wide bare earth between the tracks, with traders. A big gabled goods shed and a tall office block stood
  behind **[Seen]** (`accra-central-2000-tracks-people-rce.jpg`).
- In 2019, behind Kantamanto **[Seen]** (`accra-kantamanto-2019-photoselasie.jpg`):
  - timber sleepers and rusty rails on pale granite ballast;
  - a crane and loose wheelsets;
  - an old concrete warehouse.
- In 2020 a rusty box wagon (no. 4642) stood with goats asleep under it, in front of a stained multi-storey wall
  **[Seen]**.
- A RailPictures caption mentions a turnout of 1908 at the station **[Photo]**
  ([RailPictures 252973](https://railpictures.net/photo/252973/); also [252600](https://railpictures.net/photo/252600/),
  which dates the station 1903, probably the line's year).

**The trains seen there.**

- An EMD diesel (GT18-LC2, no. 1679) with three second-class coaches and one first-class coach, built in Bautzen in
  1985 to 1987 **[Forum]** ([video, 10 Nov 2023](https://www.youtube.com/watch?v=4CRxOBFskY0)).
- Four blue-and-white coaches behind a GM diesel, with people riding on the locomotive **[Forum]**
  ([Trains to Beyond](https://trainstobeyond.com/return-to-accra/)).

**What happens there.**

- Traders are everywhere, with goods laid across the track. Fruit sellers work by the old engine shed **[Forum]**.
- Women with goods on their heads sell on the platform **[Forum]**.
- In 2016 a vlogger found the tracks "covered with skinny jeans", meaning second-hand clothes laid out on the sleepers
  **[Forum]** ([video](https://www.youtube.com/watch?v=i1UsRT-dwlA)).
- In 2022 people were sleeping in the parked trains **[Press]**.

**For the game [Mine].**

- Build the building as a landmark from the map outline and the 2019 front view.
- Build the clock tower as its own piece.
- Build the platform and canopy as a long kit of I-beams and tube posts.
- Fill the yard with stalls, mats and tarpaulins, old coaches and wagons as scenery, and people (Adam, by the
  crowd levels).

### 2.2 Odo (Odaw)

- In the map it is a stop called "Odo", 1.8 km north of Accra Central **[Ours]**:
  - platform 208 m × 8 m, running almost north to south;
  - a long, thin building, 37.5 × 4.9 m, along the platform.
- In 2018 Graphic called it a refurbished station near the Kwame Nkrumah Interchange. Squatters had taken over the
  waiting area, the corridors and the frontage. The station manager's office was the only part still in railway use.
  Reporters saw about 50 squatters. The chairs in the waiting area held their clothes and bags. The station master
  said the lights and other fittings were tampered with **[Press]**
  ([Graphic, 14 Mar 2018](https://www.graphic.com.gh/news/general-news/squatters-take-over-odaw-railway-station-in-accra.html)).
- In 2022, squatter settlements ran along the line through Odawna, Avenor, Abofu, Alajo, Tesano, Achimota and Dome.
  Traders ran lotto kiosks, chop bars, mobile money stands and second-hand clothes stalls from the sleepers
  **[Press]** ([Graphic, 6 May 2022](https://graphic.com.gh/news/general-news/accra-train-shuttle-fails-to-bounce-back-7-months-after-rehabilitation-completed.html)).
- At Circle, a few hundred metres north, the "ECOMOG Railway Lane" settlement of wooden structures lay along the
  line. A fire on 16 Nov 2026 destroyed hundreds of its structures. Police and soldiers cleared it on 25 Nov 2026,
  and one person died in the clash. The Regional Minister said the eviction is permanent **[Press]**
  ([Graphic, 25 Nov 2026](https://graphic.com.gh/news/general-news/one-dead-five-soldiers-injured-in-circle-railway-demolition-clash.html)).
  How close the settlement came to Odo's platform I could not tell.
- In 2020 the line at Circle, seen from a footbridge, was a single track and a siding in laterite and litter, with
  umbrellas and stalls right up to the rails, a billboard and buses **[Seen]** (`circle-odaw-2020-sagbley.jpg`). The
  two footbridges in the map at Circle are the likely spot **[Mine]**.
- No picture of the station building itself was found. Graphic's two 2018 pictures were too large to save under the
  400 KB limit.

### 2.3 Achimota

- In the map, "Achimota Junction" has a 114 m platform mapped as a line, no building, a 27 m footbridge, a 319 m
  siding, and crossovers between the two tracks **[Ours]**.
- The Tema branch joins this line facing north. A train from Tema to Accra must therefore come up to the crossovers
  and change ends **[Ours] [Mine]**. The 2019 timetable had trains wait at Achimota for 2 minutes (07:10 to 07:12),
  which fits a train that runs into the platform, changes ends and leaves **[Press] [Mine]**. The game's train turns
  back 192 m short of the platform without stopping (section 1.2).
- In 2019 **[Seen]** (`achimota-2019-seedeblay.jpg`):
  - a low platform of grey interlocking concrete pavers with a concrete kerb at the edge;
  - a green chain-link fence on bamboo or timber poles;
  - tall, slim grey lamp posts down the platform;
  - an "ACHIMOTA" board in black capitals on white, on two posts;
  - timber power poles;
  - passengers walking along the platform to the train.
- The sleepers here were over 100 years old, steel and timber, rusted and rotten. Many had sunk into the soil with no
  ballast under them **[Press]**
  ([Yen](https://yen.com.gh/ghana/209886-old-photos-train-stations-ghana-where-they-were-located/)).
- In Feb 2025 a rider from Baatsona named Achimota as a stop on the way to Accra Central **[Forum]**
  ([video](https://www.youtube.com/watch?v=Dbpam_gr-mg)).

### 2.4 Dome, and the rest of the Nsawam line

- Dome is mapped only as an approximate point, with no platform or building **[Ours]**.
- Amasaman, Adjen Kotoku and Nsawam are outside the game's area.
- The line to Nsawam was completed and inspected by the President in Dec 2018 **[Press, summary only]** (presidency
  news page, no longer online). No
  trains ran on it from 20 Mar 2020 **[Press]** (Graphic, 6 May 2022, above).
- Whether passenger trains run on it in Dec 2026, I could not find.
- No picture of Dome was found. Build it last, as an old-line halt with the kit, once its place is known.

### 2.5 Baatsona

- In the map: a platform of 121 m × 9 m running east to west, and a building of 29.2 × 12.6 m on its north side
  **[Ours]**.
- It is one of the original halts, with Odawna, Achimota and Asoprochona, from 2007 to 2011 **[Press, via a blog]**
  ([2011](https://lucyadoma.blogspot.com/2011/01/grcl-opens-4-more-stops-for-shuttle.html)). It was among the stops
  rehabilitated in 2012 **[Press, via a blog]**
  ([2012](https://dellarussel.blogspot.com/2012/07/tema-railway-project-on-course.html)).
- In the 2019 timetable, "Batchona" was a 2-minute stop **[Press]**.
- In Feb 2025 a rider boarded here for Accra **[Forum]** ([video](https://www.youtube.com/watch?v=Dbpam_gr-mg)).
- No picture was found. Use the old-line halt kit with Asoprochona's look (the nearest station photographed) until
  Street View is checked **[Mine]**.

### 2.6 Addogonno, and the halts added in 2011

- In the map: a station point only, 45 m from a level crossing **[Ours]**.
- In Jan 2011 four new stops were opened: Nungua, Adegonor (Nungua Junction), Shangri-La and Dzorwulu. They were added
  to the old Odawna, Achimota, Batsonaa and Asoprochona. Platforms and staircases were built, and sheds were promised
  **[Press, via a blog]** ([2011](https://lucyadoma.blogspot.com/2011/01/grcl-opens-4-more-stops-for-shuttle.html)).
- The 2019 announcement also names Nungua Barrier (Mile 11), Addogonno (Mile 9), Airport and Abelenkpe **[Press]**.
- A 2025 rider named Spintex/Airport and Dzorwulu as stops **[Forum]**. One conductor explained the difference
  between a "halt stop" and a "station stop" **[Forum]**
  ([summary of a Feb 2025 video](https://magica.com/youtube-summarizer/exploring-ghana-by-train-a-first-time-experience-o3F1T3eJRss)).
- So the line has more halts than the map shows. Only Addogonno is mapped; Dzorwulu, Airport, Shangri-La and Nungua
  are not **[Mine]**.
- For the game, a halt can be just a short paved strip with a name board **[Mine]**.

### 2.7 Asoprochona

- In the map: a platform of 117 m × 3.6 m, a building of 30.1 × 12.3 m, and a gate **[Ours]**.
- The first phase of the Accra to Tema service, to Asoprochona, was opened in Dec 2007 **[Press]**
  ([MyJoyOnline](https://myjoyonline.com/life-returns-to-accra-tema-railway-line)). The station was rehabilitated in
  2012 **[Press, via a blog]**.
- In Feb 2019 **[Seen]** (`asoprochona-2019-seedeblay.jpg`):
  - red-brown interlocking pavers with a light grey concrete coping strip at the edge;
  - a modern flat cantilever canopy with a white fascia;
  - a white lamp post;
  - an "ASOPROCHONA" board in black capitals on white with a grey border, on two posts;
  - a mesh fence, and rails beside a ramp;
  - DMU 1309 at the platform.
- In 2026 a new informal crossing about 500 m away worried the press. See `02-level-crossings.md`.

### 2.8 Tema Harbour (the old line's end)

This is the same station as 3.1. "Tema" in the 2019 timetable (06:10 to 06:12) and "Tema Main" in 2012 are very
likely this station **[Mine]**. In 2012 the main harbour station was being rehabilitated for $4.8 m, with shops, a car
park with CCTV and a crossing for pedestrians **[Press, via a blog]**
([2012](https://dellarussel.blogspot.com/2012/07/tema-railway-project-on-course.html)).

### 2.9 Tema Fishing Harbour

- In our extract it has a platform of 125 m × 5.6 m and a long, thin building of 47.4 × 5.4 m **[Ours]**.
- Deleted from live OSM on 19 Oct 2026 (section 1.1).
- The 2019 announcement names it as a stop **[Press]**.
- Not on the 2025 timetable **[Press]**.
- No picture was found.
- **Do not build it until its state is known.** Take it out of the new line's stops **[Mine]**.

### 2.10 Community 1

- In the map: live platform 190 m × 7.1 m, building 24.7 × 13.4 m **[Ours, live OSM]**.
- In 2012 a 4 km line from Tema Harbour to Community One (Japan Motors) was being built for $9.4 m by Amandi Holdings
  for the railway authority **[Press, via a blog]**
  ([2012](https://dellarussel.blogspot.com/2012/07/tema-railway-project-on-course.html)).
- In 2019 the morning train started here at 06:00, and the evening train ended here at 19:22 **[Press]**
  ([MyJoyOnline](https://www.myjoyonline.com/see-the-schedule-for-the-new-accra-tema-train-service/);
  [Citi Newsroom, 29 Jan 2019](https://citinewsroom.com/2019/01/temporary-free-train-rides-begin-on-accra-tema-railway-photos/)).
- No picture was found. See 3.2 for why it may now be a new-line station.

---

## 3. The new line (standard gauge, 1,435 mm)

**The whole line.**

- 97.7 km from Tema to Mpakadan. It was opened on 22 Nov 2024 at the Tema railhead, opposite the Golden Jubilee
  Terminal **[Press]**
  ([Graphic](https://www.graphic.com.gh/news/general-news/tema-mpakadan-97-7-kilometer-standard-guage-railway-line-inaugurated.html)).
- Graphic lists its stations as Adome, "Kpone" (very likely Kpong), Doryumu, Shai Hills, Afienya, Ashaiman, Tema
  Industrial Area and Tema Port, with railheads at Mpakadan and Tema Harbour.
- The contractor, Afcons, says the line has 7 passenger stations, 2 railheads, 4 rail bridges, 11 road-under bridges,
  22 road-over bridges and a 300 m bridge over the Volta **[Source]**
  ([Afcons](https://prnewswire.com/in/news-releases/president-of-ghana-commissions-critical-railway-line-built-by-afcons-302316256.html)).
  Another source says 6 stations and a freight terminal by the port **[Press]**
  ([Railway Technology](https://www.railway-technology.com/projects/tema-mpakadan-railway-project-ghana/)).

**The service.**

- Paid service began on 1 Oct 2025 **[Press]**
  ([Graphic](https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html)):

  | Stop | Time |
  |---|---|
  | Tema Harbour | dep. 09:00 |
  | Tema Industrial Area | about 6 minutes later |
  | Ashaiman | about 6 minutes after that |
  | Afienya | arr. 09:39 |

- Fares: GH¢15 from Tema to Afienya, GH¢25 from Afienya to Adome, GH¢40 for the whole trip.
- About 4,822 passengers a week in Dec 2025 **[Press, summary only]**
  ([Rainbow Radio](https://rainbowradioonline.com/2025/12/08/tema-mpakadan-rail-service-carries-4822-passengers-weekly-in-air-conditioned-comfort-ceo-rda/)).
- Fares are paid with a "Tap 'n' Go" smart card, GH¢10 to buy, tapped at the station gate **[Forum]**
  ([video, Aug 2026](https://www.youtube.com/watch?v=1D5sGhwUMvE)).
- Stones have been thrown at trains. A railway manager was beaten at Ashaiman on 11 Nov 2025 **[Press, summary only]**
  ([StarrFM](https://starrfm.com.gh/ashaiman-ghana-railway-manager-beaten-and-hospitalised-after-tema-train-attack/)).

### 3.1 Tema Harbour (railhead)

- In the map: two platforms of 254.6 × 8.0 m and 233.8 × 7.1 m, about 18 m apart, a building of 31.9 × 12.3 m, a
  switch and a standard-gauge siding **[Ours]**. Which platform serves which gauge I could not tell from the map.
- At the opening in Nov 2024 **[Seen]** (`tema-harbour-2024-graphic-train1.jpg`, `-train2.jpg`):
  - three tracks on pale granite ballast and concrete sleepers;
  - a precast concrete panel wall, about 2.4 m high by eye, of horizontal panels between posts, with stacked
    containers beyond;
  - a tall floodlight mast;
  - a high platform, about level with the train floor, of grey pavers with a light concrete coping and a sloped end
    ramp;
  - short white posts at the platform end.
- On the first day of paid service, probably here **[Seen]** (`tema-harbour-platform-2025-graphic.jpg`):
  - passengers stepping straight into the train;
  - a concrete canopy with beams on square pale columns;
  - grey pavers and a light coping, with no yellow line visible in this shot;
  - a long steel truss bridge across the tracks in the distance;
  - staff in hi-vis vests marked "GHANA RAILWAY DEVELOPMENT AUTHORITY".
- A Jan 2026 vlog has chapters on the station, buying tickets, a walk round the station and the line's official map
  **[Forum]** ([video](https://www.youtube.com/watch?v=ufRFXTtqhc0)). Its pictures were not looked at.

### 3.2 Tema Industrial Area

- On the 2025 timetable, about 6 minutes from Tema Harbour **[Press]**. Not mapped anywhere, live OSM included.
- **My guess, not confirmed:** it is the Community 1 site, rebuilt **[Mine]**. The reasons:
  - Ashaiman is 7.9 km from Tema Harbour along the line, and the timetable puts the Industrial Area halfway in time.
    That points to 3 to 5 km out, and Community 1's platform is at 3.3 km.
  - Community 1 sits by Tema's industrial area.
  - The edit that added Afienya and Ashaiman also lengthened Community 1's platform to 190 m, close to the new
    stations' platforms.
- Checking Street View at Community 1 would settle it.

### 3.3 Ashaiman

- Mapped the same way as Afienya: one platform about 246 m long, a 28 m covered piece by the building, and a building
  of 26.0 × 19.5 m **[Ours, live OSM]**.
- A footbridge of 63 m stands 210 m away.
- The first containers were handled here in Aug 2026 **[Forum]** ([video](https://www.youtube.com/watch?v=nx0a23N8rDc)).
  A Nov 2026 vlog walks round the station **[Forum]** ([video](https://www.youtube.com/watch?v=krO-riz5KsE)). Neither
  video's pictures were looked at.
- No picture was saved. Same design as Afienya, very likely **[Mine]**.

### 3.4 Afienya

- In the map: one platform about 259 m long running north to south, with the middle 28 m covered, beside a building
  of 33.0 × 13.8 m **[Ours, live OSM]**.
- The station was nearly complete in Dec 2022, when the road bridge over the line at Afienya was opened **[Press]**
  ([MyJoyOnline](https://www.myjoyonline.com/akufo-addo-commissions-afienya-road-over-bridge-on-tema-mpakadan-railway-line/)).
- From four pictures of 1 Oct 2025 (`afienya-2025-graphic.jpg`, `afienya-2025-pulse.jpg`, `afienya-2025-yen.jpg`,
  `new-line-platform-2025-pulse.jpg`) **[Seen]**:
  - **Platform:** level with the train floor. Herringbone pavers in terracotta and grey, a light concrete coping
    about 0.5 m wide, and a yellow band about 0.3 m wide about 0.5 m in from the edge (all by eye, against people's
    feet).
  - **Canopy:** steel, on grey tube columns, with lattice trusses under a maroon sheet roof and a maroon fascia. It
    stands out from the building over the middle of the platform.
  - **Signs:** an "AFIENYA" board hung from the canopy, black capitals on white in a dark frame, in a plain bold
    sans-serif. An "EXIT" sign with an arrow on the building wall.
  - **Building:** cream render, a red band at the top, rough stone cladding at the foot, and a red fire cabinet by the
    door.
  - **Boundary:** a precast concrete panel wall, the same kind as at Tema Harbour.
  - **Train:** unit 002 at the platform.
  - **People:** staff in hi-vis vests and green GRDA shirts. No traders or benches in these shots.

### 3.5 Shai Hills and beyond

Shai Hills is mapped with a building of 31.4 × 10.7 m, 1.8 km beyond the game's northern edge **[Ours, live OSM]**.
Doryumu, Kpong, Akuse and Adome are further on. A vlogger's excursion via Ashaiman, Afienya, Shai Hills, Doryumu,
Kpong, Akuse and Adomi shows them **[Forum]** ([video](https://www.youtube.com/watch?v=l3TzB5j5wcU)).

### 3.6 What the new stations share (the kit) **[Mine]**

| Part | Size or look | Mark |
|---|---|---|
| One side platform | about 250 m long (246 and 259 m) | **[Ours]** |
| Covered piece | 28 m, beside the building | **[Ours]** |
| Building | 26 × 19.5 m or 33 × 13.8 m | **[Ours]** |
| Platform surface | high, herringbone pavers, light coping, yellow band | **[Seen]** |
| Canopy | steel lattice, maroon roof | **[Seen]** |
| Signs | hanging name board, "EXIT" signs | **[Seen]** |
| Building finish | cream render with a red top band and a stone foot | **[Seen]** |
| Boundary | precast panel wall | **[Seen]** |
| Entry | ticket gate with card readers | **[Forum]** |

Tema Harbour differs: two platforms and a concrete canopy on square columns. The Pesa Link II is 43.7 m long, so the
platforms are almost six train lengths long. Model the full platform, but put the life (people, lights, signs) near
the canopy.

---

## 4. What all the stations have in common, for the look

**Name boards.** Every name board seen, old and new, is plain black capitals on white or cream, in a plain bold
sans-serif, in English only **[Seen]**. The exact typeface is not known.

| Line | How the board is mounted |
|---|---|
| Old line | on two posts at the platform's end or middle |
| New line | hung from the canopy |

**Platforms.**

| Line | Look | Mark |
|---|---|---|
| Old line | low, a step or more below the coach floor (by eye). Concrete, grey pavers or red-brown pavers, with a concrete kerb or coping. No yellow line seen. Accra Central also has one higher platform with a coping. | **[Seen]** |
| New line | level with the floor. A coping and a yellow band. | **[Seen]** |

**Canopies.**

| Station | Canopy |
|---|---|
| Accra Central | corrugated sheets on I-beams and tubes |
| Asoprochona | flat cantilever with a white fascia |
| Tema Harbour | concrete on square columns |
| Afienya | steel lattice with a maroon roof |

Achimota had none in the 2019 picture **[Seen]**.

**Lighting.** Slim lamp posts on the old line's platforms (grey at Achimota, white at Asoprochona). A tall floodlight
mast at Tema Harbour. The new canopies' own lights were not seen **[Seen]**.

**Fences and gates.**

| Station | Boundary |
|---|---|
| Achimota | chain-link on poles |
| Asoprochona | mesh |
| Tema Harbour and Afienya | precast concrete panel walls |
| Accra Central | a perimeter fence with a gateway and a pole barrier **[Forum]** |

All other rows are **[Seen]**.

**Benches and waiting rooms.** None were seen in the pictures. Odaw had waiting-room chairs in 2018 **[Press]**. A
RailPictures photo at Accra shows a girl on a bench **[Photo]** ([252973](https://railpictures.net/photo/252973/)).

**Life.**

- Old line: traders on mats and tarpaulins, stalls, umbrellas and kiosks up to the rails, second-hand clothes on the
  sleepers, head-pan sellers on the platform, squatters' wooden structures along the line, goats.
- New line: staff in hi-vis vests and GRDA green shirts, passengers with bags, no traders seen.
- Peak hours bring the crowds. In 2022 traders said they set up by the line because the markets had no room, and
  that "the boarders come here at peak hours" **[Press]**
  ([Graphic, 6 Sep 2022](https://www.graphic.com.gh/lifestyle/life/business-picks-up-along-accra-railway-line-following-resumption-of-services.html)).

**The old line's train.**

- In 2019 a 6-car DMU carrying up to 600 people, 360 seated **[Press]** (Citi Newsroom, 29 Jan 2019).
- In 2022, twice a day: from Tema at 06:15, and from Accra at 17:00 **[Press]**.
- Fares were 10 cedis first class and 8 economy in 2025 **[Forum]**.
- It was stopped for repairs from 12 to 18 Aug 2025 **[Press]**
  ([MyJoyOnline](https://www.myjoyonline.com/accra-tema-shuttle-suspended-for-repairs-to-reopen-on-18-august/)).

---

## 5. The order to build them in **[Mine]**

1. **Accra Central.**
   - The one heritage building.
   - The old line's terminus, where the game's train already stops.
   - The richest references: ten pictures from 1914 to 2020, and the full outline in the map.
   - Its yard and traders carry the old line's look.
2. **Tema Harbour.**
   - Both lines meet there, and the new train starts there.
   - Two long platforms, a concrete canopy, a panel wall and a mast, seen in three pictures.
3. **Afienya, as the new-line kit.**
   - The best-photographed new station, with its shapes in live OSM.
   - Built once, it is reused at Ashaiman, at Tema Industrial Area once that is found, and at Shai Hills should the
     area ever grow.
4. **Ashaiman.** The kit placed on its own OSM shapes.
5. **Achimota, as the old-line halt kit.**
   - The best old halt picture.
   - The route has to be fixed there anyway (the train changes ends there), so do both at once.
6. **Odo, Baatsona, Asoprochona.** The halt kit on their own OSM shapes, with Asoprochona's canopy and pavers.
7. **Community 1.** After its role is known: an old-line terminus, or the new line's Industrial Area.
8. **Addogonno, then Dome**, as name-board halts. Dome waits until its true place is known.

This differs from the order in `00-what-is-needed.md` (Accra Central, Tema Harbour, Achimota, Community 1, then the
halts) in two ways. Afienya moves up, because its kit is used three or four times and has the best modern
references. Community 1 moves down, because no picture of it was found and its line is uncertain.

Before any station: refresh the OSM extract (section 1.1) and fix the stops on both routes (section 1.2).

---

## 6. What I could not find

- **Street View**: not looked at (no browser allowed). The coverage at each station, and what each station looks like
  today from the street, are unchecked.
- **Platform heights** in millimetres, old or new. No Ghana platform standard, GRDA design document or Afcons
  drawing was found. The heights here are by eye.
- **Station drawings**: no plan, section or elevation of any station. The Afcons and GRDA pages show only finished
  pictures.
- **Pictures** of Baatsona, Addogonno, Community 1, Tema Fishing Harbour, Tema Industrial Area, Ashaiman and Dome. Of
  Odo, only the line at Circle; Graphic's 2018 pictures of the station were over the size limit.
- **Where Tema Industrial Area station is.** Not mapped, and no address found. The Community 1 guess is mine.
- **Why Fishing Harbour was deleted** from OSM, and whether the station stands.
- **Whether the old lines run in Dec 2026.** The latest found: the Accra to Tema shuttle was to resume on 18 Aug 2025.
  For the Nsawam line, nothing after 2020.
- **How the Tema trains use Achimota**: whether they run into the platform and change ends, as the track layout and
  the 2-minute stop suggest. Not stated anywhere I found.
- **Footbridges**: whether any station has a footbridge between platforms. The map shows one at Achimota and one near
  Ashaiman, and none at Tema Harbour. The truss in the Tema Harbour picture may be a road or conveyor bridge.
- **Typeface and colours of the signs**, beyond black on white. GRDA's own signage rules were not found.
- **Lighting at the new stations at night**, benches, ticket offices inside, toilets, timetables on boards: not seen.
- **Accra Central's interior**, and whether the 1914 two-storey building is the same station.
- **Pages that would not open**: the presidency's Nsawam line page (404), Graphic's 2019 relaunch article (404),
  Modern Ghana (403), GhanaWeb (a challenge page), a TU Delft study and a thesis on Accra's railway (over 10 MB).

---

## What a game needs from this

1. A fresh OSM extract with the new stations, then routes whose stops are:
   - Accra Central, Odo, Achimota (change ends), Baatsona, Addogonno, Asoprochona, Tema Harbour, Community 1 (old);
   - Tema Harbour, Tema Industrial Area, Ashaiman, Afienya (new).
2. **Accra Central** as a landmark: the map outline, the veranda, the clock tower, the arched entrance wing, the long
   platform canopy, and the yard with traders and old rolling stock.
3. **A new-line kit**: about 250 m of high platform with coping, yellow band and herringbone pavers, a 28 m steel
   canopy with a maroon roof, a hanging name board, a cream building with a red band, panel walls and ticket gates.
   Placed at Afienya and Ashaiman, and at Tema Industrial Area once found.
4. **Tema Harbour**: two long platforms, a concrete canopy, panel walls and a floodlight mast.
5. **An old-line halt kit**: a low paver platform with a kerb, a name board on two posts, slim lamp posts, a
   chain-link fence, and an optional flat canopy. Placed at Achimota, Odo, Baatsona, Asoprochona and Community 1, and
   as name-board-only halts elsewhere.
6. **Life by line**: traders and stalls on the old line, and staff and passengers on the new. Adam people, by
   the crowd levels.
7. Each station is a handful of models used once each, plus two kits used several times. They fit the "one of each"
   rule. Their cost is still to be designed and measured under `perf-gate` before any is built.
