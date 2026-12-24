# Railways research 01: the track itself, on the lines inside the game

Web research, 10 Dec 2026. No code or game data was changed. The question, in Kobina's words: "our railways tracks
and sleepers look basic and the ballast look darker than it should ... AAA is the goal". This file is item 1 of
section 2 in `00-what-is-needed.md`: the rails, sleepers, fastenings, ballast, formation and trackside of the railways
inside the game, so that section 4 of that file (the track on High and Ultra) and the data fixes in section 3 can be
built from facts. Level crossings are file 02, stations file 03.

The lines inside the game (the detailed city is 5.52 to 5.70°N by 0.32 to 0.12°W, plus the east from Nungua to
Afienya, up to 5.83°N; `docs/ARCHITECTURE.md`):

- **The old Cape-gauge lines (1,067 mm)**, built 1908 to 1912 as far as Nsawam, and about 1954 (the Tema branch):
  - the **main line** (the "Eastern Line" to Kumasi) from Accra Central past Kantamanto, Circle (Odaw), Avenor and
    Achimota to Dome, Pokuase and Amasaman, where the game ends (Nsawam itself, at 5.81°N, is outside);
  - the **Tema branch** from the junction near Achimota east past Dzorwulu, the airport, Baatsona, Sakumono and
    Community 1 to Tema Harbour. GRCL's 2013 table gives it 23.7 km.
- **The new standard-gauge line (1,435 mm)**, Tema to Mpakadan, built by Afcons 2018 to 2024: in the game from Tema
  Harbour past Tema Industrial Area and Ashaiman to Afienya, about 20 km of its 97.7 km.

## How to read the marks

- **[Source]**: an agency, a contract, a contractor, a standard or a manufacturer said it. **[Source, summary only]**:
  I saw only a search engine's summary of the page, not the page itself.
- **[Press]**: a journalist reported it. **[Press, summary only]**: as above.
- **[Forum]**: a rider's or enthusiast's post, or an unofficial study or wiki-style site.
- **[Photo]**: a caption or a description of a picture I did not open.
- **[Seen]**: I looked at the picture myself. The pictures are in `docs/screens/rail/refs/track/` (git-ignored), listed
  with their pages and licences in its `sources.md`, and named in brackets, for example (c03). Sizes and colours read
  off a picture are marked "by eye" or "from the photo".
- **[OSM]**: OpenStreetMap, read through the public Overpass server on 10 Dec 2026.
- **[Rumour]**: said somewhere without backing.
- **[Mine]**: my own inference, estimate or arithmetic.

Plainly, before anything else:

- **The best source is a 2013 Ghana Railway Master Plan annex**, which quotes the railway company's own track tables
  (section 2). It describes the old lines in detail. Nothing that detailed was found for the new line: Afcons' pages
  refuse automated reading, and no drawing, tender or specification for its track is online. For the new line, the rail
  section, the sleeper size and the ballast cross-section are **not confirmed**; the photos show what kind of track it
  is, and the numbers given are the usual ones for that kind, marked [Mine].
- **I could not look at Google Street View** (not allowed to run a browser). Section 6 lists the places a later session
  should look at.

---

## 0. The short answer

1. **Two different tracks, not one.** The old line is light, jointed rail: British flat-bottom rail of 60 or 80 lb a
   yard (30 or 40 kg/m) in short lengths bolted together with 4-bolt fishplates, sitting straight on steel trough
   sleepers or hardwood sleepers about 0.71 m apart, held by keys, clips or spikes **[Source]**. The new line is heavy,
   welded rail on grey concrete sleepers about 0.6 m apart, held by looped spring clips of the Pandrol e-clip kind
   **[Seen, Mine]**. *For the game:* two track kinds with their own rail, sleeper and clip models; fishplated joints and
   their click only on the old line.
2. **The gauges are 1,067 mm and 1,435 mm, and the sleepers differ in length.** The old line's hardwood sleeper is
   1,981 x 254 x 127 mm **[Source]**; a standard-gauge concrete sleeper is usually 2.6 m long **[Mine]**. *For the
   game:* today's 2.5 m sleeper is too long for the old line by half a metre and a little short for the new one. The
   gauge bug (`roads.py` drawing the new line at 1,067 mm) has to be fixed first.
3. **The ballast is grey crushed rock, mid grey, not dark.** In daylight photos the new line's fresh ballast averages
   about sRGB 120 to 160 per channel, a neutral to slightly warm grey (n01, n02, n08) **[Seen, from the photo]**.
   *For the game:* this backs Kobina's eye: lift the ballast to a mid grey, and do not tint it darker on either line.
4. **In the city the old line's ballast has all but gone under red-brown earth.** At Circle, Dzorwulu and Kantamanto
   the ground is level with the foot of the rail or the top of the sleepers, a few grey stones show, and plastic
   sachets, bottles and paper lie between the rails (c01, c05, c06, c08) **[Seen]**. Out of the centre, where the track
   was renewed, it is clean grey stone with steel sleepers flush in it, dry grass at the edge (c03) **[Seen]**. *For
   the game:* the old line needs a "buried" look along built-up stretches: earth fill to the sleeper tops, scattered
   stones, litter, with the clean look only where the track is open. The new line is clean everywhere.
