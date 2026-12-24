# Railways research 02: level crossings in Accra and Tema

Web research and map data, 10 Dec 2026. No code or game data was changed. The question, in Kobina's words: "where
it meet's roads or other things, the infrastructure there (concrete ramp for cars, traffic signals etc) isn't built
... AAA is the goal ... list everything that will be needed". This file is item 2 of section 2 in
`00-what-is-needed.md`: every kind of crossing Accra and Tema have, what each looks like, how it works, and every
crossing in the map data, so that section 5 of that file (crossings in the game) can be built from it.

Three railways run through the game area: the old Cape-gauge (1,067 mm) lines from Accra Central to Nsawam and from
Accra to Tema, and the new standard-gauge (1,435 mm) line from Tema to Mpakadan. In OpenStreetMap the Accra to Tema
line leaves the Nsawam line at a junction near Alajo (OSM calls its stop "Achimota Junction"), runs east past
Dzorwulu, the airport, Baatsona and Sakumono, and ends at Tema; the new line leaves Tema through the port and
Community 1 and runs north to Afienya and beyond.

## How to read the marks

- **[Source]**: an agency, a law, a contractor or a supplier said it. **[Source, summary only]**: I saw only a search
  engine's summary of the page, not the page itself.
- **[Press]**: a journalist reported it. **[Press, summary only]**: as above.
- **[Forum]**: a rider's or enthusiast's post, or an unofficial study site.
- **[Photo]**: a caption or a description of a picture I did not open.
- **[Seen]**: I looked at the picture myself (the pictures are in `docs/screens/rail/refs/crossings/`, listed in its
  `sources.md`). Sizes read off a picture are marked "by eye".
- **[Rumour]**: said somewhere without backing.
- **[Mine]**: my own inference, estimate or arithmetic.
- **[Ours]**: our own data: the OpenStreetMap extract on this machine (`ghana-261006.osm.pbf`, 6 Oct 2026), read
  with the game's own frame (`pipeline/accra_pipeline/frame.py`).

Plainly, before anything else: **I could not look at Google Street View.** I was asked not to run a browser, so the
kind of each crossing in the tables below (barrier or not, panels, signs) is not yet checked site by site. Every row
carries its Street View link for that check.

---

## 0. The short answer

1. **Most crossings in Accra are open: no barrier, no lights, no bell. A railway man with a red flag stops the
   traffic.** The press reports from 2008 to 2026 describe a "railway traffic warden" with a red flag, a "crossing
   keeper" who "blocked the road", or no control at all; only one, in 2010, mentions a bar **[Press]**. Ghana Railway
   Company's own track engineer said in 2021, of a crossing in Sekondi, that its crossings have "visible warning
   signs", and there a signalman flagged the cars down **[Press]**. In the map, 12 crossings are tagged as having no
   barrier and none in the game area is tagged as having one **[Ours]**. In the photos of three Accra crossings I
   looked at (Dzorwulu, another on the Tema line, Circle in 2020 and 2026) there is no barrier in use, no working
   crossing light that I could see and no crossing sign **[Seen]**. *For the game:*
   the normal crossing on both old lines is "open, with a flagman": one person in a reflective vest with a red flag
   who walks into the road when a train is close. That is cheap to draw on every preset.
2. **Barriers exist, but only here and there, and nobody says they still work.** An old red and white pipe barrier
   stands unused beside the track near Circle **[Seen]**. In 2010 the warden at Circle went "to the traffic island to
   lower" the "rail traffic bar" **[Press]**. In December 2011 the crossing maker WEGH signed to supply "two and
   three-way level crossing systems" (barrier machines and arms, track-side and road-side signals, control boards) for
   the renewed Accra to Tema line **[Source]**. The 2012 Tema Harbour to Community 1 extension got "semi-automatic
   barrier arms" at all four of its crossings **[Press]**. The map has four crossings on port service roads in Tema
   (L55 to L58 below), which may be those four **[Mine]**. *For the game:* a "barrier" kind, used only where Street
   View shows a boom; Tema port first.
3. **The new standard-gauge line goes over or under most roads.** It was built with 22 road over bridges and 11 road
   under bridges, by its contractor's release **[Source]** (a trade report gives the same two numbers the other way
   round **[Source, summary only]**), among them the Afienya road over bridge, opened on 6 Dec 2022 **[Press]**. A 2026
   audit found its "level crossing controls" incomplete or not working **[Press]**. In the game area the map has 12
   level crossings on it: six on port and yard roads in Tema and six on small roads in the north, Community 8 to
   Mataheko (four residential, one unclassified, one tertiary with an earth surface) **[Ours]**. After a 2024 crash further north the ministry said the spot was "not
   designated as an authorized level crossing" **[Source]**. *For the game:* on the new line, bridges (part of the
   rail bridge work), Tema port crossings with barriers, and the northern ones as informal earth crossings with no
   furniture until Street View says otherwise.
4. **No concrete ramp was found: in town the rails lie in the plane of the road.** At Dzorwulu and at Circle the
   road runs flat over the rails with no hump **[Seen]**. Between the rails there are three finishes: concrete paving
   blocks, with a second "check" rail inside each running rail to keep the wheel's groove open (Accra to Tema line,
   2023) **[Seen]**; timber boards laid along the track (Nsawam line near Circle, 2020) **[Seen]**; and tar that has
   broken into a trough along the rails beside a concrete edge strip (Circle, December 2026) **[Seen, Press]**. Away
   from the road, near Circle, the rails sit in packed red earth with the stones mostly buried **[Seen]**. No Ghanaian size for any
   of this was found. *For the game:* three panel finishes by site. Our ballast is a bank 0.33 m high, which the real
   track in town does not have: the better fix is to bring the bank down to the road's level over the last few metres
   before each crossing in town, and ramp the road up only where the track really is on a bank (outside town, new
   line) **[Mine]**.
5. **The law sets where cars stop: 5 to 15 m before the nearest rail.** A driver must stop "within fifteen metres but
   not less than five metres from the nearest rail" when a warning light or bell is working, a gate is down, a
   flagman signals, or a train is plainly close, and must not go round a closed gate **[Source, L.I. 2180 reg 175,
   2012]**. The 2026 regulations keep the offence ("failing to stop within the prescribed distance") and the fine; the
   new text was not found, so whether the 5 and 15 m stayed is not confirmed **[Press]**. Selling goods within 30 m of a level crossing
   was an offence **[Source]**, and still is **[Press]**. *For the game:* cars wait 5 to 15 m short of the near rail.
   Traders stand closer than 30 m anyway, as the photos show.
6. **Signs and markings are few.** The railway says its crossings have warning signs **[Press]**; a 2010 inquiry
   into a crash at Graphic Road asked for "clear warning markings on the approaches" **[Press]**; a 2026 opinion piece
   says a new crossing at Sakumono has no signs at all **[Press]**. None of my photos shows a crossing sign, a stop
   line or a hump **[Seen]**. Ghana's sign manual is not online. Its warning signs are red-bordered white triangles,
   British style **[Forum]**, so the likely crossing signs are Britain's (a gate for a crossing with a barrier, a
   steam engine for one without), but that is not confirmed. *For the game:* a warning triangle on the approach to
   main-road crossings only, a stop line rarely, and nothing on the small roads.
7. **People at crossings: the street life must handle five habits.** Cars queue across the rails in jams and get
   hit (Graphic Road 2008, 2010 and 2013) **[Press]**; drivers dash across ahead of the train (Alajo 2023)
   **[Press]**; motorbike riders go past the red flag (Sakumono 2012, Avenor 2025) **[Press]**; walkers and hawkers
   crowd the crossing and walk along the track (Achimota 2008, the Circle photos) **[Press, Seen]**; cattle are tied
   beside the track at Avenor (2026) **[Press]**. The train sounds its horn and people still step out **[Press]**.
   *For the game:* "wait", "queue over the rails", "dash", "okada slips past the flag" and "walk along the track"
   are the behaviours; the train horns before every crossing.
8. **The map has 80 crossing points in the game area: 74 road crossings at 68 sites and 6 foot crossings.**
   **[Ours]** Nsawam line 32 at 29 sites, Tema line 26 at 24, new line 12 at 11, a Tema yard track 1, an abandoned
   line north of Afienya 3. Only 16 carry any crossing tag. Seven are joined to no road: old crossings whose road was
   lifted onto a bridge (Pokuase interchange, Kwasiman) or never joined. The roads: residential 22, service 19,
   unclassified 8, tertiary 7, primary 5 plus 2 slip roads, secondary 1, trunk 1. The middle angle between road and
   rail is 76°; 9 cross at under 45°, the sharpest at 16° (Anyaa-Awoshie Road) and 26° (Accra-Tema Beach Road). Fifty
   more places where a road crosses a railway are bridges, or untagged. *For the game:* the crossing builder must
   take skewed crossings (a 7 m road at 26° covers about 16 m of track **[Mine]**), dual carriageways (two map points,
   one site) and three tracks in one road (Tema, Community 2).

---

## 1. The kinds of crossing Accra and Tema have

### 1.1 Open, with a flagman (the usual kind on the old lines)

- **Circle, 2010.** "A railway traffic warden stationed at the crossing" stopped the cars from Kaneshie and the
  other way because a train was coming, saw a bus stopped on the rails to drop passengers, waved his red flag hard
  and made it move; the Accra to Tema train passed within 60 seconds **[Press]**, Daily Post / GNA, 23 Dec 2010,
  <https://www.dailypost.com.gh/railway-traffic-warden-saves-rail-accident>. (The same report has him going to "the
  traffic island" to lower the "rail traffic bar": see 1.2.)
- **Sakumono, 2012.** "The traffic warden at the level crossing raised his red flag to alert and stop vehicles";
  the other vehicles stopped, a motorbike rider did not and was killed **[Press]**, MyJoyOnline, 12 Sep 2012,
  <https://www.myjoyonline.com/train-kills-motor-rider-at-sakumono/>. The day before, at Asoprochona near Sakumono,
  "red flags were raised as the train approached" and a rider tried to beat the train **[Press]**,
  <https://www.myjoyonline.com/train-crushes-man-near-sakumono/>.
- **Dzorwulu, 2008.** The "crossing keeper", Isaac Konotey, "blocked the road to stop vehicles crossing the rail
  line" for a ballast train, then opened it again; no barrier is mentioned **[Press]**, MyJoyOnline, 23 Jun 2008,
  <https://www.myjoyonline.com/bloody-sunday-singer-on-way-to-church-killed-by-train/>.
- **Graphic Road, 2010.** Eyewitnesses blamed the crash of an Nsawam train into a bus on "the negligence of the
  traffic warden at the rail crossing" **[Press, summary only]**; the inquiry faulted "the communication equipment at
  the rail crossing" **[Press]**, MyJoyOnline, 23 Sep 2010,
  <https://www.myjoyonline.com/committee-report-on-graphic-road-rail-accident-endorsed/>. So the warden is told of
  a train by some kind of radio or telephone **[Mine]**.
- **The railway's own words, 2021** (a crossing at Nkotompo, Sekondi, on the Western line, not Accra): "Despite all
  the visible warning signs at all our level crossings, we keep having these accidents", and the signalman flagged
  cars to stop **[Press]**, 3News, 22 Dec 2021,
  <https://3news.com/featured/ghana-railways-company-considers-erecting-speed-rumps-at-level-crossing-points/>.
- **Circle, 2026.** Police traffic officers (MTTD) were sent to direct traffic at the crossing at peak hours **[Press]**,
  Ghanamma, 1 Dec 2026,
  <https://www.ghanamma.com/2026/12/01/death-trap-at-kwame-nkrumah-circle-railway-crossing/>.