5. **Rails are rust brown on the sides on both lines.** The top of the head is bright grey where trains run (the new
   line; the Accra to Tema line in the city) and rusty all over on track that has not seen a train for a while
   (c03, c08, n01, n08) **[Seen]**. *For the game:* a rust-brown rail with a polished band, the band's strength a value
   per line (strong on the new line, weaker on the Tema branch, almost none on the Nsawam line).
6. **The old line runs at street level through markets.** Kiosks, umbrellas, tyre stalls and containers stand 1 to
   5 m from the rail; people walk along and across it, dry clothes on the rails, lay out secondhand clothes for sale
   (c01, c02, c05, c06, c07) **[Seen, Press]**. The new line is on its own banks and cuttings, with 33 road bridges
   over or under it along its whole length, mostly unfenced; people still walk on it **[Source, Seen, Press]**. *For the game:* the old line's corridor
   is a place full of street life (traders, walkers) and must be built with it; the new one is an engineered railway.
7. **Signals: few or none working on the old line, modern ones contracted on the new.** In 2013 the old network's
   colour-light signals were "defective and not used"; crossings are kept by men with gates or a red flag **[Source]**.
   A semaphore stood near Tema in 2010 (c10) **[Seen]**. The new line's 2016 contract specifies colour-light signals,
   electric point motors, axle counters, computer interlocking and ETCS Level 1 **[Source]**, but none show in the
   photos and I could not confirm what was built. *For the game:* colour-light signals and point motors on the new
   line; on the old line, at most a few derelict semaphores and hand levers.
8. **The Nsawam line is in poor shape today.** It was rebuilt in 2018 to 2019 with 23,000 new treated timber sleepers
   among the old ones **[Press]**; rails were stolen near Achimota in 2024 and service has been stopped since
   **[Press]**; in 2026 the railway workers' union says those timber sleepers "have since deteriorated" **[Press]**.
   *For the game:* the Nsawam line is drawn as a neglected track: mixed and rotten sleepers, rust, weeds, perhaps a
   gap of missing rail near Achimota if Kobina wants the truth of it.

---

## 1. Numbers for the game, in one table

Sizes marked [Mine] are the usual values for that kind of track, to be used until a Ghanaian source or Street View
says otherwise.

| | Old line (Cape gauge) | New line (standard gauge) |
|---|---|---|
| Gauge | 1,067 mm **[Source]** | 1,435 mm **[Source]** |
| Rail | 80 lb/yd (BS 80A, 39.8 kg/m) on the Tema branch; 60 or 80 lb/yd on Accra to Osino (the Nsawam line) **[Source]** | not confirmed: 60 kg/m in the Master Plan's standard **[Source]**; use 60E1 (UIC 60) **[Mine]** |
| Rail section | BS 80A: 133.35 mm tall, head 63.50 mm, web 13.10 mm, foot 117.47 mm **[Source]** | 60E1: 172 mm tall, head 72 mm, web 16.5 mm, foot 150 mm, 60.2 kg/m **[Source, summary only]** |
| Rail centres (for modelling) | 1,067 + 63.5 = about 1,130 mm **[Mine]** | 1,435 + 72 = about 1,507 mm **[Mine]** |
| Joints | 4-bolt fishplates; square joints on straights, staggered on curves **[Source]**; rail length not found (18.3 m, 60 ft, as a default **[Mine]**) | welded; thermit welding sets in the contract **[Source]**; insulated or bolted joints only at points and signals **[Mine]** |
| Sleepers | steel trough sleepers ("BS80") and hardwood 1,981 x 254 x 127 mm; concrete at some stations (c12) **[Source, Seen]** | prestressed concrete monoblock, made in Ghana by Afcons **[Press, Seen]**; 2.6 m x about 0.25 to 0.30 m **[Mine]** |
| Spacing | about 714 mm, about 1,400 a km **[Source]** | about 0.6 m by eye (n08), about 1,670 a km **[Seen, Mine]** |
| Fastening | rail straight on the sleeper, no base plate; keys, ABK or Pandrol clips on steel, dog spikes or elastic spikes on wood **[Source]** | looped spring clip, Pandrol e-clip shape, dark blue-grey (n03, n08) **[Seen]**; pads not visible |
| Ballast | stone 19 to 51 mm; 305 mm under the sleeper, shoulder 152 mm past the sleeper end **[Source]**, so a crest about 2.3 m wide **[Mine]**; in the city mostly buried | grey crushed rock, crest about level with the sleeper tops **[Seen]**; depth and shoulder not found (about 300 mm and 400 mm **[Mine]**) |
| Formation | at ground level in the city; laterite fill **[Press, Seen]** | 7 m wide **[Source, summary only]**; on banks and in cuttings with stone-pitched drains in cuttings **[Source]** |
| Colours from photos | renewed ballast warm grey about sRGB 130, 117, 98 (c03, evening); yard ballast pale about 203, 186, 154 (c04, hard sun); earth fill about 168, 125, 97 (c01) and 104, 82, 70 (c08); weathered timber about 170, 139, 105 (c04) **[Seen, from the photo]** | fresh ballast about sRGB 121, 115, 111 (n01) to 140, 137, 133 (n08) and 160, 145, 138 (n02) **[Seen, from the photo]**; concrete sleepers pale grey |