- **Jobs.** The Ghana Railway Development Authority advertised six "Level Crossing Attendant" posts in Tema, to work
  crossing gates and signals and keep a log of trains **[Source, summary only]** (the advert has expired:
  <https://jobs.com.gh/?p=47099>).

### 1.2 With a barrier: hand-worked or semi-automatic booms

- **The old barrier at Circle** **[Seen]** (`commons-circle-old-barrier-track6.jpg`, 2020, captioned "An old railway
  crossing barrier close to Circle"): two steel tube posts a hand's width apart with a pivot bolt, a red and white
  painted pipe arm standing up, a bent reinforcing bar as a brace, a battered board painted white with red rings, a
  concrete block at its foot. It looks hand-worked and long out of use.
- **The "rail traffic bar" at Circle, 2010**: the warden "went to the traffic island to lower" it **[Press]** (as
  1.1). So in 2010 Circle had a boom worked from the road's central island.
- **WEGH, 2011**: "two and three-way level crossing systems ... including all the components such as level crossing
  machines and arms, track-side and road-side signals and control boards", contract signed 23 Dec 2011, for "the
  renewed railway line linking Accra and Tema" **[Source]**,
  <https://railway-technology.com/contractors/data//pressreleases/presswegh-level-crossing-installed-ghana>. How
  many crossings, and which, is not said. "Two and three-way" is how WEGH names systems for two or three road arms
  **[Mine]**.
- **Tema Harbour to Community 1, 2012**: a 3.5 km extension, "the semi-automatic barrier arm system at all four
  level crossings" **[Press]**, MyJoyOnline, 12 Jan 2021 (a former railway official's history),
  <https://www.myjoyonline.com/dr-evans-ago-tetteh-revamping-of-the-railway-sector-in-ghana-the-story-so-far/>; and
  "a solar lighting project ... expected to power the level crossing" **[Press]** (Daily Graphic, 25 Jul 2012, as
  copied on a blog: <https://dellarussel.blogspot.com/2012/07/tema-railway-project-on-course.html>).
- **The map**: one crossing tagged `crossing:barrier=double_half` (two half booms, one each side): Elephant Street,
  Amasaman, about 700 m beyond the game area's edge **[Ours]**.
- **Boom sizes**: none found for Ghana. Elsewhere, makers sell barrier mechanisms for arms "up to 12 m" (Siemens
  S60) and 6 m, or up to 10 m with options (Siemens Wayguard SIM 6/13); boom lights are made for 6 to 8 m arms, red
  when down, flashing red while moving (ELKA) **[Source, summary only, not Ghana]**. *For the game:* a half boom
  covers one carriageway, so 3.5 to 7 m on Accra's roads **[Mine]**.

### 1.3 Automatic, with lights and bells

- Not seen working anywhere in Accra. The WEGH supply included "road-side signals" **[Source]**; WEGH's systems in
  general light the road-side lamps and ring the bells as a train comes **[Source, summary only]**.
- The map tags one crossing with a bell (`crossing:bell=yes`, L20, Ayawaso on the Nsawam line) and one with
  `crossing=traffic_signals` (L5, Nshonma Tata Lane, Alajo) **[Ours]**.
- Near Circle two posts with signal heads stand by the track: one with a ladder and a box head on a back board, beside
  the line, which is a railway colour-light signal; one by the crossing whose heads I saw only from behind **[Seen]**
  (`commons-circle-track1.jpg`, `commons-circle-track2.jpg`). Whether either protects the crossing is not known.
- *For the game:* lights and bells are a later, per-site option; nothing found says any Accra crossing has them now.

### 1.4 Open, with signs only

- The railway says all its crossings have "visible warning signs" **[Press]** (3News 2021, as above). The 12 map
  crossings tagged `crossing:barrier=no` are mostly on the main roads (Graphic Road, both Ring Road West
  carriageways, Avenor Road, both Olusegun Obasanjo carriageways, Numawose Road, Accra-Tema Beach Road) and a few
  smaller ones (Alex Tetteh Avenue, Cherubim Avenue, two unnamed) **[Ours]**. The main ones are also the ones with
  flagmen in the news, so "no barrier" does not mean "no flagman" **[Mine]**.
- In 2021 the railway was "considering" speed humps ("speed rumps") at all its crossings so that drivers "will have
  no option but to slow down" **[Press]**. Nothing says they were built; the map has one hump within 60 m of any
  crossing (51 m from L19, Ayawaso) **[Ours]**.

### 1.5 Informal

- **Sakumono, 2026**: a former footpath "is now a busy drive way, crossing over the rail line at a point barely 500
  meters from the Asoprochona Train Station", with no signs marking it as an authorised crossing **[Press]**, Graphic
  Online opinion, 4 May 2026,
  <https://www.graphic.com.gh/features/opinion/ghana-news-looming-disaster-sakumono-rail-line.html>.
- **The new line, 2024**: the test train hit a vehicle at km 76+100 (far north of the game area) at a place "not
  designated as an authorized level crossing" **[Source]**, ministry press release via GNA, 18 Apr 2024,
  <https://gna.org.gh/?p=357177>. Residents at Bediako said the new line "blocked all major access routes into the
  community", and at Afienya's Zongo junction they asked for an access road or an underpass **[Press, summary only]**.
- *For the game:* the small residential and service crossings, and all the new line's northern ones, are best drawn
  as plain earth or tar crossings with no furniture, and people walking across anywhere **[Mine]**.

### 1.6 Bridges instead of crossings

- **The new line**: 4 rail bridges, the 300 m Volta bridge, "11 road under bridges and 22 road over bridges"
  **[Source]**, Afcons release, 26 Nov 2024,
  <https://prnewswire.com/in/news-releases/president-of-ghana-commissions-critical-railway-line-built-by-afcons-302316256.html>.
  Another report lists "159 structures, including 120 box culverts, 22 Road under Bridges, 11 Road over Bridges and
  four bridges" **[Source, summary only]**. The Afienya road over bridge was opened on 6 Dec 2022 **[Press]**,
  <https://www.myjoyonline.com/akufo-addo-commissions-afienya-road-over-bridge-on-tema-mpakadan-railway-line/>;
  in the map the N2 crosses over the new line on a bridge at Afienya (5.81820, 0.01374), which is likely it **[Ours,
  Mine]**.
- **The old lines in town**: many of the main roads now cross by flyover, and in two places the flyover and the old
  level crossing sit side by side: Graphic Road (the main road on a bridge, the slip roads still crossing at L2) and
  the Kwame Nkrumah Interchange at Circle (Ring Road West crossing at L3 under the interchange) **[Ours]**. Section
  4.5 lists every road-rail meeting without a crossing point.
- Road-rail safety in Ghana, 2022: "a lot of incidents occur at level crossings", so the government is building more
  overpasses, and "there are plans to repair and upgrade signals at railway crossings" **[Source]** (Eric
  Nyame-Baafi, road safety consultant, interviewed 27 Jun 2022,
  <https://www.smith-system.com/blog/road-rail-safety-in-ghana-with-eric-nyame-bbaaf>).

---

## 2. What they look like

### 2.1 The road at the rails: flat, no ramp

- **Dzorwulu, Nii Noi Fetreke Road (L39), Feb 2023** **[Seen]** (`commons-dzorwulu-crossing-P1090897.jpg`): a tar
  road with a white edge line runs straight over the single track. No hump, no ramp, no barrier, no light, no sign,
  no stop line. Beside the road the track bed is bare red laterite with ballast stones showing; a raised concrete
  kerb edges the road on the far side; a tyre repairer's stalls and a kiosk stand within about 5 m of the rails (by
  eye); timber
  electricity poles carry wires across.
- **Circle, Kwame Nkrumah Interchange (L3), Dec 2026** **[Seen]** (`news-ghanamma-circle-crossing-2026.jpg`): the tar
  has broken away in a strip beside the rails into a trough of mud and loose stone a few centimetres deep, with a
  straight concrete edge strip beside it; cars and motorbikes dip through it. The report: "a crater and many
  potholes", vehicles "bottom out or stall on the tracks", caused by blocked drains flooding the crossing; the
  Department of Urban Roads and the Ghana Railway Development Authority share its upkeep **[Press]**.
- **Along the track in town** **[Seen]** (`commons-circle-tracks.jpg`, near Circle, 2020): the rails stand out of
  packed red earth by roughly the height of the rail head, about 5 to 10 cm by eye, with the ballast buried to near
  the top of the sleepers and litter everywhere. So in town the track is nearly level with the ground and the road
  needs no ramp to meet it **[Mine]**.
- On the Accra to Tema line outside the busiest parts, the track has fresh grey ballast standing proud of the ground
  (Dzorwulu to Airport Residential, 2020) **[Seen]** (`commons-dzorwulu-railroad-adrille.jpg`), and on the new line
  the ballast is a full shoulder of grey stone on concrete sleepers **[Seen]**
  (`news-presidency-new-line-volta-approach-2022.jpg`). Where a road crosses such track, the road must rise to the
  rail head **[Mine]**; no photo of one was found.
- **Nothing found gives a ramp length or height, or calls anything in Accra a concrete ramp.** If Kobina has seen
  one, its place would settle it.

### 2.2 Between the rails

| Finish | Where seen | What it looks like |
|---|---|---|
| Concrete paving blocks with check rails | Accra to Tema line, Ayawaso West, Feb 2023 **[Seen]** (`commons-accra-tema-track-P1090898.jpg`) | Grey interlocking blocks fill the space between the rails and a strip outside each, flush with the rail head. Inside each running rail a second rail (a check rail) runs alongside, leaving a slot for the wheel flange about 5 to 8 cm wide by eye. The tar road meets the outer edge. |
| Timber boards | Nsawam line near Circle, Feb 2020 **[Seen]** (`commons-circle-track1.jpg`, `-track3.jpg`, `-track4.jpg`) | Dark, worn boards laid along the track, three or four between the rails and one or two outside each, roughly flush with the tar; ends cut square at the kerb line. Off the road, sleepers on stone. |
| Tar to the rails, broken | Circle, Dec 2026 **[Seen]** (`news-ghanamma-circle-crossing-2026.jpg`) | Tar laid up to the rails, broken into a trough along them, a concrete edge strip. |

- No rubber panels and no precast concrete crossing slabs were seen or reported **[Seen, Press]**.
- Flangeway sizes for Ghana were not found. The 5 to 8 cm above is by eye only.

### 2.3 Around the crossing

- **Bollards and blocks.** At the Circle crossing, steel posts painted in black and white bands stand at the kerb
  ends beside the rails, with concrete cubes (about 40 to 50 cm by eye) and a loose timber beam on the pavement
  **[Seen]** (`commons-circle-track3.jpg`, `-track4.jpg`).
- **Kerbs and pavements** stop at the track: raised concrete kerbs end at the rail on both sides **[Seen]**.
- **Traders**: kiosks, umbrellas, tyre stalls and sellers on stools within a few metres of the rails at every Accra
  crossing photographed **[Seen]**, although selling within 30 m of a crossing is an offence **[Source]**.
- **Fences**: along the track near Circle a tall steel railing fence lines one side and a dark metal sheet wall the
  other, so the track runs as a corridor that people use as a street **[Seen]** (`commons-circle-track2.jpg`).
- **A keeper's hut**: none found in any picture or report. The 2010 report places the Circle warden on the road's
  traffic island **[Press]**.

### 2.4 Signs, markings and humps

- **The law** names the warnings a driver must obey: "a clearly visible electric or mechanical warning device", a
  lowered crossing gate, a flagman's signal, or a train plainly close **[Source]**, L.I. 2180 reg 175(2), 2012,
  <https://superlawgh.com/l-i-2180-road-traffic-regulations-2012/>. Its Third Schedule lists the road signs, but
  the copy online has the heading only **[Source]**.
- **Ghana's signs**: a third-party study site says the Ghana Highway Code's warning signs are triangles with a red
  border, a white ground and a black symbol, point up **[Forum]**,
  <https://open-exam-prep.com/study-guides/gh-dvla-theory-test/road-signs/warning-signs>. A revised Highway Code
  was launched in February 2023, replacing that of 1974, but it is not online **[Source]**,
  <https://mot.gov.gh/10/16/1/158/ghana-launches-revised-highway-code-and-service-delivery-charter-for-enhanced-road-safety-and-customer-satisfaction>.
  The exact crossing signs were not found.
- **What the inquiries asked for**: "clear warning markings on the approaches to the rails where drivers should not
  cross immediately" (Graphic Road, 2010) **[Press]**.
- **The new line** has "NO ENTRY / TRESPASSERS SHALL BE PROSECUTED" boards on yellow posts beside the track
  **[Seen]** (`news-presidency-new-line-volta-approach-2022.jpg`, at the Volta, outside the game area).
- **Seen at the crossings themselves**: no sign, no stop line, no hump **[Seen]**.

---

## 3. How they work

- **Who closes the road**: a railway employee (warden, keeper or attendant) with a red flag, on foot in the road
  **[Press]**; at Circle in 2010 he also lowered a bar from the traffic island **[Press]**; at Circle in 2026 police
  help at peak hours **[Press]**. He is told of a train by "communication equipment" **[Press]**.
- **How long before the train**: in the one report with a time, the train passed "within 60 seconds" of the warden
  stopping traffic **[Press]**. Nothing more was found. *For the game:* close the road 45 to 60 s before the train,
  open it as soon as the last car is clear **[Mine]**.
- **The horn**: in a death near Community 25, Tema, on 27 Oct 2026, a resident
  said the horn sounded before the woman stepped out **[Press, summary only]**.
- **Driver and rider behaviour**:
  - queuing on the rails in slow traffic: Graphic Road, Nov 2008 (car "waiting on the rail tracks"), May 2010 (bus,
    "stuck in traffic"), Aug 2013 (a scrap truck stalled on the rails) **[Press]**,
    <https://www.myjoyonline.com/train-runs-into-vehicle/>,
    <https://graphic.com.gh/features/features/flashback-five-times-trains-were-involved-in-collisions-on-their-tracks-in-ghana.html>;
  - stopping on the rails to drop passengers (a bus at Circle, 2010) **[Press]**;
  - dashing across: a taxi at Alajo, 25 May 2023, made "a swift attempt to cross the train's path" and was pushed off
    the rails **[Press]**, <https://www.myjoyonline.com/taxicab-driver-escapes-death-after-colliding-with-train-at-alajo/>;
  - motorbikes past the flag: Sakumono 2012 (twice) **[Press]**; Avenor, 24 Feb 2025, a rider rode straight into the
    train's path, and a widely shared post asked "why isn't there a proper barrier" **[Press]**,
    <https://pulse.com.gh/articles/news/motor-rider-tragically-smashed-to-death-by-moving-train-at-avenor-video-2025022516412121488>;
  - walkers and hawkers: "hundreds of pedestrians, hawkers and motorists" at the Achimota crossing, 2008 **[Press]**,
    <https://www.myjoyonline.com/train-kills-man/>; people walking along the track in every photo **[Seen]**;
  - animals: two cattle hit near Avenor, 21 May 2026, after herders tied them close to the track; the train derailed
    and "the wooden boards beneath the rails" were damaged **[Press]**,
    <https://www.graphic.com.gh/news/general-news/tema-accra-bound-train-derails-after-collision-with-stray-cattle-at-avenor.html>.
- **The law**: stop 5 to 15 m from the nearest rail; do not go "through, around or under" a closed gate; fine 5 to
  25 penalty units or up to 30 days **[Source]** (L.I. 2180 reg 175, 2012); the same under L.I. 2519 s.223, 2026,
  which replaced it **[Press]**,
  <https://www.graphic.com.gh/news/general-news/new-road-traffic-regulations-2026-the-full-list-of-offences-fines-and-penalties.html>.
- **The trains today**: the new line has carried paying passengers since 1 Oct 2025 (Tema Harbour, Tema Industrial
  Area, Ashaiman, Afienya; the first trip took 39 min) **[Press]**,
  <https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html>, with "only a
  single train" able to run at a time until its signalling is redone (ETCS Level 1, due December 2027) **[Press]**,
  <https://www.myjoyonline.com/eu-approves-e20m-grant-to-upgrade-tema-mpakadan-railway-signalling-system/>. The
  Accra to Tema line was running trains in 2023 (Alajo) and in May 2026 (the Avenor derailment) **[Press]**. Whether the Nsawam line carries trains now was not found.

---

## 4. The map data: every crossing in the game area

### 4.1 How the lists were made

- One pass over `pipeline/cache/osm/ghana-261006.osm.pbf` (6 Oct 2026) with osmium, reading: every node tagged
  `railway=level_crossing` or `railway=crossing` (or carrying `crossing:barrier` or `crossing:light`) inside the
  detailed city's box plus 200 m; every railway way (`rail`, `disused`, `abandoned` and the rest) and every
  `highway` way touching that box; the rail route relations. A second, nodes-only pass picked up place names and the
  tagged nodes (signals, gates, humps, stops) near the tracks.
- Kept: the points inside `REGION` (`in_region` in `frame.py`). Positions in the game's metres are `to_local(lon,
  lat)` (x east, y north, from 5.61 N, 0.22 W).
- Line: from the route relations ("Eastern Line" and the two Accra to Nsawam train routes; the unnamed relation
  of the "Eastern Railway Extension") and from the way names ("Eastern Railway Line" and "Tema Branch Line" are both
  the Accra to Tema line in OSM).
- Angle: between the rail and the road at the node, from the neighbouring points of each way (90° is square).
- Site: crossing nodes on the same line within 35 m of each other (dual carriageways, one-way pairs).
- "Near" is the closest named suburb or neighbourhood in OSM.
- In the detail box there are 101 such nodes; 80 are inside `REGION`, 21 lie outside it (listed in 4.6). Section 1
  of `00-what-is-needed.md` counts 103 crossing nodes; that count was taken another way **[Mine]**.

### 4.2 Counts

| | Nodes | Sites |
|---|---|---|
| Road level crossings (`railway=level_crossing`) | 74 | 68 |
| on the Accra to Nsawam line | 32 | 29 |
| on the Accra to Tema line | 26 | 24 |
| on the Tema to Mpakadan line | 12 | 11 |
| on a Tema yard track | 1 | 1 |
| on the abandoned line north of Afienya | 3 | 3 |
| Foot crossings (`railway=crossing`) | 6 | 6 (F2 and F3 are 32 m apart) |
| All | 80 | 74 |

The yard node (L65) and L53 and L54 are one place: three tracks across one dirt road at Tema, Community 2.

| Road class at the 74 level crossings | Count |
|---|---|
| residential | 22 |
| service | 19 |
| unclassified | 8 |
| tertiary | 7 |
| primary | 5 |
| primary_link | 2 |
| secondary | 1 |
| trunk | 1 (the N2 over the abandoned line, Afienya) |
| track | 1 |
| path | 1 |
| no road joined | 7 |

| Crossing tags on the 74 level crossings | Count |
|---|---|
| none at all | 58 |
| `crossing:barrier=no` | 12 |
| `supervised=no` | 2 (Tema port, L56) |
| `crossing:bell=yes` | 1 (L20) |
| `crossing=traffic_signals` | 1 (L5) |
| `crossing:barrier` other than `no`, `crossing:light`, `crossing:activation` | 0 in the game area (one `double_half` just outside) |

- Road surface tags: asphalt 16, dirt 3, paving stones 1, unpaved 1, sand 1, ground 1, none given 44, no road 7.
- Angles (67 measurable): the middle value 76°; 37 at 75° or more; 9 under 45°; 6 under 30°: Anyaa-Awoshie Road and
  its neighbour (16°), Cherubim Avenue (19°), an unnamed road at Ayawaso (22°), the N2 over the abandoned line (22°),
  Accra-Tema Beach Road (26°).
- Seven nodes join no road: L23, L24 and L26 at Pokuase (the road now crosses on the interchange's bridges), L44
  (Greda Estate), L46 (Kwasiman: the Accra-Ashaiman Road crosses on a bridge), L52 (Tema), L68 (abandoned line).
  These are old crossings to drop or check **[Mine]**.
- One rail and road share a point with no crossing tag (a missing tag): node 11137809015, service road, Accra to
  Tema line, 5.619317, -0.015179 (22692, 1034), SSNIT Flats, Tema
  ([Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619317,-0.015179)).

### 4.3 The places the question named

| Name used in the news | Site(s) below | Notes |
|---|---|---|
| Graphic Road / "Accra-Kaneshie road" | L2 | slip roads crossing on the level under the Graphic Road flyover; crashes 2008, 2010, 2013 |
| Circle / Kwame Nkrumah Interchange | L3 | both Ring Road West carriageways; the 2010 warden and bar; the 2026 craters; the old barrier photo is near here |
| Kaneshie, Abossey Okai | none | no crossing carries these names; the line passes to their east; L2 and L3 are the nearest **[Mine]** |
| Avenor | L4 | Avenor Road; 2025 motorbike death; 2026 cattle derailment nearby |
| Alajo | L5, L6 (Nsawam line), L30 to L33 (Tema line) | 2023 taxi crash, exact crossing not named |
| Odawna ("Odaw" station) | not identified | no node or station of that name in the extract |
| Dzorwulu | L34 (Olusegun Obasanjo High Street) to L39 (Nii Noi Fetreke Road) | 2008 crossing keeper; the 2023 Commons photo is L39 |
| Achimota | L7 to L11, foot crossings F1 to F4 | the main roads (Achimota Forest Road, the N1) cross by bridge |
| Sakumono, Asoprochona | L49 (Numawose Road), L50 (Accra-Tema Beach Road) | 2012 flag and motorbike deaths |
| Tema | L50 to L58, L65 | Community 2 station throat, then the port's four service-road crossings |

### 4.4 Level crossings, by line

Every row: the map node, its position, the game's metres, the road, the angle, any crossing tags, the nearest named
place, and a Street View link (`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=LAT,LON`, which opens
the nearest panorama, if there is one).

#### Accra to Nsawam (Cape gauge): 32 level crossing nodes at 29 sites

| Site | Node | Lat, lon | x, y (m) | Road (class, surface) | Angle | Tags | Near | Street View |
|---|---|---|---|---|---|---|---|---|
| L1 | [3914620221](https://www.openstreetmap.org/node/3914620221) | 5.552778, -0.217496 | 277, -6328 | unnamed (residential) | 71° | - | Adedeinkpo | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.552778,-0.217496) |
| L2 | [3522717892](https://www.openstreetmap.org/node/3522717892) | 5.555951, -0.220125 | -14, -5977 | Graphic Road (primary_link, one way) | 59° | - | Adedeinkpo | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.555951,-0.220125) |
| L2 | [5025827609](https://www.openstreetmap.org/node/5025827609) | 5.555676, -0.220071 | -8, -6007 | Graphic Road (primary_link, asphalt, one way) | 55° | crossing:barrier=no | Adedeinkpo | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.555676,-0.220071) |
| L3 | [1397913091](https://www.openstreetmap.org/node/1397913091) | 5.568837, -0.218962 | 115, -4552 | Ring Road West High Street (primary, asphalt, 2 lanes, one way) | 81° | crossing:barrier=no | South Industrial Area | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.568837,-0.218962) |
| L3 | [4930493945](https://www.openstreetmap.org/node/4930493945) | 5.568655, -0.218943 | 117, -4572 | Ring Road West High Street (primary, asphalt, 2 lanes, one way) | 80° | crossing:barrier=no | South Industrial Area | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.568655,-0.218943) |
| L4 | [1421745982](https://www.openstreetmap.org/node/1421745982) | 5.580067, -0.219980 | 2, -3310 | Avenor Road (tertiary, asphalt, 2 lanes) | 71° | crossing:barrier=no | Avenor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.580067,-0.219980) |
| L5 | [1280783155](https://www.openstreetmap.org/node/1280783155) | 5.590752, -0.218178 | 202, -2128 | Nshonma Tata Lane (residential, paving_stones) | 38° | crossing=traffic_signals | Alajo | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.590752,-0.218178) |
| L6 | [13267034484](https://www.openstreetmap.org/node/13267034484) | 5.599017, -0.222004 | -222, -1214 | unnamed (residential); Emelia Akuokor Street (residential) | 48° | - | Quaye Mensah | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.599017,-0.222004) |
| L7 | [7721721468](https://www.openstreetmap.org/node/7721721468) | 5.630890, -0.229353 | -1036, 2310 | unnamed (residential) | 75° | - | Achimota | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.630890,-0.229353) |
| L8 | [5773101889](https://www.openstreetmap.org/node/5773101889) | 5.636658, -0.231293 | -1251, 2948 | unnamed (residential) | 69° | - | Parakuo Estate | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.636658,-0.231293) |
| L9 | [5821098523](https://www.openstreetmap.org/node/5821098523) | 5.640838, -0.233320 | -1476, 3410 | unnamed (residential) | 66° | - | Parakuo Estate | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.640838,-0.233320) |
| L10 | [5768082285](https://www.openstreetmap.org/node/5768082285) | 5.647017, -0.236565 | -1835, 4094 | unnamed (secondary, asphalt); unnamed (secondary, asphalt) | 60° | - | Dome | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.647017,-0.236565) |
| L11 | [132444088](https://www.openstreetmap.org/node/132444088) | 5.649733, -0.239396 | -2149, 4394 | unnamed (residential) | 53° | - | Dome | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.649733,-0.239396) |
| L12 | [3063492543](https://www.openstreetmap.org/node/3063492543) | 5.651032, -0.250981 | -3432, 4538 | Alex Tetteh Avenue (unclassified, asphalt) | 76° | crossing:barrier=no | Taifa | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.651032,-0.250981) |
| L13 | [132444107](https://www.openstreetmap.org/node/132444107) | 5.662562, -0.267463 | -5258, 5813 | unnamed (residential) | 81° | - | Ofankor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.662562,-0.267463) |
| L14 | [4410841325](https://www.openstreetmap.org/node/4410841325) | 5.663087, -0.268460 | -5368, 5871 | Cherubim Avenue (residential, asphalt); unnamed (path, compacted) | 19° | crossing:barrier=no | Ofankor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.663087,-0.268460) |
| L15 | [5860030951](https://www.openstreetmap.org/node/5860030951) | 5.664894, -0.270523 | -5597, 6071 | unnamed (residential); unnamed (residential) | 63° | - | Ofankor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.664894,-0.270523) |
| L16 | [5860034179](https://www.openstreetmap.org/node/5860034179) | 5.665461, -0.271106 | -5662, 6133 | unnamed (service) | 58° | - | Ofankor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.665461,-0.271106) |
| L17 | [5860030968](https://www.openstreetmap.org/node/5860030968) | 5.667644, -0.271946 | -5755, 6375 | unnamed (residential) | 80° | - | Ofankor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.667644,-0.271946) |
| L18 | [132444114](https://www.openstreetmap.org/node/132444114) | 5.672052, -0.272424 | -5808, 6862 | unnamed (residential) | 22° | - | Ayawaso | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.672052,-0.272424) |
| L19 | [4410841394](https://www.openstreetmap.org/node/4410841394) | 5.676011, -0.273849 | -5965, 7300 | unnamed (unclassified, asphalt) | 86° | crossing:barrier=no | Ayawaso | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.676011,-0.273849) |
| L20 | [4698224710](https://www.openstreetmap.org/node/4698224710) | 5.679633, -0.286434 | -7359, 7701 | unnamed (residential) | 47° | crossing:bell=yes | Ayawaso | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.679633,-0.286434) |
| L21 | [3063492879](https://www.openstreetmap.org/node/3063492879) | 5.680325, -0.285615 | -7269, 7777 | Anyaa-Awoshie Road (tertiary, asphalt) | 16° | - | Ayawaso | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.680325,-0.285615) |
| L21 | [12842163570](https://www.openstreetmap.org/node/12842163570) | 5.680419, -0.285484 | -7254, 7788 | unnamed (residential) | 16° | - | Ayawaso | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.680419,-0.285484) |
| L22 | [5853017599](https://www.openstreetmap.org/node/5853017599) | 5.682352, -0.277868 | -6410, 8001 | unnamed (path) | 57° | - | Pokuase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.682352,-0.277868) |
| L23 | [1986177777](https://www.openstreetmap.org/node/1986177777) | 5.682538, -0.278417 | -6471, 8022 | (no road joined) | -° | - | Pokuase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.682538,-0.278417) |
| L24 | [8918737585](https://www.openstreetmap.org/node/8918737585) | 5.682697, -0.278887 | -6523, 8040 | (no road joined) | -° | - | Pokuase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.682697,-0.278887) |
| L25 | [13004640925](https://www.openstreetmap.org/node/13004640925) | 5.682836, -0.279257 | -6564, 8055 | unnamed (residential) | 86° | - | Pokuase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.682836,-0.279257) |
| L26 | [1986177787](https://www.openstreetmap.org/node/1986177787) | 5.682977, -0.279846 | -6630, 8070 | (no road joined) | -° | - | Pokuase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.682977,-0.279846) |
| L27 | [132444150](https://www.openstreetmap.org/node/132444150) | 5.683321, -0.292639 | -8047, 8109 | Amanfrom Road (tertiary, asphalt) | 81° | - | Amanfrom | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.683321,-0.292639) |
| L28 | [132444155](https://www.openstreetmap.org/node/132444155) | 5.687241, -0.294818 | -8288, 8542 | unnamed (residential) | 31° | - | Fise | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.687241,-0.294818) |
| L29 | [4453529188](https://www.openstreetmap.org/node/4453529188) | 5.695381, -0.297425 | -8577, 9442 | unnamed (unclassified) | 73° | - | Fise | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.695381,-0.297425) |

#### Accra to Tema (Cape gauge): 26 level crossing nodes at 24 sites

| Site | Node | Lat, lon | x, y (m) | Road (class, surface) | Angle | Tags | Near | Street View |
|---|---|---|---|---|---|---|---|---|
| L30 | [3477660711](https://www.openstreetmap.org/node/3477660711) | 5.602188, -0.215052 | 548, -864 | Pascal Gaye Lane (tertiary, unpaved) | 84° | - | Alajo North | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.602188,-0.215052) |
| L31 | [3914659139](https://www.openstreetmap.org/node/3914659139) | 5.604196, -0.211254 | 969, -642 | unnamed (service) | 87° | - | Alajo North | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.604196,-0.211254) |
| L32 | [5598958829](https://www.openstreetmap.org/node/5598958829) | 5.605244, -0.209245 | 1192, -526 | unnamed (service) | 86° | - | Alajo North | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.605244,-0.209245) |
| L33 | [5598958826](https://www.openstreetmap.org/node/5598958826) | 5.605634, -0.208524 | 1272, -483 | unnamed (service) | 89° | - | Alajo North | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.605634,-0.208524) |
| L34 | [1098135880](https://www.openstreetmap.org/node/1098135880) | 5.606808, -0.206301 | 1518, -353 | Olusegun Obasanjo High Street (primary, asphalt, 2 lanes, one way) | 63° | crossing:barrier=no | Dzorwulu | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.606808,-0.206301) |
| L34 | [1098135881](https://www.openstreetmap.org/node/1098135881) | 5.606750, -0.206404 | 1506, -359 | Olusegun Obasanjo High Street (primary, asphalt, 2 lanes, one way) | 62° | crossing:barrier=no | Dzorwulu | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.606750,-0.206404) |
| L35 | [12376462561](https://www.openstreetmap.org/node/12376462561) | 5.608605, -0.201290 | 2073, -154 | Adama Akuredza Avenue (residential) | 89° | - | Dzorwulu | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.608605,-0.201290) |
| L36 | [7730938112](https://www.openstreetmap.org/node/7730938112) | 5.609868, -0.195283 | 2738, -14 | unnamed (residential) | 81° | - | Roman Ridge | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.609868,-0.195283) |
| L37 | [7730938104](https://www.openstreetmap.org/node/7730938104) | 5.609997, -0.194659 | 2808, -0 | unnamed (service) | 81° | - | Roman Ridge | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.609997,-0.194659) |
| L38 | [7730938126](https://www.openstreetmap.org/node/7730938126) | 5.610158, -0.193923 | 2889, 18 | unnamed (service) | 82° | - | Roman Ridge | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.610158,-0.193923) |
| L39 | [1985796454](https://www.openstreetmap.org/node/1985796454) | 5.611176, -0.191474 | 3160, 130 | Nii Noi Fetreke Road (unclassified) | 64° | - | Airport West | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.611176,-0.191474) |
| L40 | [133027052](https://www.openstreetmap.org/node/133027052) | 5.618686, -0.171753 | 5345, 961 | unnamed (track) | 89° | - | Shiashie | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.618686,-0.171753) |
| L41 | [5716124874](https://www.openstreetmap.org/node/5716124874) | 5.620393, -0.160060 | 6641, 1150 | unnamed (service, asphalt) | 80° | - | Shiashie | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.620393,-0.160060) |
| L42 | [5116452876](https://www.openstreetmap.org/node/5116452876) | 5.619688, -0.114957 | 11638, 1072 | Okpoigonno Road (unclassified) | 90° | - | Okpoi Gonno | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619688,-0.114957) |
| L43 | [3914659122](https://www.openstreetmap.org/node/3914659122) | 5.619662, -0.108335 | 12371, 1070 | unnamed (unclassified) | 73° | crossing:barrier=no | Okpoi Gonno | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619662,-0.108335) |
| L44 | [5950409123](https://www.openstreetmap.org/node/5950409123) | 5.619583, -0.099234 | 13380, 1061 | (no road joined) | -° | - | Greda Estate | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619583,-0.099234) |
| L45 | [1586329632](https://www.openstreetmap.org/node/1586329632) | 5.619526, -0.091550 | 14231, 1055 | Baatsonaa Road (tertiary, asphalt) | 47° | - | Addogonno | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619526,-0.091550) |
| L46 | [4453960863](https://www.openstreetmap.org/node/4453960863) | 5.619445, -0.071293 | 16475, 1046 | (no road joined) | -° | - | Kwasiman | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619445,-0.071293) |
| L47 | [9929131572](https://www.openstreetmap.org/node/9929131572) | 5.618937, -0.062555 | 17443, 991 | unnamed (service); unnamed (service) | 85° | - | Community 13 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.618937,-0.062555) |
| L48 | [8894134786](https://www.openstreetmap.org/node/8894134786) | 5.615016, -0.055818 | 18190, 557 | unnamed (service) | 87° | - | Community 13 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.615016,-0.055818) |
| L49 | [5085339299](https://www.openstreetmap.org/node/5085339299) | 5.611761, -0.046328 | 19241, 198 | Numawose Road (tertiary, asphalt) | 78° | crossing:barrier=no | Asoprotwona | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.611761,-0.046328) |
| L50 | [5085339302](https://www.openstreetmap.org/node/5085339302) | 5.613912, -0.028425 | 21224, 436 | Accra-Tema Beach Road (primary, asphalt) | 26° | crossing:barrier=no | SSNIT Flats | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.613912,-0.028425) |
| L51 | [2108516664](https://www.openstreetmap.org/node/2108516664) | 5.616033, -0.022348 | 21898, 671 | unnamed (service, one way) | 75° | - | SSNIT Flats | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.616033,-0.022348) |
| L51 | [6901557818](https://www.openstreetmap.org/node/6901557818) | 5.615992, -0.022431 | 21888, 666 | unnamed (service, one way) | 79° | - | SSNIT Flats | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.615992,-0.022431) |
| L52 | [3914659091](https://www.openstreetmap.org/node/3914659091) | 5.619336, -0.015147 | 22695, 1036 | (no road joined) | -° | - | SSNIT Flats | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619336,-0.015147) |
| L53 | [1810234993](https://www.openstreetmap.org/node/1810234993) | 5.622969, -0.007798 | 23509, 1438 | unnamed (service, dirt) | 86° | - | Community 2 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.622969,-0.007798) |

#### Tema to Mpakadan (standard gauge, new): 12 level crossing nodes at 11 sites

| Site | Node | Lat, lon | x, y (m) | Road (class, surface) | Angle | Tags | Near | Street View |
|---|---|---|---|---|---|---|---|---|
| L54 | [13997828141](https://www.openstreetmap.org/node/13997828141) | 5.622630, -0.007640 | 23527, 1401 | unnamed (service, dirt) | 85° | - | Community 2 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.622630,-0.007640) |
| L55 | [3914659062](https://www.openstreetmap.org/node/3914659062) | 5.634154, 0.006730 | 25118, 2676 | unnamed (service) | 79° | - | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.634154,0.006730) |
| L56 | [1810235090](https://www.openstreetmap.org/node/1810235090) | 5.634616, 0.006945 | 25142, 2727 | unnamed (service, one way) | 75° | supervised=no | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.634616,0.006945) |
| L56 | [1810235092](https://www.openstreetmap.org/node/1810235092) | 5.634717, 0.006991 | 25147, 2738 | unnamed (service, one way) | 67° | supervised=no | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.634717,0.006991) |
| L57 | [3914656847](https://www.openstreetmap.org/node/3914656847) | 5.636303, 0.008487 | 25313, 2914 | unnamed (service) | 86° | - | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.636303,0.008487) |
| L58 | [3914659059](https://www.openstreetmap.org/node/3914659059) | 5.639254, 0.011088 | 25601, 3240 | unnamed (service) | 33° | - | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.639254,0.011088) |
| L59 | [12749877308](https://www.openstreetmap.org/node/12749877308) | 5.676381, -0.006555 | 23645, 7345 | unnamed (residential, sand) | 90° | - | Community 8 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.676381,-0.006555) |
| L60 | [10578342661](https://www.openstreetmap.org/node/10578342661) | 5.706237, -0.012847 | 22947, 10646 | unnamed (residential) | 68° | - | Tulaku | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.706237,-0.012847) |
| L61 | [1797681820](https://www.openstreetmap.org/node/1797681820) | 5.709068, -0.013180 | 22910, 10960 | unnamed (unclassified) | 80° | - | Bethlehem | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.709068,-0.013180) |
| L62 | [13112866081](https://www.openstreetmap.org/node/13112866081) | 5.727664, -0.006508 | 23648, 13016 | Nii Oglie Road (tertiary, ground, 2 lanes) | 86° | - | Saki | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.727664,-0.006508) |
| L63 | [7187875584](https://www.openstreetmap.org/node/7187875584) | 5.739269, -0.001891 | 24159, 14300 | unnamed (residential) | 84° | - | Sebrepor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.739269,-0.001891) |
| L64 | [5554491370](https://www.openstreetmap.org/node/5554491370) | 5.763747, 0.003990 | 24809, 17007 | unnamed (residential) | 86° | - | Mataheko | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.763747,0.003990) |

#### Tema yard track: 1 level crossing node at 1 site

| Site | Node | Lat, lon | x, y (m) | Road (class, surface) | Angle | Tags | Near | Street View |
|---|---|---|---|---|---|---|---|---|
| L65 | [13997828142](https://www.openstreetmap.org/node/13997828142) | 5.622674, -0.007662 | 23524, 1406 | unnamed (service, dirt) | 90° | - | Community 2 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.622674,-0.007662) |

#### Abandoned line north of Afienya (OSM way 169866118, no name): 3 level crossing nodes at 3 sites

| Site | Node | Lat, lon | x, y (m) | Road (class, surface) | Angle | Tags | Near | Street View |
|---|---|---|---|---|---|---|---|---|
| L66 | [5883457992](https://www.openstreetmap.org/node/5883457992) | 5.821854, 0.015571 | 26089, 23433 | unnamed (unclassified) | 77° | - | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.821854,0.015571) |
| L67 | [5883457991](https://www.openstreetmap.org/node/5883457991) | 5.822361, 0.015580 | 26090, 23489 | N2 (trunk) | 22° | - | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.822361,0.015580) |
| L68 | [5883458035](https://www.openstreetmap.org/node/5883458035) | 5.822713, 0.015626 | 26095, 23528 | (no road joined) | -° | - | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.822713,0.015626) |

#### Foot crossings (railway=crossing), listed apart: 6 nodes

F6 lies on no railway way: it sits on a motorway slip road at Ashaiman West, a mapping slip **[Mine]**.

| Site | Node | Line | Lat, lon | x, y (m) | Way | Angle | Near | Street View |
|---|---|---|---|---|---|---|---|---|
| F1 | [6011640174](https://www.openstreetmap.org/node/6011640174) | Accra to Nsawam (Cape gauge) | 5.628562, -0.229069 | -1005, 2053 | unnamed (path) | 75° | Achimota | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.628562,-0.229069) |
| F2 | [6535455985](https://www.openstreetmap.org/node/6535455985) | Accra to Nsawam (Cape gauge) | 5.635727, -0.230908 | -1208, 2845 | unnamed (path) | 76° | Parakuo Estate | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.635727,-0.230908) |
| F3 | [6535455944](https://www.openstreetmap.org/node/6535455944) | Accra to Nsawam (Cape gauge) | 5.635995, -0.231019 | -1221, 2875 | unnamed (path) | 67° | Parakuo Estate | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.635995,-0.231019) |
| F4 | [5821109221](https://www.openstreetmap.org/node/5821109221) | Accra to Nsawam (Cape gauge) | 5.644484, -0.235129 | -1676, 3814 | unnamed (footway) | 67° | Parakuo Estate | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.644484,-0.235129) |
| F5 | [5028629740](https://www.openstreetmap.org/node/5028629740) | Accra to Tema (Cape gauge) | 5.619520, -0.085692 | 14880, 1054 | unnamed (path) | 36° | Addogonno | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619520,-0.085692) |
| F6 | [6010344082](https://www.openstreetmap.org/node/6010344082) | (on no rail way) | 5.684380, -0.025988 | 21492, 8229 | unnamed (motorway_link, asphalt, one way) | -° | Ashaiman West | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.684380,-0.025988) |

### 4.5 Where roads meet the railways without a crossing point

Found by intersecting every rail way with every road way that shares no node with it. Reading: "road over rail" is
a road bridge or a rail tunnel; "rail over road" a rail bridge; "no bridge tags" means the map draws the two
crossing with nothing to say how, so either a level crossing nobody has mapped or a bridge without its tag. On the
new line there are 15 such spots, among them the Aflao Road (a trunk road) near Community 9, which is surely a bridge
**[Mine]**. 50 places, nearby carriageways merged:

| Line | Reading | Roads | Lat, lon | x, y (m) | Near | Street View |
|---|---|---|---|---|---|---|
| Abandoned or disused | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.816960, 0.014038 | 25920, 22892 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.816960,0.014038) |
| Abandoned or disused | no bridge tags: unmapped crossing or missing bridge | unnamed (service) | 5.820207, 0.015251 | 26054, 23251 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.820207,0.015251) |
| Abandoned or disused | no bridge tags: unmapped crossing or missing bridge | unnamed (residential); unnamed (service) | 5.822590, 0.015610 | 26094, 23515 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.822590,0.015610) |
| Accra to Nsawam | road over rail | unnamed (path) | 5.553705, -0.218907 | 121, -6225 | Adedeinkpo | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.553705,-0.218907) |
| Accra to Nsawam | road over rail | Graphic Road (primary) | 5.555786, -0.220095 | -11, -5995 | Adedeinkpo | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.555786,-0.220095) |
| Accra to Nsawam | road over rail | Ring Road West High Street (primary) | 5.568712, -0.218949 | 116, -4566 | South Industrial Area | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.568712,-0.218949) |
| Accra to Nsawam | road over rail | Nsawam Road (trunk) | 5.589026, -0.218278 | 191, -2319 | Alajo | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.589026,-0.218278) |
| Accra to Nsawam | rail under road | Divers Street (trunk_link); George Walker Bush Highway (trunk); unnamed (footway) | 5.612495, -0.227271 | -806, 276 | Abofu | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.612495,-0.227271) |
| Accra to Nsawam | road over rail | Achimota Forest Road (primary); unnamed (footway) | 5.620158, -0.229195 | -1019, 1123 | Achimota | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.620158,-0.229195) |
| Accra to Nsawam | road over rail | Nsawam Road (trunk); unnamed (secondary) | 5.665048, -0.270682 | -5614, 6088 | Ofankor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.665048,-0.270682) |
| Accra to Nsawam | road over rail | Awoshie - Kwabenya Road (primary); unnamed (tertiary) | 5.682438, -0.278123 | -6439, 8011 | Pokuase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.682438,-0.278123) |
| Accra to Nsawam | road over rail | unnamed (tertiary) | 5.682651, -0.278751 | -6508, 8034 | Pokuase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.682651,-0.278751) |
| Accra to Tema | rail over road | Liberation Road (trunk) | 5.618462, -0.176202 | 4852, 936 | South Legon | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.618462,-0.176202) |
| Accra to Tema | rail over road | Airport Bypass (secondary) | 5.618669, -0.172068 | 5310, 959 | Shiashie | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.618669,-0.172068) |
| Accra to Tema | road over rail | Airport Hills Flyover (secondary); unnamed (footway) | 5.619745, -0.152774 | 7448, 1078 | Martey Tsuru | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619745,-0.152774) |
| Accra to Tema | rail over road | unnamed (residential) | 5.619881, -0.138178 | 9065, 1093 | East Airport | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619881,-0.138178) |
| Accra to Tema | road over rail | Agblezaa-Manet Road (secondary) | 5.619789, -0.124717 | 10556, 1083 | East Airport | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619789,-0.124717) |
| Accra to Tema | road over rail | Accra-Ashaiman Road (primary) | 5.619444, -0.071274 | 16477, 1046 | Kwasiman | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.619444,-0.071274) |
| Accra to Tema | road over rail | unnamed (secondary); unnamed (service) | 5.625333, -0.004281 | 23899, 1700 | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.625333,-0.004281) |
| Branch at the Alajo junction | road over rail | Olusegun Obasanjo High Street (primary) | 5.605443, -0.204402 | 1728, -504 | Pig Farm | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.605443,-0.204402) |
| Tema to Mpakadan | road over rail | unnamed (secondary); unnamed (service) | 5.625298, -0.004353 | 23891, 1696 | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.625298,-0.004353) |
| Tema to Mpakadan | road over rail | unnamed (secondary) | 5.631824, 0.005169 | 24946, 2418 | Ports & Harbour | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.631824,0.005169) |
| Tema to Mpakadan | road over rail | Fishing Harbour Road (tertiary) | 5.643764, 0.012004 | 25702, 3739 | Community 1 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.643764,0.012004) |
| Tema to Mpakadan | road over rail | Sanyo Road (tertiary) | 5.651411, 0.005021 | 24928, 4584 | Community 1 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.651411,0.005021) |
| Tema to Mpakadan | road over rail | Kpone Road (secondary) | 5.662162, -0.001468 | 24209, 5773 | Community 4 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.662162,-0.001468) |
| Tema to Mpakadan | road under rail | unnamed (unclassified) | 5.683864, -0.009167 | 23355, 8173 | Community 9 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.683864,-0.009167) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | Aflao Road (tertiary); Aflao Road (trunk) | 5.687780, -0.010319 | 23228, 8606 | Community 9 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.687780,-0.010319) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | Aflao Road (tertiary) | 5.688361, -0.010423 | 23216, 8670 | Community 9 | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.688361,-0.010423) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.691075, -0.010808 | 23173, 8970 | Tulaku | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.691075,-0.010808) |
| Tema to Mpakadan | road under rail | unnamed (tertiary) | 5.699391, -0.011935 | 23048, 9889 | Tulaku | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.699391,-0.011935) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | Golf City Main Street (residential) | 5.711391, -0.012925 | 22938, 11216 | Bethlehem | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.711391,-0.012925) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.714507, -0.011774 | 23065, 11561 | Bethlehem | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.714507,-0.011774) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.715395, -0.011442 | 23102, 11659 | Bethlehem | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.715395,-0.011442) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | Nii Afotey Agbo Road (unclassified) | 5.717308, -0.010633 | 23192, 11871 | Freetown | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.717308,-0.010633) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.720890, -0.009243 | 23345, 12267 | Freetown | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.720890,-0.009243) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.731251, -0.005104 | 23803, 13413 | Saki | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.731251,-0.005104) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.741306, -0.001085 | 24248, 14525 | Sebrepor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.741306,-0.001085) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.745892, 0.000743 | 24450, 15032 | Sebrepor | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.745892,0.000743) |
| Tema to Mpakadan | road over rail | unnamed (unclassified) | 5.754070, 0.003513 | 24757, 15937 | Mataheko | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.754070,0.003513) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.766566, 0.004131 | 24825, 17319 | Mataheko | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.766566,0.004131) |
| Tema to Mpakadan | rail over road | Kings Avenue (residential) | 5.772435, 0.004425 | 24857, 17968 | New Abelekuma | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.772435,0.004425) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.786076, 0.005203 | 24943, 19476 | New Abelekuma | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.786076,0.005203) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.788403, 0.005330 | 24957, 19734 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.788403,0.005330) |
| Tema to Mpakadan | no bridge tags: unmapped crossing or missing bridge | unnamed (residential) | 5.789830, 0.005409 | 24965, 19892 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.789830,0.005409) |
| Tema to Mpakadan | rail over road | unnamed (primary) | 5.800684, 0.006600 | 25097, 21092 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.800684,0.006600) |
| Tema to Mpakadan | rail over road | unnamed (residential) | 5.802511, 0.007431 | 25189, 21294 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.802511,0.007431) |
| Tema to Mpakadan | rail over road | unnamed (residential) | 5.806316, 0.009174 | 25382, 21715 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.806316,0.009174) |
| Tema to Mpakadan | rail at layer -1, road untagged: unclear | unnamed (residential) | 5.818005, 0.013755 | 25888, 23008 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.818005,0.013755) |
| Tema to Mpakadan | road over rail | unnamed (trunk) | 5.818202, 0.013735 | 25886, 23029 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.818202,0.013735) |
| Tema to Mpakadan | rail at layer -1, road untagged: unclear | unnamed (residential) | 5.818785, 0.013673 | 25879, 23094 | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.818785,0.013673) |

### 4.6 Crossing nodes just outside the game area

21 nodes inside the detail box but outside `REGION`: the Nsawam line beyond Amasaman and the abandoned line north of
Afienya. Listed so the edge is known.

| Node | Line | Lat, lon | x, y (m) | Road | Tags | Near | Street View |
|---|---|---|---|---|---|---|---|
| [5995957990](https://www.openstreetmap.org/node/5995957990) | (on no rail way) | 5.820715, -0.349232 | -14312, 23304 | unnamed (residential) | - | Adamukurom | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.820715,-0.349232) |
| [5994746888](https://www.openstreetmap.org/node/5994746888) | Abandoned or disused | 5.735757, -0.400161 | -19956, 13910 | unnamed (unclassified, unpaved) | - | Dome Faase | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.735757,-0.400161) |
| [3211744236](https://www.openstreetmap.org/node/3211744236) | Abandoned or disused | 5.738897, -0.379520 | -17669, 14256 | unnamed (residential) | - | Adjen Kotoku | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.738897,-0.379520) |
| [5995841939](https://www.openstreetmap.org/node/5995841939) | Abandoned or disused | 5.827064, -0.346576 | -14018, 24006 | unnamed (residential) | - | Oparekurom | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.827064,-0.346576) |
| [5883458078](https://www.openstreetmap.org/node/5883458078) | Abandoned or disused | 5.827398, 0.016206 | 26159, 24046 | unnamed (residential) | - | Afienya | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.827398,0.016206) |
| [4453534122](https://www.openstreetmap.org/node/4453534122) | Accra to Nsawam (Cape gauge) | 5.706672, -0.302990 | -9193, 10691 | Elephant Street (secondary, asphalt, 2 lanes) | crossing:barrier=double_half | Amasaman | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.706672,-0.302990) |
| [2360467151](https://www.openstreetmap.org/node/2360467151) | Accra to Nsawam (Cape gauge) | 5.720977, -0.321881 | -11285, 12273 | Opah Road (unclassified) | - | Treba | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.720977,-0.321881) |
| [11107507438](https://www.openstreetmap.org/node/11107507438) | Accra to Nsawam (Cape gauge) | 5.724611, -0.326220 | -11766, 12675 | unnamed (residential) | - | Treba | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.724611,-0.326220) |
| [11107507440](https://www.openstreetmap.org/node/11107507440) | Accra to Nsawam (Cape gauge) | 5.725153, -0.327469 | -11904, 12735 | unnamed (residential) | - | Treba | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.725153,-0.327469) |
| [11107507439](https://www.openstreetmap.org/node/11107507439) | Accra to Nsawam (Cape gauge) | 5.727796, -0.341575 | -13466, 13028 | unnamed (residential) | - | Treba | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.727796,-0.341575) |
| [4657859971](https://www.openstreetmap.org/node/4657859971) | Accra to Nsawam (Cape gauge) | 5.737215, -0.351911 | -14611, 14070 | unnamed (tertiary) | - | Adjen Kotoku | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.737215,-0.351911) |
| [3211744254](https://www.openstreetmap.org/node/3211744254) | Abandoned or disused + Accra to Nsawam (Cape gauge) | 5.742893, -0.361141 | -15633, 14698 | unnamed (tertiary); unnamed (residential) | - | Kotoku Newtown | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.742893,-0.361141) |
| [3211744393](https://www.openstreetmap.org/node/3211744393) | Accra to Nsawam (Cape gauge) | 5.750860, -0.362514 | -15785, 15579 | unnamed (tertiary) | - | Koteman | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.750860,-0.362514) |
| [3211744468](https://www.openstreetmap.org/node/3211744468) | Accra to Nsawam (Cape gauge) | 5.762999, -0.370153 | -16631, 16922 | unnamed (unclassified) | - | Nii Aboman | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.762999,-0.370153) |
| [3211744502](https://www.openstreetmap.org/node/3211744502) | Accra to Nsawam (Cape gauge) | 5.770552, -0.371969 | -16832, 17757 | unnamed (tertiary, dirt) | - | Twento | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.770552,-0.371969) |
| [13136357009](https://www.openstreetmap.org/node/13136357009) | Accra to Nsawam (Cape gauge) | 5.772390, -0.373117 | -16959, 17960 | unnamed (residential) | - | Twento | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.772390,-0.373117) |
| [3211744533](https://www.openstreetmap.org/node/3211744533) | Accra to Nsawam (Cape gauge) | 5.774594, -0.372461 | -16886, 18204 | unnamed (residential) | - | Twento | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.774594,-0.372461) |
| [6006214727](https://www.openstreetmap.org/node/6006214727) | Accra to Nsawam (Cape gauge) | 5.797636, -0.360442 | -15554, 20752 | unnamed (residential) | - | Kwasi Lame | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.797636,-0.360442) |
| [14184376216](https://www.openstreetmap.org/node/14184376216) | Accra to Nsawam (Cape gauge) | 5.797645, -0.361534 | -15676, 20753 | unnamed (residential); unnamed (residential) | - | Kwasi Lame | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.797645,-0.361534) |
| [6004376161](https://www.openstreetmap.org/node/6004376161) | Accra to Nsawam (Cape gauge) | 5.798535, -0.359227 | -15420, 20851 | unnamed (residential) | - | Sakyikrom | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.798535,-0.359227) |
| [6005478039](https://www.openstreetmap.org/node/6005478039) | Accra to Nsawam (Cape gauge) | 5.807964, -0.355038 | -14956, 21894 | unnamed (residential); unnamed (residential) | - | Sakyikrom | [view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=5.807964,-0.355038) |

---

## 5. What this suggests for the game (for Kobina to decide)

1. **Four kinds, set per site**: *open with flagman* (default on the old lines' tar roads), *barrier* (where Street
   View shows a boom; the Tema port four first), *open, signs only or informal* (small residential, service and
   earth roads, and the new line's northern crossings), and *bridge* (no crossing; part of the rail bridge work).
2. **Panels by site**: pavers with check rails, timber boards, or tar to the rail; tar broken along the rails as a
   wear state for the worst ones (Circle).
3. **The road stays flat; the track comes down to it.** In town, lower the ballast bank to road level over the last
   few metres; ramp the road up only on banked track.
4. **The flagman is the main piece of furniture**: one Adam person per open crossing with a red flag and a
   reflective vest, standing at the roadside and stepping out 45 to 60 s before a train; police at Circle at peak
   hours. Few signs, rarely a stop line, bollards and blocks at the kerb ends, traders close by.
5. **Street life**: cars stop 5 to 15 m short; some queue over the rails in jams; some dash; okadas slip past the
   flag; people walk along the track; the train horns at each crossing.
6. **Data**: 68 road sites in the game area, plus 7 stale nodes to drop, 1 missing tag to add and 15 new-line spots to
   settle (bridge or crossing), each from Street View, grouped by kind as `00-what-is-needed.md` section 3 item 4
   asks.

---

## 6. Not found

- **Street View at any site**: not looked at (no browser allowed). The kind of each crossing is unchecked.
- **Ghana's road sign manual and Highway Code**: not online. The exact crossing signs (gate, no gate, countdown
  markers, cross) and their sizes are unconfirmed; the British pair is a guess.
- **Ghana's standard for crossings**: no profile, ramp length or height, panel width, flangeway width or boom length
  from Ghana Railway Development Authority, Ghana Railway Company, Ghana Highway Authority or the Department of Urban
  Roads. Foreign handbooks were not opened (the US one was too large to fetch).
- **A "concrete ramp for cars"**: not in any picture or report.
- **Which crossings have barriers, lights or bells today**: the 2011 WEGH supply and the 2012 Tema barriers are
  documented, but not where they are now or whether they work.
- **Keeper's huts**: none found.
- **How long before a train the road is closed**: one report only (within 60 s).
- **The new line's level crossings**: how many it has, where, and what equipment; the release counts bridges only.
- **The Nsawam line's service** today.
- **Pictures**: only one Accra crossing has a Commons photo with a position (L39); the Circle set has none. No
  YouTube titles or descriptions of Accra crossings turned up in search.
- Two pages could not be read (blocked): the 5 Aug 2026 feature "Safety on Track, Progress on Rail" (Modern Ghana)
  and the 28 Oct 2026 GhanaWeb report of the Community 25 death; both are used above only through search summaries.