The colours are averages over small patches of phone and camera photos, after the camera's own processing. They are
targets for the finished picture in similar light, not albedo values, and they vary by a third with the light.

---

## 2. The old Cape-gauge lines

### 2.1 Rail

- The network's track is "1067mm gauge conventional track", "standard flat-bottom rail sections, steel or wooden
  sleepers and stone ballast" **[Source]**: Ghana Railway Master Plan, Annex 2 (Environmental and Social Management
  Framework), Dec 2013, sections 4.2 to 4.4, quoting GRCL and IRCON tables
  ([PDF](https://new-ndpc-static1.s3.amazonaws.com/CACHES/PUBLICATIONS/2016/05/03/Ghana+MP-Final_Annex+2-ESMF.pdf)).
  All of the facts in 2.1 to 2.5 marked [Source] come from it unless another link is given.
- Rails on the network are 30, 37.5, 40 and 45 kg/m, which it calls the British and American 60, 75, 80 and 90 lb/yd
  sections **[Source]**.
- Its table 4.2, per stretch inside the game **[Source]**:

  | From | To | Length | Rail (lb/yd) | Sleepers | Fastening |
  |---|---|---|---|---|---|
  | Accra | Osino | 122.4 km | 60/80 | wood/steel | rigid/elastic |
  | Achimota Junction | Tema | 23.7 km | 80 | wood/steel | rigid/elastic |

  So the Tema branch is 80 lb rail; the Nsawam line inside the game is 60 or 80 lb, the table does not say which
  where.
- BS 80A (now called 39E1) is 39.77 kg/m, 133.35 mm tall, with a 63.50 mm head, a 13.10 mm web and a 117.47 mm foot
  **[Source]**: British Steel's rail profile sheet
  ([summary](https://britishsteel.co.uk/media/slclk3yd/rail-profiles-and-grades-160725.pdf), seen as a search
  summary only). BS 60A is about 30 kg/m and 114 mm tall **[Mine, from memory, not checked]**.
- Older colonial track was lighter still: 50 lb/yd on the first trunk line and 45 lb/yd (22.5 kg/m) on the Accra to
  Mangoase line, the first part of today's Nsawam line **[Forum]**
  ([steamlocomotive.com](https://www.steamlocomotive.com/locobase.php?country=Ghana&wheel=4-8-0&railroad=gc)).
  Whether any of that is still in the track is not known.
- What it looks like: rust orange-brown on the head sides, web and foot. On the busy Accra to Tema stretch at Circle
  the top of the head is bright steel grey (c06, c08); on the Dzorwulu stretch in 2020, and on the Kantamanto yard
  tracks, it is rusty all over with only a faintly lighter top (c03, c04) **[Seen]**.

### 2.2 Joints

- "Rails are joined using 4-bolt fishplates" **[Source]**. "The practice is to maintain square joints on straight
  tracks and staggered joints on curves" **[Source]**.
- A few 60 ft (18.3 m) and 120 ft (36.6 m) welded strings were tried on the Western and Eastern lines with thermit
  welding **[Source]**. So the old lines are jointed track, with the odd short welded length.
- In 2014 a reporter on the Nsawam line saw "countless rusted and loose bolts and nuts" at the joints, and a train
  waited 45 minutes at Kotoku for loose joints to be fixed **[Press]**: Graphic, "Looming danger on the rails", 12 Nov
  2014 ([page](https://www.graphic.com.gh/features/features/looming-danger-on-the-rails.html)).
- The length of the rails between joints was not found.

### 2.3 Sleepers

- "Two main types of sleepers are used, namely steel sleepers BS80 and domestic hardwood sleepers 127 x 254 x
  1981mm" **[Source]**. Steel was once the standard; then locally sourced hardwood was preferred; by 2013 the trend was
  turning back because hardwood that lasts 20 years could no longer be found **[Source]**.
- Hardwood sleepers are seasoned, drilled for spikes and treated with chemicals at a sleeper plant near Kojokrom
  **[Source]**.
- Spacing: "an average spacing of about 714mm, or about 1400 sleepers per track kilometer", steel and wood alike
  **[Source]**.
- "BS80" seems to name the rail the steel sleeper is made for; its own size was not found. By eye, the steel sleepers
  at Dzorwulu are flat plates with turned-down edges, the same grey-brown as the dust, flush with the top of the ballast
  (c03) **[Seen]**. A steel sleeper for this gauge is about 2.0 m long **[Mine]**.
- **Timber** is what the 2018 rebuild of the Nsawam line laid: Graphic speaks of "laying the wooden slabs and
  subsequently the tracks" at Accra Central **[Press]**
  ([6 Jun 2018](https://graphic.com.gh/news/general-news/rail-rebuilding-begins-accra-nsawam-stretch-to-bounce-back-soon.html)),
  and its photo at Avenor shows new light-brown sawn sleepers laid on bare earth, men lifting rail with tongs (o01)
  **[Seen]**. GRCL says the rebuild used "23,000 treated wooden sleepers" and 50,000 m3 of ballast **[Press]**
  ([MyJoyOnline, 14 Jul 2020](https://myjoyonline.com/accra-nsawam-railway-line-not-a-newly-constructed-track-grcl)).
- **Mixed sleepers**: 23,000 sleepers over about 40 km is about 575 a km, against 1,400 a km in the track **[Mine]**.
  So the rebuild replaced about four sleepers in ten and kept the rest: the Nsawam line is a mix of old steel, old
  timber and 2018 timber. The 2014 reporter saw "metal and wooden sleepers" lying in water **[Press]**. In 2008 steel
  sleepers on the Dome to Amasaman stretch were stolen and "replaced with wooden ones" **[Press]**
  ([MyJoyOnline, 15 Jun 2008](https://www.myjoyonline.com/railway-workers-stealing-company-property/)).
- **Rotten timber**: in May 2026 the head of the railway authority said the GH¢40 million for the Nsawam line had
  bought wooden sleepers "that have since deteriorated" **[Press]**
  ([Citi Newsroom, 19 May 2026](https://www.citinewsroom.com/2026/05/railway-workers-demand-probe-into-alleged-gh%c2%a240m-railway-expenditure/)).
  In a recent report (dated 2026 in the search summary; I did not open it) he described the Eastern Line's track as
  worn out, its wooden sleepers rotten and its ballast thin **[Press, summary only]**.
- **Concrete** on the old lines: the station photo of the Accra to Tema line in 2022 shows pale grey concrete sleepers
  in clean grey ballast (c12) **[Seen]**. At Circle the sleepers are grey with square edges, concrete or weathered
  timber, I cannot tell at that size (c06) **[Seen]**. The Master Plan wants concrete sleepers 2.60 m long when the
  narrow-gauge lines are rehabilitated, "predisposed for the successive transformation to standard gauge"
  **[Source, summary only]**
  ([Master Plan final report, NDPC](https://new-ndpc-static1.s3.amazonaws.com/CACHES/PUBLICATIONS/2016/05/03/1-MASTER+PLAN+GHANA+FINAL+REPORT+-+Fin4.pdf),
  too large to open). Whether any 2.6 m sleepers lie in the Accra lines was not found.
- The yard behind Kantamanto (Accra Central) is laid on hardwood sleepers, weathered brown-grey with split ends, about
  2 m long by eye, in pale clean ballast, with a pair of switch rails (c04) **[Seen]**.

### 2.4 Fastenings

- "Rails are fastened to steel sleepers using keys or ABK or Pandrol elastic clips, while the attachment to hardwood
  sleepers is done using dog spikes or elastic spikes in predrilled holes, with preference for the elastic spikes. The
  rail rests directly on the sleeper without the use of steel base plates." **[Source]**
- So, on the old line: no base plates and no pads; on steel sleepers a key or clip at each side of the rail; on
  timber a spike head on each side. The table calls these "rigid/elastic" mixed along the line **[Source]**.
- I could not make out a fastening in any of the old-line photos at their size.

### 2.5 Ballast

- Ballast comes from a crushing plant at Obuasi and from mine waste at the Nsuta manganese mine; tests found neither
  hard enough for European standards **[Source]**. The size range is 19 to 51 mm (3/4 to 2 inches), with no grading
  **[Source]**.
- Specified depth 12 inches (305 mm) under the sleeper, shoulder 6 inches (152 mm) past the sleeper end, about
  1,200 m3 a km on timber track and 900 m3 a km on steel; but "in most areas" the ballast is far less **[Source]**.
  The 2014 reporter on the Nsawam line saw "no ballast" under the track in places **[Press]**.
- From those numbers the crest is about 1,981 + 2 x 152 = 2.3 m wide, and the ballast top stands about 0.43 m over the
  formation (305 mm plus a 127 mm sleeper) **[Mine]**. Today's game crest of 3.2 m is wider than the old line's.
- What it looks like:
  - Renewed open track (Dzorwulu, 2020): angular grey stone of mixed greys, some darker stones, filled to the top of
    the steel sleepers, red laterite dust on the shoulders, dry grass tufts, a plastic bottle (c03) **[Seen]**.
  - Yard (Kantamanto, 2019): clean pale grey to off-white stone, 30 to 60 mm by eye, with black oily earth beside the
    track (c04) **[Seen]**.
  - City (Circle, Dzorwulu crossing, 2020 to 2023): earth and laterite dust up to the rail foot or the sleeper tops,
    the ballast showing only as scattered grey stones at the edges, litter everywhere between the rails: water
    sachets, bottles, black bags, paper (c01, c02, c06, c08) **[Seen]**.
  - Near Tema in 2010: a full, clean, light grey ballast bed with a proper shoulder, a footpath on the earth beside it
    (c10) **[Seen]**.
- Ballast bought for the Nsawam line lay abandoned beside it in 2022, "spread out over a long distance", and people
  were stealing it **[Press]**
  ([MyJoyOnline, 14 Jul 2022](https://myjoyonline.com/dead-in-our-tracks-government-cannot-tell-when-trains-will-work-in-accra-tema-and-nsawam)).
  The 2018 photo at Dome shows big heaps of pale grey broken stone next to red laterite (o02) **[Seen]**; the stones
  look bigger than ballast, perhaps for the gabion walls **[Mine]**.

### 2.6 Formation, drainage and alignment

- Alignment: about 53 % of the Eastern Line is on curves, many as tight as 150 m radius; it was designed for 56 km/h
  **[Source]**. Allowable axle load 13.5 t on the Eastern Line and 16 t on the Tema branch, whose ruling grade is
  1.00 % **[Source]**. After the 1987 World Bank rehabilitation the target was "safe for speeds up to 30 mph"
  **[Source]** ([Staff Appraisal Report 6912-GH](https://documents1.worldbank.org/curated/en/655891468253463682/txt/multi-page.txt)).
  The 2022 reopening of the Accra to Tema line ran at 35 km/h **[Forum]**
  ([University of Oregon study blog](https://ghana.uoregon.edu/?p=9871)).
- The 2018 rebuild of the Nsawam line replaced the topsoil under the track with laterite and stabilised it at Accra,
  Graphic Road, Circle, Achimota and Dome **[Press]**
  ([Graphic, 18 Aug 2018](https://graphic.com.gh/news/general-news/work-on-accra-nsawam-railway-progresses.html)).
- Drainage on the Nsawam line: concrete U-drains on both sides of the track (the article gives "0.9 meters, and 0.6"),
  a 50 m wing wall of gabions at the Achimota to Alogboshie overpass, gabion walls at Dome, catch drains at Pokuase,
  culverts and rebuilt banks at Dome, Ofankor, Pokuase and Chinto **[Press]**
  ([MyJoyOnline, 24 Jul 2020](https://www.myjoyonline.com/ghana-railway-company-limited-moves-to-ensure-resilient-track-structure-for-accra-nsawam-rail-line/)).
  Newly laid rails near Achimota were washed out by a flood in June 2020 **[Forum]** (a wiki-style page citing
  GhanaWeb).
- In the city the track is at ground level with no bank or ditch to be seen; water stands on it under the flyover
  (c09) **[Seen]**.
- The Tema branch's 2004 to 2010 rebuild included two big culverts at Baatsona and two bridges at Nungua and Baatsona
  **[Press]** ([Daily Post, 22 Dec 2004](https://www.dailypost.com.gh/?p=49155);
  [Railway Technology](https://www.railway-technology.com/projects/accratemarailwayline/)).
- Most old-line bridges are steel girders or trusses with timber decks: 13 on the Tema branch, 88 on the Eastern Line
  **[Source]**.

### 2.7 Signals, points, mileposts, cables

- "There are two types of train control signals installed at discrete locations – mechanical and colour light signal
  systems", mechanical interlocking at key stations; "The colour light signals are at present defective and not used"
  **[Source]** (2013).
- The Achimota to Tema line, rebuilt 2004 to 2010, got "New signalling telecommunication systems ... using the
  microwave network to avoid the problems encountered on the WL using cables" **[Source]**. So there are no lineside
  cable troughs to expect on the old line **[Mine]**.
- A semaphore signal near Tema in 2010: a red arm with a white band on a slim steel post with a ladder, on a concrete
  base, beside the ballast (c10) **[Seen]**. Whether it still stands was not found.
- Level crossings: "Crossing Keeper Personnel at each crossing manually operate such crossing-protection signal
  systems. Other crossings are equipped with mechanical gates ... At low traffic locations the keeper uses a red flag"
  **[Source]**. File 02 covers them.
- Points: OSM has 28 switches in the game area, with no type **[OSM]**. Nothing was found on whether the old line's
  points have hand levers, ground frames or motors; at Kantamanto the switch rails sit on timber sleepers (c04)
  **[Seen]**.
- Mileposts: the old stops are named by the mile from Accra ("Addogonno (Mile 9)", "Nungua Barrier (Mile 11)")
  **[Press]** ([Citi Newsroom, Jan 2019](https://citinewsroom.com/2019/01/temporary-free-train-rides-begin-on-accra-tema-railway-photos/)),
  and "Mile 12" near Pokuase **[Press]**. So the line is measured in miles; the posts themselves were not seen.
  Small white posts line the cess near Tema in 2010 (c10) **[Seen]**.

### 2.8 Condition over the years, inside the game

- 2004: on the Accra to Tema line "Most of the rails and sleepers have been stolen", with sand winning and building
  along the line **[Press]** ([Daily Post](https://www.dailypost.com.gh/?p=49155)).
- 2004 to 2010: rebuilt (Accra to Asoprochona opened Dec 2007, the DMU service Oct 2010) **[Source]**
  ([Railway Technology](https://www.railway-technology.com/projects/accratemarailwayline/)).
- 2013: "The Achimota-Tema line has been rehabilitated"; the Eastern Line beyond the Accra to Nsawam stretch "is in poor
  state and not operational" **[Source]**.
- 2014: Nsawam line sleepers in water, loose bolts, no ballast in places, rubbish and excrement along the track, seven
  derailments in 2013 **[Press]**.
- 2018 to 2019: Nsawam line rebuilt by GRCL; a locomotive ran Accra to Nsawam on 1 Jan 2019 **[Press]**.
- 2020 to 2022: both old lines closed for COVID and then safety; squatters under the coaches, "a makeshift tent between
  two rail lines", rails used as "dry lines for secondhand clothing dealers", weeds **[Press]**
  ([MyJoyOnline, 14 Jul 2022](https://myjoyonline.com/dead-in-our-tracks-government-cannot-tell-when-trains-will-work-in-accra-tema-and-nsawam)).
- Jul 2022 and Aug 2025: the Accra to Tema shuttle reopened **[Forum, Press]**
  ([MyJoyOnline](https://www.myjoyonline.com/accra-tema-shuttle-train-services-resume-today-railway-company/)).
- Late 2024: "railway bars" stolen from the Achimota to Nsawam stretch by men working at night; replacing them would
  cost "$5 million per kilometre" **[Press]**
  ([MyJoyOnline, 3 Dec 2024](https://myjoyonline.com/itll-cost-5m-per-km-to-replace-stolen-bars-on-achimota-nsawam-railway-deputy-minister)).
  May 2025: the line cannot run until the stolen tracks are replaced; some tracks near Achimota have been removed
  **[Press, summary only]**
  ([GhanaWeb, 24 May 2025](https://www.ghanaweb.com/GhanaHomePage/NewsArchive/Stolen-Nsawam-Accra-rail-tracks-halt-operations-GRDA-CEO-1985234)).
- Which stretches inside the game have lost their rails was not found.

### 2.9 What a player sees there

- At **Circle and Kantamanto** the line runs down a bare earth strip 20 to 30 m wide between buildings. Umbrellas,
  tables, kiosks and a loudspeaker pole stand 1 to 3 m from the rail, people walk along the track and cross it
  everywhere, a man sleeps on a step beside a crossing (c05, c06, c07) **[Seen]**. Near Accra station rails have
  become "dry lines for secondhand clothing dealers" **[Press]**, and people dry their washing on them **[Forum]**;
  Kantamanto, the city's great secondhand clothing market, is beside the line **[Mine]**.
- At **Dzorwulu** (Tema branch) the track is buried in earth; tyre sellers, a vulcaniser and a loudspeaker shop stand
  2 to 5 m from it; at the crossing the rails have inner check rails and concrete paving blocks between them (c01,
  c02) **[Seen]**.
- On the **open Tema branch** east of Dzorwulu: clean grey ballast on steel sleepers, red earth either side,
  container shops 5 to 10 m off (c03) **[Seen]**.
- Under a flyover: puddles over the track, a motorbike parked on it, painted columns (c09) **[Seen]**.
- In 2013, 60 houses near the Accra to Tema line at Baatsona, Achimota and Circle were marked for demolition
  **[Press]** ([MyJoyOnline](https://www.myjoyonline.com/over-60-houses-close-to-the-accra-tema-rail-lines-to-be-demolished/)).
  In 2019 the minister found people using the track "as a thoroughfare or for business" and spoke of fencing all lines,
  which never happened in Accra **[Press]**
  ([MyJoyOnline, 8 Jan 2019](https://www.myjoyonline.com/business/railway-ministry-to-fence-all-railway-lines-in-ghana/)).

---

## 3. The new standard-gauge line (Tema to Mpakadan)

### 3.1 Rail and welding

- **Rail section: not confirmed.** The Master Plan's technical standard for new lines is "60kg/m rails, elastic
  fastenings and prestressed concrete sleepers" **[Source, summary only]** (Master Plan final report, link in 2.3).
  An earlier 2010 feasibility table it quotes uses 50 kg rail for all three scenarios **[Source]** (Annex 2, table 5.4).
  Neither names this line.
- The 2016 contract's scope includes "thermal rail welding sets" among the track maintenance tools **[Source]**:
  Parliament's Roads and Transport Committee report on the Afcons contract, 31 Oct 2016
  ([repository](https://repository.parliament.gh/handle/123456789/3838); I read its scanned pages). So the rail is
  welded, with thermit welds **[Mine]**.
- In 2022, about 250 bolts and nuts "used in the fittings for the tracks" were stolen near Tema Port **[Press]**
  ([MyJoyOnline, 10 Jun 2022](https://www.myjoyonline.com/tema-mpakadan-railway-project-250-bolts-and-nuts-stolen-amewu/)).
  Spring clips have no bolts, so these were probably at points, insulated joints or crossings **[Mine]**.
- What it looks like: rust-brown head sides and web with rolled-in lettering on the web, a bright grey running band on
  the head (n01, n02, n03, n08) **[Seen]**.

### 3.2 Sleepers

- "Steel-reinforced concrete sleepers - produced in the country": 200,000 cast by Aug 2020 **[Press]**
  ([MyJoyOnline / GNA, 13 Aug 2020](https://www.myjoyonline.com/tema-akosombo-railway-project-progresses/)), from an
  Afcons plant that made 720 a day by the long-line method (prestressed in long beds) **[Press, summary only]**.
- 200,000 sleepers over 97.6 km would be one every 0.49 m if all were on the main line; with loops, sidings and two
  railhead yards taking their share, about 0.6 m on the main line fits **[Mine]**. By eye at Afienya the sleeper top is
  about 0.25 m wide with a gap of about 0.35 m between sleepers (n08) **[Seen]**.
- Pale grey monoblock sleepers, one piece, their tops showing above the ballast (n01, n02, n08) **[Seen]**. Length not
  found; 2.6 m is the usual for this gauge, and it is also the Master Plan's sleeper length **[Mine]**.

### 3.3 Fastenings

- A looped spring clip at each side of each rail, the shape of a Pandrol e-clip (India's ERC Mk III, which an Indian
  contractor would likely use, has the same shape), dark blue-grey (n03, n08) **[Seen, Mine]**. Pads and insulators
  are not visible at the photos' size.

### 3.4 Ballast

- Fresh crushed grey rock, angular, mixed light and dark greys; filled to just under the sleeper tops between the
  sleepers, then a short shoulder and a slope down to an earth cess (n01, n02, n08) **[Seen]**.
- A Plasser PBR 400 R ballast regulator profiles it and a Unimat Junior 08-16/4 tamps it, both delivered at the end of
  2019 **[Source]** ([Plasser & Theurer](https://www.plassertheurer.com/en/today/stories/ghanas-railway-project-full-steam-ahead)).
- Its source quarry, grading, depth and shoulder width were not found.

### 3.5 Formation, structures, fencing

- "The project being single line, formation width is just 7m" **[Source, summary only]** (Afcons case study, seen only
  as a search summary).
- The contract: "Earth work in excavation and embankment with drainage layer where required and stone pitched drainage
  system for formation in cuttings"; road over-bridges, road under-bridges, bridges, viaducts and culverts
  **[Source]** (Parliament report, p. 5). Stone pitching is covered in `docs/research/stone-surfaces/`.
- Built: a 300 m bridge over the Volta (outside the game), four rail bridges, "11 road underbridges and 22 road
  overbridges", seven passenger stations and two railheads **[Source]**
  ([Afcons press release, 26 Nov 2024](https://prnewswire.com/in/news-releases/president-of-ghana-commissions-critical-railway-line-built-by-afcons-302316256.html)).
  "138 out of 156 structure culverts and bridges" were done by Aug 2020 **[Press]**.
- OSM marks 15 stretches of the new line inside the game as on an embankment and 16 as bridges **[OSM]**. OSM also
  shows about a dozen level crossings on it north of Tema **[OSM]**; file 02 deals with them. Residents of Afienya
  Zongo said the line cut off their road and asked for an underpass **[Press, summary only]**.
- Fencing: a grey precast concrete panel wall, about 2 m high, behind Tema Harbour station (n01, n02) **[Seen]**. Near
  Afienya there is no fence: bush and grass run up to the ballast, people stand on the track (n08) **[Seen]**. In 2025
  the railway authority said it was looking for money "to fence additional sections" and had posted security men
  between stations **[Press, summary only]**.

### 3.6 Signals, points, cables

- The 2016 contract scope **[Source]** (Parliament report, p. 5):
  - "Installation of signalling and communication system – Optic fibre cable for telephone exchange, train control
    communication, Public Address Systems, display boards, clocks";
  - an Operations Control Centre;
  - "Computer based interlocking (CBI) – colour light signals, electric point machines, axle-counters and station and
    block sections";
  - "Train Control System – European Train Control System (ETCS) level -1".
- None of these show in the photos I found. Whether they were all built, and where the signals stand, was not found.
  With ETCS Level 1 there would be balises (yellow boxes) between the rails near signals **[Mine]**.
- A small white marker lettered "5M" or "6M" lies on the ballast between the two tracks at Tema Harbour (n01)
  **[Seen]**; its purpose is not known.
- Chainage in the contract runs "Km 0 + 000" to "Km 84 + 400", so the line is measured in kilometres **[Source]**.

### 3.7 What a player sees there

- An engineered single track on its own bank or in cuttings, clean grey ballast, pale concrete sleepers, brown rails
  with a shining band, bush and weeds up to the ballast toe, houses a field away (n08) **[Seen]**.
- At the stations: paved platforms with raised edges, white bollards, canopies, a panel wall, container stacks
  behind Tema Harbour (n01, n02, n04, n06) **[Seen]**.
- People: a man was killed walking on the track near Afienya on 12 Nov 2025; trains have been stoned, stones put on
  the rail, goats hit **[Press]**
  ([Yen, 12 Nov 2025](https://yen.com.gh/ghana/294559-young-man-hit-by-train-tema-mpakadan-railway-tracks)).
  In April 2024 a test train hit a truck left on the track (n03) **[Press, Seen]**.

---

## 4. OpenStreetMap inside the game area

Read through Overpass on 10 Dec 2026, box 5.52 to 5.95°N, 0.40°W to 0.20°E **[OSM]**:

- 121 railway ways. `gauge` is on 116 of them (1067 or 1435), `electrified=no` on 117 (no overhead wires anywhere).
  Names: "Eastern Railway Line", "Tema Branch Line", and "Eastern Railway Extension" for the new line. `usage=main`,
  `service=yard|siding|crossover` where they apply. `bridge=yes` on 30 ways, `embankment=yes` on 15 (all on the new
  line).
- Nodes: 28 `railway=switch` (no `railway:switch` type), 6 buffer stops, 1 `railway_crossing` (a diamond). **No
  `railway=signal` and no `railway=milestone` nodes are mapped.** So signals and mileposts have to be placed by rule.
- 102 crossing nodes; only a few carry barrier or light tags (file 02 has them all).
- The new line's stations (Tema Industrial Area, Ashaiman, Afienya) are not mapped as `railway=station` nodes; the
  game's `routes.json` has Ashaiman and Afienya from some other tag.

---

## 5. Suggested decisions

1. **Two track kinds** (and a third look):
   - *Old, open*: BS 80A rail, fishplate joints (4 bolts) every 18.3 m by default, square on straights and staggered
     on curves; steel trough sleepers about 2.0 m and hardwood 1.98 m mixed (on the Nsawam line about six old to four
     new, some missing), 0.714 m apart; keys or spike heads, no base plates; grey ballast crest about 2.3 m at the
     sleeper top.
   - *Old, buried* (built-up Accra): the same rail and sleepers under laterite earth to the sleeper tops or the rail
     foot, a few stones, litter decals; the ballast prism hardly shows.
   - *New*: 60E1 rail, welded; concrete monoblock 2.6 m sleepers at 0.6 m with e-clips; clean grey ballast to the
     sleeper top, shoulder and slope; on a 7 m formation with side drains, banks and cuttings.
2. **Ballast colour** on every preset: a neutral to slightly warm mid grey near sRGB 130 to 150 in daylight for the
   new line, a little warmer and dustier on the old line where it shows; earth fill near sRGB 150 to 170, 110 to 125,
   85 to 100.
3. **Rail band per line**: strong on the new line, medium on the Tema branch, almost none on the Nsawam line.
4. **Signals**: colour lights and point motors on the new line, placed by rule (stations, points); none working on
   the old lines, perhaps a derelict semaphore near Tema as a landmark.
5. **Street life on the old line** (traders' stalls, umbrellas and walkers within a few metres of the rail) belongs
   to the old line's corridor; it is what makes it read as Accra.
6. Look at the places in section 6 in Street View before building, as the 22 Oct rule asks.

---

## 6. Places to look at in Street View

Google Street View could not be fetched. These are the places a later session should open (coordinates from OSM or
the Commons photos):

| Place | What to check | Link |
|---|---|---|
| Dzorwulu crossing, Tema branch | buried track, check rails, pavers | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.611133,-0.191406 |
| Dzorwulu to Airport Residential | open track, steel sleepers, ballast | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.607615,-0.193873 |
| Circle (Odaw), crossing | plank deck, traders, buried sleepers | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.568837,-0.218962 |
| North of Circle, signalled crossing | the one crossing OSM tags with traffic signals | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.590752,-0.218178 |
| Achimota junction | points, the Tema branch leaving, stolen rails | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.607399,-0.223728 |
| Dome station | Nsawam line state, gabions, drains | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.648279,-0.237813 |
| Pokuase crossing (bell in OSM) | Nsawam line, catch drains | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.679633,-0.286434 |
| Amasaman crossing (half barriers in OSM) | the game's northern end of the Nsawam line | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.706672,-0.302990 |
| Baatsona, Spintex Road | Tema branch in the east, culverts | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619662,-0.108335 |
| Tema, 2010 semaphore site | whether the signal still stands | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.632130,0.005279 |
| Tema Harbour station | new line's track and wall | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.631063,0.001870 |
| Community 1 station | where both gauges meet | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.652453,0.003563 |
| New line north of Tema (OSM crossing) | bank, fence or not, crossing kind | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.676381,-0.006555 |
| New line towards Afienya (OSM crossing) | cutting or bank, signals, km posts | https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.763747,0.003990 |

---

## 7. Not found

- **The new line's rail section** (60E1, 54E1 or an Indian 60 kg section), its maker, the weld type and where the
  insulated joints are.
- **The new line's sleeper drawing**: length, width, depth, mass, spacing, pad and insulator, and the clip's maker.
- **The new line's ballast**: quarry, grading, depth, shoulder width, slope; the formation cross-section and drains.
- **Whether the new line's signalling was built as contracted**, and where its signals, axle counters, point motors
  and balises stand; whether there are km posts.
- **How much of the new line is fenced.**
- **The old lines, stretch by stretch inside the game**: where the rail is 60 lb and where 80 lb; the rail length
  between joints; where the sleepers are steel, timber or concrete; what the 2004 to 2010 Tema branch rebuild laid;
  exactly where rails were stolen in 2024.
- **The steel sleeper's size** ("BS80"), and whether any 2.6 m dual-gauge concrete sleepers are in the Accra lines.
- **Whether any signal still stands or works on the old lines**, and how their points are worked (levers, ground
  frames).
- **What the mileposts look like.** No cable troughs were found on either line.
- **Documents I could not read**: Afcons' own project pages refuse automated readers; the full Master Plan report and
  the Takoradi to Huni Valley ESIA (which has a "Track Design" chapter for Ghana's standard gauge) are over 10 MB; the
  1981 World Bank appraisal is a scan without text. These are the next places to look.
- **Videos**: no YouTube cab ride or drone video of either line turned up in the searches.
