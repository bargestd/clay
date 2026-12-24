# Railways research 04: the train

Web research, 10 Dec 2026. No code or data was changed. The question, in Kobina's words: "our train is also good for a
start but too basic. we need it upgraded and fitted with interior and dashboard, and all the materials to bring it up
to speed with reality. we need a way for the player to drive it". The list of work is `00-what-is-needed.md` (parts 2.4,
7, 8 and 11). This file covers the trains themselves: which ones really run in the game's area, what they are made of,
the numbers a physics model needs, the cab, the saloon, the lights and sounds, and how Ghana uses them.

## How to read the marks

- **[Source]**: the maker, an operator, an encyclopaedia table or an official body said it. **[Source, summary only]**:
  I saw only a search engine's summary of the page, not the page itself.
- **[Press]**: a journalist reported it.
- **[Forum]**: an enthusiast site or a fan page said it.
- **[Photo]**: a photo caption or a description of a photo I did not open.
- **[Seen]**: I looked at the picture myself. The 30 pictures are in `docs/screens/rail/refs/train/` (git-ignored); the
  file names and sources are in `sources.md` there.
- **[Rumour]**: said somewhere without backing.
- **[Mine]**: my own reading, estimate or arithmetic.
- **[Ours]**: what our own code or files say today.

---

## 0. The short version

1. **Both of Ghana's new trains run on the new standard-gauge line, and they are two different trains.** Unit 001 is a
   Pesa **Regio160**, the same type as the Czech Railways class 847 "RegioFox", with its own rounder nose. Unit 002 is
   a classic Pesa **Link** (the two-car Link II, of the type Deutsche Bahn bought as class 632). Both are two-car,
   about 44 m, 1,435 mm gauge, 120 km/h. [Source](https://www.rynek-kolejowy.pl/wiadomosci/link-dla-ghany-wyruszyl-w-droge-poplynie-statkiem-120689.html),
   [Source](https://railwaygazette.com/traction-and-rolling-stock/dmu-for-ghana-unveiled-in-poland/65887.article).
   **For the game**: our model is 002 and is the right train for the new line. 001 is a second body on the same layout
   (two cars on three bogies, the middle one shared), so it can share the underframe, bogies, physics and much of the
   saloon, and needs its own nose, doors and livery.
2. **Unit 001 has never run on the old Accra to Tema line.** The game's note "unit 001, a Regio160" on the old line is
   wrong on the line, right on the type [Ours]. The old Cape-gauge lines run blue locomotive-hauled coaches behind
   General Motors diesels, and Chinese-built diesel units from 2009 in a flag livery. **For the game**: the old line's
   train should be a locomotive and four blue coaches (or the old Tangshan unit), not a Pesa. That changes question 1 of
   part 11 for Kobina.
3. **The physics numbers are good enough to build on** (table in section 7): about 84 to 92 t empty and in service,
   100 t at most, two MTU diesel powerpacks of 390 kW, starting acceleration 0.74 m/s² up to 30 km/h, 120 km/h top
   speed in Ghana. Today's runtime already uses 0.7 m/s² [Ours], which matches.
4. **The brakes are a blend of three, and the train says so on its side.** Unit 001 carries the marking
   "KE-R-A-Mg-H" [Seen]: air brakes on discs that weigh the load, a magnetic track brake for emergencies, and a
   hydraulic brake in the gearbox (the retarder) that slows the train without wear. **For the game**: model the
   retarder first, the discs blended in, and the track brake only on an emergency.
5. **The cab is known from the Polish and German Links, not from Ghana's.** A dark grey wrap-round desk with three or
   four screens, a speed dial drawn on the middle screen, two round air gauges, a field of lit buttons, two main levers
   and a small third one, red emergency mushrooms, a door camera screen, one big wiper [Seen]. No photo of Ghana's own
   desk was found. **For the game**: build the desk from the Link photos; label the functions as our own choice where
   the photos do not show them.
6. **Ghana's saloon is known for 001 and not for 002.** 001: 2+2 seats in charcoal moquette with grey and orange
   strokes, dark leatherette headrests, wood-edged tables, grey speckled floor, light grey walls, two long LED light
   lines in the ceiling, six wider first-class seats behind glass, blue passenger screens listing Ghana's stations
   [Seen]. **For the game**: 001's saloon can be built to the picture now; 002's needs Kobina's photos or a guess from
   the German class 632.
7. **How Ghana uses them**: Tema Harbour to Afienya, 20 km in 39 minutes with two stops on the first commercial run
   (1 Oct 2025), fares GH¢15 to Afienya and GH¢40 to Adome, 150 to 184 people aboard on reported trips, a capacity of
   255. The line is open country with goats, cows and people on it; the horn is used often; one windscreen was broken
   by a stone. [Press](https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html),
   [Press](https://www.graphic.com.gh/news/general-news/saboteurs-offer-ghc20-inducement-to-derail-and-destroy-new-tema-afienya-train.html).
   **For the game**: the real trains run far slower than the 100 km/h our timetable uses [Ours]; a run of about
   30 km/h on average between Tema and Afienya is what Ghana sees.
8. **Sounds**: no recording of a Pesa Link or RegioFox was found on Freesound. The horn is, by the European standard
   these trains are built to, two tones near 370 and 660 Hz. The same MTU engine family drives other European diesel
   units, which is where engine recordings can be looked for (section 5).

---

## 1. Which trains run in the game's area

### 1.1 The new line, Tema to Mpakadan (1,435 mm)

| | Unit 001 | Unit 002 |
|---|---|---|
| Type | Pesa Regio160, built to the Czech class 847 "RegioFox" design | Pesa Link (two-car Link II), of the type DB bought as class 632 |
| Ghana's name | DMU 001, "DMU1" | DMU 002, "DMU2" |
| Presented | 2 Feb 2024 at Bydgoszcz Główna | test runs at Bydgoszcz in Sept 2024 |
| Arrived in Ghana | early April 2024, through Tema port | shipped from Hamburg after 26-27 Sept 2024 |
| In service | opening, 22 Nov 2024; repaired after an April 2024 crash | opening, 22 Nov 2024 |
| Livery (seen) | white, warm grey window band, red then gold stripe along the top of the sides, green doors, the flag on a panel under the windscreen | white, a green stripe from the nose along the sides, yellow doors, the flag as a band across the nose under the windscreen |

Sources for the table:

- The contract was signed in September 2022 for **two units of two different types** with an option on ten more: one
  on the new Regio160 platform, the other a Link [Source](https://pl.wikipedia.org/wiki/PESA_Link),
  [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-drugi-pojazd-dla-ghany-zaczal-testy-to-link-120624.html).
- The first unit, presented on 2 Feb 2024, is "a two-car Regio160 DMU based on Class 847 DMUs supplied to ČD", built
  to EU Stage V emissions [Press](https://railwaygazette.com/traction-and-rolling-stock/dmu-for-ghana-unveiled-in-poland/65887.article).
  Rynek Kolejowy: it "practically exactly matches" the 847 RegioFox [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-dla-ghany-z-serii-regiofox-wnetrza-117338.html).
  Wikipedia lists it as "Pesa 847 series, number 001", completed January 2024 [Source](https://en.wikipedia.org/wiki/Ghana_Railway_Company).
- The second: "Link dla Ghany, o numerze 002" (Link for Ghana, number 002), a classic Link "well known on Polish
  tracks", split in two and taken by road to Hamburg on the night of 26-27 Sept 2024
  [Press](https://www.rynek-kolejowy.pl/wiadomosci/link-dla-ghany-wyruszyl-w-droge-poplynie-statkiem-120689.html).
  Pesa's own release at the opening called the two "type 847 (as run by ČD)" and "BR 632 (as bought by DB)"
  [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesy-w-ghanie-juz-z-pasazerami--121395.html).
- The first unit reached Tema in early April 2024; 120 km/h; a five-year maintenance deal with Pesa
  [Press](https://railwaygazette.com/traction-and-rolling-stock/first-tema-mpakadan-dmu-arrives/66353.article). Pesa's
  own release in Nov 2024 says three years [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesy-w-ghanie-juz-z-pasazerami--121395.html).
  Repairs in Ghana are done by V-Rail, the local partner [Press](https://www.myjoyonline.com/dmu-002-train-repaired-after-colliding-with-goat-near-ashaiman/).
- Both units opened the line on 22 Nov 2024 [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-rail-line-commissioned-2-new-trains-start-operations.html).
  Commercial service started again on 1 Oct 2025 after a pause for repairs to the line
  [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-passenger-rail-service-to-begin-october-1-after-successful-test-runs.html).
- The option on ten more (now said to be ten more 847s) had not been taken up by 30 March 2026; Pesa's head said the
  change of government made it hard to say when [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-kolejne-kraje-z-afryki-pytaja-o-pociagi-spalinowe-136522.html).
  Some outlets wrote "12 trains" for the framework deal; only two exist
  [Press](https://www.railwaypro.com/wp/pesa-poland-delivers-trains-to-ghana/).
- The livery row is [Seen] in `ghana-001-rk-02.jpg`, `ghana-001-rk-03.jpg`, `ghana-001-repair-ghana-2024.jpg` and
  `ghana-002-link-bydgoszcz-2024-09.jpg`. Rynek Kolejowy: mostly white, the flag on the front, stripes in the national
  colours under the windows [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-dla-ghany-z-serii-regiofox-wnetrza-117338.html).

**For our model** [Mine]: `blender/trains/pesa_link.py` describes 002's livery as "green on one car and red on the
other from the cab to the door and gold from the door to the joint". In the pictures I saw, **red then gold along the
top of the side is 001's**; 002's nose car carries **a green stripe**. I could not see 002's second car. Worth checking
against Kobina's 15 photos in the look check.

### 1.2 What "unit 001, a Regio160" really is

- **Maker**: Pesa Bydgoszcz, Poland [Press](https://railwaygazette.com/traction-and-rolling-stock/dmu-for-ghana-unveiled-in-poland/65887.article).
- **Type**: "Regio160" is Pesa's newer platform name; its diesel two-car version is the ČD class 847 "RegioFox"
  (Pesa's product page address reads "regio160-847-eco-dmu") [Source, summary only](https://pesa.pl/en/produkty/regio-160/regio160-847-eco-dmu/).
  Czech Wikipedia calls the 847 a Czech variant of the Link II [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847).
  Railcolor files the Ghana unit as "Pesa Regio 140 DMU Ghana" [Forum](https://railcolornews.com/?p=126153). So it is
  a Link II underneath with a new nose, new interior and a newer MTU engine.
- **Gauge**: 1,435 mm. It runs on the Tema to Mpakadan line, never on the old 1,067 mm line.
- **Look** [Seen, `ghana-001-rk-01.jpg`, `-02`, `-03`]: a rounder, taller nose than 002's; a black wrap-round windscreen;
  a white LED destination display above it ("1ADOME") with one round headlamp above that; "001" in black under the
  windscreen; the flag (red, gold with the black star, green) on a raised panel; at each lower corner a black lamp
  cluster with a white headlamp and a red tail lamp; a grille with the Pesa badge between them; the Scharfenberg
  coupler in a black recess. No separate cab side door shows on 001 or on the Czech 847 [Seen,
  `regiofox-847-010-side.jpg`]; the cab seems to be reached through the saloon [Mine].
- **Its history**: on its first day of tests, 18 April 2024, it hit an unmanned vehicle standing on the track at
  km 76+100, on a curve in the Asuogyaman district; the emergency brake was applied but it could not stop; "minor
  damage to the driver's cab section"; nobody hurt [Press](https://www.myjoyonline.com/new-ghana-train-on-test-run-involved-in-accident/).
  The body was repaired in Ghana and its powerpack sent back to Bydgoszcz [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-drugi-pojazd-dla-ghany-zaczal-testy-to-link-120624.html).

### 1.3 The old Cape-gauge lines (1,067 mm): Accra to Tema, Accra to Nsawam

- **Locomotive-hauled blue coaches.** In February 2020 a blue and yellow diesel locomotive numbered 167x (the last
  figure is blurred) hauled four blue coaches into Accra station [Seen, `old-line-train-accra-02.jpg`]. The coaches are
  mid blue with a lighter blue window band, white-framed windows that drop open, "2ND" in red, end gangways, and
  "TARE 27 TONS" on the solebar [Seen, `old-line-train-accra-01.jpg`, `-03.jpg`]. Passengers ride with the doors open
  and goats graze beside the line [Seen, `old-line-nsawam-train-2020-still.jpg`, captioned "a train carrying passengers
  from Accra to Nsawam"].
- **The locomotives**: Ghana Railways bought 15 General Motors (GMDD, London, Ontario) GT18LC-2 six-axle
  diesel-electrics of 1,500 hp in 1995 [Source](https://en.wikipedia.org/wiki/Ghana_Railway_Company). Number 1670 in
  2005 was grey with a red stripe, two horns on the cab roof [Seen, `loco-gt18lc2-1670-2005.jpg`]; by 2020 the class
  was blue and yellow [Seen].
- **The Chinese diesel units**: two six-car units (two motor cars and four trailers) built by CNR Tangshan for the
  Accra to Tema shuttle, shipped March 2009, 1,067 mm, 80 km/h, 150 kW traction motors (Vossloh Kiepe electrics, Voith
  gearing), 616 seats in the two [Press](https://www.railwaygazette.com/news/dmus-shipped-to-ghana/33963.article),
  "painted in Ghana colours" [Press](https://www.myjoyonline.com/transport-ministry-acquires-two-new-trains/), launched
  October 2010, numbered 1301-1306 and 1307-1312 [Source](https://en.wikipedia.org/wiki/Ghana_Railway_Company). Car
  1312 at Accra in 2020: a sloping black-fronted cab, horizontal red, gold (with the black star) and green bands, an
  LED number display, round lamps in pairs, a Cape-gauge centre coupler [Seen, `old-line-train-accra-005.jpg`].
- **What runs now**: the 2019 Accra to Tema service used "a DMU which seats 360" [Press](https://www.myjoyonline.com/see-the-schedule-for-the-new-accra-tema-train-service/);
  in July 2022 "the train which has four coaches and transports 362 passengers", GH¢5, GH¢7 first class
  [Press](https://ghanaiantimes.com.gh/accra-tema-shuttle-train-bounces-back/); in May 2026 a "four-coach train" derailed
  at Avenor after hitting two cows, on "deteriorated" wooden sleepers [Press](https://www.graphic.com.gh/news/general-news/tema-accra-bound-train-derails-after-collision-with-stray-cattle-at-avenor.html).
  So the old line's everyday train is a locomotive with four coaches [Mine]. The service stops and starts: suspended
  and resumed in August 2025 [Press](https://www.myjoyonline.com/accra-tema-shuttle-suspended-for-repairs-to-reopen-on-18-august/),
  suspended for repairs again in October 2025 [Press](https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html).
- **Nsawam line**: passenger trains ran in early 2020 [Seen]; in May 2022 neither the Nsawam nor the Tema line was
  running and ten refurbished coaches stood idle [Press](https://graphic.com.gh/news/general-news/accra-train-shuttle-fails-to-bounce-back-7-months-after-rehabilitation-completed.html).
  Whether a train runs to Nsawam in December 2026 I could not find.

### 1.4 Locomotives and freight stock in Accra and Tema

- **Two ex-British Rail class 56** diesel-electric locomotives (built 1976-1983), refurbished in the UK, and **20
  container wagons**, bought for about US$3.18 million for heavy freight; announced and argued over in June-July 2026
  [Press](https://www.myjoyonline.com/transport-ministry-defends-diesel-locomotives-deal-insists-assets-are-modern-cost-effective-and-reliable/),
  [Press, summary only](https://www.myjoyonline.com/npp-questions-governments-refurbished-locomotives-demands-transparency-over-railway-acquisition/).
  Class 56s are standard gauge, so they belong on the Tema to Mpakadan line [Mine].
- **Old wagons** at Accra station: a rusty grey steel box wagon, number 4642, on two-axle bogies [Seen,
  `old-line-wagons-accra-007.jpg`].

---

## 2. The Pesa Link and the 847: the machine

### 2.1 The family

- The Link comes as one, two, three or four cars; Link I one car (B'2', one 565 kW engine), Link II two cars (B'2'B', two
  390 kW engines), Link III three cars (B'2'2'B', two 565 kW engines) [Source](https://pl.wikipedia.org/wiki/PESA_Link).
- Who runs two-car Links: Czech Railways class 844 "RegioShark" (31), Deutsche Bahn class 632 (and 633 three-car),
  Niederbarnimer Eisenbahn, and in Poland series **SA139** (Polregio, Koleje Dolnośląskie, Koleje Wielkopolskie,
  Lubuskie, Zachodniopomorskie) [Source](https://pl.wikipedia.org/wiki/PESA_Link). Fleet number "002 (Ghana)" is in
  the same list [Source](https://en.wikipedia.org/wiki/%C4%8CD_Class_844).
- **SA135 and SA136 are not Links**: SA135 is an older single-car Pesa railbus (type 214Mb, one source; others give no
  type) and SA136 a three-car Pesa of type 219M [Source, summary only](https://www.bip.wzp.pl/sites/bip.wzp.pl/files/articles/zal.nr3doogloszeniaopispojazdowsa136-0070809.docx),
  [Forum, summary only](https://polot.net/en/szt-sa135-pesa-2021-1144). Only SA139 (type 223M) is the Polish Link II
  [Forum, summary only](https://railgallery.ru/railcar/144201?lang=en).
- The Czech class 847 RegioFox is the newer two-car design from 2022, more than 100 ordered by ČD, MTU (Rolls-Royce)
  Stage V engines that can burn HVO, ETCS and GSM-R [Source](https://fox847.mozellosite.com/bas_info),
  [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847).

### 2.2 Body, size and weight

- **Link II**: 43.73 m over couplers, 2.88 m wide, 4.28 m high, floor 600 mm (760 mm option) [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632).
  Pesa: width 2,800 to 2,880 mm, height 4,280 mm [Source](https://pesa.pl/produkty/spalinowe-zespoly-trakcyjne/link/).
  Polish Wikipedia: width 2,900 mm, height 4,185 mm [Source](https://pl.wikipedia.org/wiki/PESA_Link). Our model:
  43.73 m, 2.88 m, 4.28 m [Ours]: matches.
- **Mass of a Link II**: 84.4 t (ČD 844), 84.5 t (Zachodniopomorskie SA139), 89 t (Koleje Wielkopolskie SA139)
  [Source](https://pl.wikipedia.org/wiki/PESA_Link). The table does not say whether this is empty or in service. A
  loaded RegioShark was described as "almost a hundred tonnes" after the Pernink crash [Press, summary only](https://cnn.iprima.cz/tragicka-srazka-osobnich-vlaku-na-karlovarsku-na-miste-jsou-mrtvi-lide).
- **847 (001's type)**: 44.465 m over couplers, 2.82 m wide, 4.28 m high, floor 600 mm; **81.4 t empty, 92.1 t in
  service, 100.76 t at most** [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847). The side of Ghana's 001
  is marked "44.20 m" [Seen, `ghana-001-rk-03.jpg`].
- **The middle is low, the ends are high**: a low floor between the bogies, the floor raised over the two driven
  bogies, reached by two or three steps [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632); [Seen,
  `ghana-001-rk-09.jpg`: grey steps with yellow nosings up to the high floor].
- **Crash structure**: a safety cage round the cab, energy absorbers with anti-climbers, an aluminium honeycomb block and
  an obstacle deflector rated 300 kN, to EN 15227 C-I [Source](https://en.wikipedia.org/wiki/%C4%8CD_Class_844).

### 2.3 Engines and transmission

- **Link II**: two **MTU 6H 1800 R85L** six-cylinder diesels of **390 kW** each, one under each car behind the outer
  bogie, as MTU "powerpacks" with **ZF EcoLife** gearboxes ("diesel-mechanical" in German use; Czech sources say
  hydromechanical) [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632),
  [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_844), [Source](https://www.loco-info.com/view.aspx?id=14691).
  The powerpacks meet Stage IIIb [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632).
- **Each engine drives both axles of its bogie**; the middle (Jacobs) bogie is not driven [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632).
- **The gearbox**: ZF EcoLife Rail is a powershift box with a torque converter for starting, **six mechanical gears**,
  and an **integrated retarder** "that reduces wear on the mechanical brakes", for engines up to 2,500 Nm
  [Source](https://www.zf.com/products/en/rail/products_64366.html). The ratios of ZF's related EcoWorld 2 box are
  3.36, 2.04, 1.47, 1.00, 0.67, 0.56 [Source, summary only](https://www.zf.com/products/en/rail/products_64369.html);
  I did not find the EcoLife's own.
- **Engine torque**: the sibling 6H 1800 R84 gives 390 kW at 1,800 rpm and 2,150 Nm peak at 1,300 rpm, 990 kg dry
  [Source, summary only](https://www.scribd.com/document/581555193/mtu-6h1800-r84). I take the R85L as the same [Mine].
- **847**: two **MTU 6H1800R86** (Rolls-Royce), **750 kW** together, **250 kN** maximum tractive effort,
  hydromechanical [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847). The 250 kN looks high next to the
  Link's 0.74 m/s² start (a 92 t train at 0.74 m/s² needs about 75 kN) [Mine]: treat it as a theoretical peak.
- **Fuel**: 2 x 780 litres (Koleje Wielkopolskie's units) [Source](https://pl.wikipedia.org/wiki/PESA_Link).

### 2.4 Speed and acceleration

- **Top speed**: Link 120 km/h in its basic form, 140 or 160 as options; DB's 632 runs at 140 [Source](https://pl.wikipedia.org/wiki/PESA_Link).
  847: 140 km/h design, 120 km/h allowed [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847). **Ghana's
  001: 120 km/h** [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-dla-ghany-z-serii-regiofox-wnetrza-117338.html),
  [Press](https://railwaygazette.com/traction-and-rolling-stock/first-tema-mpakadan-dmu-arrives/66353.article).
- **Acceleration**: **0.74 m/s² from 0 to 30 km/h** [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632).
- **The line**: designed for 120 km/h passenger, 80 km/h freight [Source, summary only, doubtful](https://railwaynews.net/tema-mpakadan-railway-project-ghana-tema-mpakadan.html)
  (the same page gives a cost no other source gives).
- **Curves**: 150 m smallest in service, 100 m in a depot [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632);
  001 is marked "R100m" [Seen].

### 2.5 Brakes

- **DB's Link**: "KB C-pn-R-A-H-Mg (D) NBÜ-DB ep" [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632).
- **Ghana's 001**, on its side: **"KE-R-A-Mg-H"**, a disc symbol "D", two parking-brake symbols and a hand brake box
  reading **47 kN** [Seen, `ghana-001-rk-03.jpg`, enlarged].
- **What the letters mean** [Mine, from the usual UIC and German brake marking]: KE and KB are Knorr-Bremse air brakes;
  R is the brake position for fast passenger trains; A means the brake force follows the load (the air springs weigh
  the car); **Mg is a magnetic track brake**; **H is the hydrodynamic brake** (the retarder in the ZF gearbox); (D) is
  disc brakes; NBÜ is the emergency brake override used in Germany; ep is electro-pneumatic control. The Czech units
  have Knorr-Bremse brakes [Source](https://pl.wikipedia.org/wiki/PESA_Link),
  [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847).
- **Seen on the bogies** [Seen, `link-632-bogie-19.jpg`]: brake discs on the wheels of the driven bogie, a long track
  brake shoe hanging just above the rail between the wheels, coil springs on the axle boxes, a big air spring above,
  dampers, and "2.10 m" painted on the frame (the axle spacing).
- **Braking rates**: not found for any Link (section 9). Section 7 gives assumed values, marked as mine.

### 2.6 Wheels, bogies, couplers

- **Bogies**: Pesa 32MNb driven bogies and 42ANb Jacobs trailing bogie; coil springs with hydraulic dampers below,
  air springs above [Source](https://pl.wikipedia.org/wiki/PESA_Link). Axle spacing in the bogie 2.10 m
  [Source](https://de.wikipedia.org/wiki/DB-Baureihe_632) [Seen]. On the 847: 2.40 m in the driven bogies, **2.90 m in
  the Jacobs bogie**, 17.04 m between bogie centres, wheels **780 mm** new
  [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847); "2.90 m" is painted on the 847's Jacobs bogie [Seen,
  `regiofox-847-jacobs-bogie.jpg`]. Our model: end bogie 16.82 m from the joint [Ours].
- **The joint between the cars** [Seen, `ghana-001-rk-04.jpg`]: one wide dark grey gangway bellows, two long
  horizontal dampers from each car end down to the Jacobs bogie, short car ends with a vertical gap of about 15 cm.
- **Couplers**: automatic Scharfenberg couplers at both ends [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_844);
  Ghana's 001 and 002 show it bare in the nose, with its air and electric heads [Seen]. Up to three units can run
  together [Source](https://pl.wikipedia.org/wiki/PESA_Link).

---

## 3. The cab

No picture of Ghana's own desk was found. One photo of 001's saloon shows its desk dimly through the glass at the
end of first class, with screens lit [Seen, `ghana-001-rk-07.jpg`]. What follows is the Link's desk from the German
class 632 and the Polish SA139, which I looked at in four photos. The functions in brackets are my reading of where
things sit, not labels I could read.

### 3.1 The desk, control by control [Seen, `link-632-cab-14.jpg`, `-15.jpg`, `link-sa139-002-cab.jpg`]

- **Shape**: one central driver's desk, dark anthracite plastic, a wide U wrapped round the seat, a raised hood over
  the screens. The floor of the footwell is chequered aluminium plate.
- **Screens**: three or four colour screens with soft keys round their edges, in a row under the hood. On the Polish
  SA139 the middle one shows a **round speed dial**; the right one, the largest, shows tables and diagrams (diagnostics
  and the train's state, [Mine]). The left one has a keypad (the train radio, [Mine]). A radio set with a handset sits
  on top of the left wing on the German unit.
- **Two round gauges** on the right wing, analogue, with white faces: the upper one larger [Mine: brake pipe and main
  reservoir on one dual-needle gauge, brake cylinder pressure on the other].
- **Levers**: a **T-handled lever** in a slotted gate left of centre [Mine: the combined power and brake controller,
  pushed forward for power and pulled back for brake]; a **taller lever with a round knob** right of the middle screen
  [Mine: the automatic air brake valve]; a **small joystick** on the right wing [Mine: the direction switch or the
  direct brake].
- **Buttons**: a field of a dozen lit push-buttons in red, yellow, white, green, blue and orange on the right wing, and
  rows of small round buttons along the desk front [Mine: doors released left and right, closing, lights, sand, wipers,
  horn]. Rotary switches with pointer knobs. **Red mushroom buttons** at both wings [Mine: emergency brake].
- **Microphone** on a gooseneck in the middle of the desk top (for announcements, [Mine]).
- **Door camera screen**: a separate monitor on a bracket at the top right of the Polish cab, showing a camera view
  along the train [Seen, `link-sa139-002-cab.jpg`].
- **Loudspeaker grilles** in the side panels by the knees.
- **The seat**: a high-backed driver's seat in dark fabric with armrests, on a column.
- **The windscreen**: one large curved pane, wiped by one long pantograph wiper; a side window to the right that slides
  (on the German unit a cab door is behind it, [Seen, `link-632-cab-20.jpg`]).

### 3.2 The vigilance device

- Which one Ghana's units have: not found. German units have the "Sifa": the driver holds a pedal or button and must
  release it briefly every 30 seconds; if not, a lamp, then a buzzer after 2.5 s, then an emergency brake after another
  2.5 s [Source, summary only](https://en.wikipedia.org/wiki/Sifa),
  [Source, summary only](https://patents.google.com/patent/DE1763748A1/de). Polish units have the "SHP/CA": a buzzer
  2.5 s after a missed acknowledgement and an emergency brake 2 s later [Source, summary only](https://zpe.gov.pl/a/DSnPsCjRx).
  **For the game** [Mine]: a button on the controller, a lamp every 30 to 60 s, a buzzer, then the emergency brake,
  as Train Sim World does it.

### 3.3 Horn, lights, doors and the rest

- **Horn**: European trains of this kind must have a two-tone horn, the tones about **370 Hz (± 20) and 660 Hz
  (± 30)**, roughly 101 to 109 dB(C) at 25 m [Source, summary only](https://railway-news.com/wp-content/uploads/2022/07/Zollner-Makrofon-Signal-Horn.pdf),
  [Source, summary only](https://standards.iteh.ai/catalog/standards/sist/5330f994-f221-46f5-87fe-59a103449404/sist-en-15153-2-2014).
  Ghana's drivers use it: before the Nov 2025 accident near Afienya "the train operator repeatedly sounded the horn"
  [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-moving-train-crushes-man-to-death.html).
- **A forward camera**: Ghana's DMU 2 records the line ahead; its footage was used after that accident
  [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-moving-train-crushes-man-to-death.html).
- **Train radio**: GSM-R on the Czech 847 [Source](https://fox847.mozellosite.com/bas_info). Ghana's: not found.
- **Signalling in the cab**: ETCS on the Czech 847, PZB/LZB-type equipment on the German units. Ghana's: not found.

---

## 4. The saloon

### 4.1 Ghana's 001 [Seen, `ghana-001-rk-04.jpg` to `-09.jpg`, `ghana-launch-2024-11-mrd7.jpg`]

- **Seats**: 2+2, in bays of four facing each other round a table and in rows facing one way. Seats with a dark grey
  leatherette headrest and side wings on top, the cushion and back in a **charcoal moquette with long thin strokes in
  light grey, white and orange** (like grass), grey plastic back shells with a grab handle at the aisle corner, slim
  dark armrests. Rynek Kolejowy: "dark floors and upholstery with orange accents", where the Czech units are blue
  [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-dla-ghany-z-serii-regiofox-wnetrza-117338.html).
- **Tables**: small fold-down tables under the window with a wood-grain top edge, a dark grey net or bin below, brushed
  metal hinges. Two sockets (a mains socket and USB, [Mine]) in a dark panel on the seat base.
- **First class**: **six seats**, wider, behind a glass screen marked "1", next to the cab
  [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-dla-ghany-z-serii-regiofox-wnetrza-117338.html); at the
  opening, high-backed dark leather seats facing a long wood-topped table [Seen, `ghana-launch-2024-11-mrd7.jpg`].
- **Multipurpose area**: tip-up seats in pairs against the wall, a large clear floor with a grey bicycle and pram drawn
  on it, a wheelchair space [Seen]; "a large space for wheelchairs and bicycles" [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-dla-ghany-z-serii-regiofox-wnetrza-117338.html).
- **Floor**: grey vinyl with fine light and dark flecks; a black anti-slip strip at the door; a rectangular plate in
  the vestibule outlined in white (the wheelchair lift or ramp, [Mine]).
- **Walls**: light warm grey panels; a continuous grey heater grille along the foot of the wall under the windows;
  red emergency hammers between windows; green exit and wheelchair signs.
- **Ceiling**: light grey, a perforated air-conditioning duct panel down the middle, and **two continuous LED light
  lines** along the sides, warm white; small loudspeakers and smoke detectors.
- **Poles and screens**: brushed steel vertical poles at the vestibules and by the first-class screen; tall glass
  wind screens between the vestibules and the seats [Seen]; "glass is used in the vestibules and in the doors to first
  class" [Press](https://www.rynek-kolejowy.pl/wiadomosci/pesa-dla-ghany-z-serii-regiofox-wnetrza-117338.html).
- **Doors**: double-leaf sliding plug doors. Outside green, inside the leaves are **orange-red**, each with a tall
  round-cornered window, and the open and request buttons in the middle where the leaves meet. Grey grab rails curve
  round the door posts [Seen, `ghana-001-rk-09.jpg`]. A Link's doors give a 1,300 mm wide entrance
  [Source](https://en.wikipedia.org/wiki/%C4%8CD_Class_844); "the gates are automated, opening at the touch of a
  sensor" [Press](https://yen.com.gh/people/271797-interior-images-newly-commissioned-trains-tema-mpakadan-railway-line-drop/).
- **Passenger screens**: flat screens over the vestibule doors with a blue background. In Poland in Feb 2024 one read
  "TEMA HARBOUR — ADOME" with a list of stops [Seen, `ghana-001-rk-07.jpg`]; at the opening "ADOME — TEMA HARBOUR",
  "arrival 2:30 pm ADOME", then Kpong, Doryum/Kodiabe, Shaihill (Afienya), Afienya, Tema Roundabout at half-hour steps
  [Seen, `ghana-launch-2024-11-mrd7.jpg`] (the times look like placeholders, [Mine]). A destination also shows on a
  display inside a side window: "1 ADOME" [Seen, `ghana-001-rk-03.jpg`].
- **Air conditioning, sockets**: yes [Press](https://yen.com.gh/people/271797-interior-images-newly-commissioned-trains-tema-mpakadan-railway-line-drop/);
  "fully air-conditioned", "first class and economy class", **capacity 255** a train [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-rail-line-commissioned-2-new-trains-start-operations.html).
- **Toilet**: the Link and 847 have an accessible toilet in the low-floor part, closed-circuit on the Czech units
  [Source](https://en.wikipedia.org/wiki/%C4%8CD_Class_844). Ghana's: not seen.
- **The Czech 847's numbers**: 115 seats (9 first class, 9 tip-up), 96 standing, 8 bicycles, 3 prams, 2 wheelchairs
  [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_847).

### 4.2 Ghana's 002 and the Link's saloon in general

- No picture of 002's inside was found. The German class 632 vestibule [Seen, `link-632-cab-17.jpg`]: light grey
  ceiling with light strips, dark grey wall panels, white double doors with tall windows, blue tip-up seats, an orange
  LED text display under the ceiling. The Polish SA139 [Seen, `link-sa139-002-saloon.jpg`]: 2+2 high-backed seats in
  blue with wooden armrests, a grey speckled floor, luggage racks above the windows, a red LED text display and a flat
  screen at the end.
- A Link II seats 100 to 150 and carries about 250 in all [Source](https://pl.wikipedia.org/wiki/PESA_Link); the ČD 844:
  120 seats (9 first, 15 tip-up), 120 standing [Source](https://cs.wikipedia.org/wiki/Motorová_jednotka_844).

---

## 5. Lights and sounds

- **Head and tail lamps**: on 001, one round headlamp high in the middle above the destination display and a black
  cluster at each lower corner with a white headlamp and a red tail lamp [Seen, `ghana-001-rk-02.jpg`]; on 002, a
  cluster at each lower corner with three round lamps [Seen, `ghana-002-link-bydgoszcz-2024-09.jpg`]. European
  practice is two lower headlamps, one upper headlamp, white marker lamps and red tail lamps [Mine]. Whether they are
  LED: not found (the lenses look like LED projectors, [Mine]).
- **At night**: the saloon's two warm-white light lines, the lit blue passenger screens and the white destination
  display at the front [Seen, by day]. No night photo was found.
- **The horn**: two tones near 370 and 660 Hz (section 3.3).
- **The engine**: two MTU 6H 1800 powerpacks under the floor, one per car, behind the outer bogies. The same MTU 6H 1800
  R85L drives CAF's large order of 140 diesel units [Source, summary only](https://www.rolls-royce.com/~/media/Files/R/Rolls-Royce/documents/customers/power-system/Karte_England_MTU-Bahnprojekte_EN_2018_lay2.pdf);
  those are Britain's CAF Civity classes 195 and 196 [Mine], whose recordings are easier to find than the Link's. Not
  downloaded.
- **Recordings found**: Freesound has nothing for "Pesa" except a Pesa electric unit (27WE "Elf") recorded by
  alexdarek [Source](https://freesound.org/search/?q=pesa); it has a Siemens Desiro interior recording by toam (an
  older MTU engine) [Source, summary only](https://freesound.org/people/toam/sounds/198596). Nothing of door chimes,
  brake squeal or the horn of these trains.
- **Door chimes, announcements**: not found.

---

## 6. Ghana: how the trains are used

- **The line**: 97.7 km, standard gauge, Tema to Mpakadan, with stations at Tema Port (Tema Harbour), Tema Industrial
  Area, Ashaiman, Afienya, Shai Hills, Doryumu-Jokpanya-Kodiabe, Kpone (Kpong) and Adome, and railheads at Tema
  Harbour and Mpakadan [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-rail-line-commissioned-2-new-trains-start-operations.html).
  It crosses the Volta on a 300 m five-span viaduct [Press](https://railwaygazette.com/traction-and-rolling-stock/first-tema-mpakadan-dmu-arrives/66353.article).
  Our route has Community 1, Ashaiman and Afienya [Ours]: Tema Industrial Area is missing, and Community 1 is the
  old line's station.
- **Operator**: the Ghana Railway Development Authority (GRDA) runs the new line; the Ghana Railway Company (GRCL) runs
  the old Accra to Tema shuttle [Press](https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html),
  [Press](https://www.myjoyonline.com/accra-tema-shuttle-suspended-for-repairs-to-reopen-on-18-august/).
- **The first commercial run, 1 Oct 2025**: left Tema Harbour at 9:00, Tema Industrial Area about 6 minutes later,
  Ashaiman 6 minutes after that, **Afienya at 9:39** [Press](https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html).
  Our route measures Tema Harbour to Afienya at 20.19 km [Ours], so about **31 km/h on average**, stops included
  [Mine]. Starr FM: "a 30-minute service from Afienya to Tema Harbour" and a separate one on to Adome
  [Press](https://starrfm.com.gh/afienya-tema-afienya-adome-train-services-oct-1-grda/).
- **Fares**: Tema to Afienya GH¢15, Afienya to Adome GH¢25, Tema to Adome GH¢40; free rides for the first days
  [Press](https://www.graphic.com.gh/news/general-news/grda-activates-tema-mpakadan-rail-services.html).
- **The planned timetable in 2024**: six return trips a day, three in the morning, one in the afternoon, two in the
  evening [Press](https://railwaygazette.com/traction-and-rolling-stock/first-tema-mpakadan-dmu-arrives/66353.article).
  The timetable actually run in 2026: not found.
- **How full**: 184 passengers on a trip on 20 Oct 2025 [Press](https://www.graphic.com.gh/news/general-news/saboteurs-offer-ghc20-inducement-to-derail-and-destroy-new-tema-afienya-train.html);
  about 150 on 31 July 2026 [Press](https://www.myjoyonline.com/dmu-002-train-repaired-after-colliding-with-goat-near-ashaiman/);
  capacity 255 [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-rail-line-commissioned-2-new-trains-start-operations.html).
  So the trains run more than half full, seats taken and some standing [Mine].
- **Hazards on the line**: a parked vehicle on the track (April 2024); a boy threw a stone that broke the windscreen and
  someone put a stone on the rails (Oct 2025) [Press](https://www.graphic.com.gh/news/general-news/saboteurs-offer-ghc20-inducement-to-derail-and-destroy-new-tema-afienya-train.html);
  a man walking on the track was killed near Afienya (Nov 2025)
  [Press](https://www.graphic.com.gh/news/general-news/tema-mpakadan-moving-train-crushes-man-to-death.html); DMU 002
  hit goats after Ashaiman and damaged its "lower front section" (July 2026)
  [Press](https://www.myjoyonline.com/dmu-002-train-repaired-after-colliding-with-goat-near-ashaiman/). On the old line
  cows derail trains (May 2026, section 1.3).
- **The old line's state**: wooden sleepers "deteriorated" at Avenor; squatters on the line at Odawna, Avenor, Abofu,
  Alajo, Tesano, Achimota and Dome [Press](https://graphic.com.gh/news/general-news/accra-train-shuttle-fails-to-bounce-back-7-months-after-rehabilitation-completed.html).
  The 2019 timetable: one train each way a day, Community 1 06:00 to Accra Central 07:30 (stops Tema, Asoprochona,
  Batchona, Achimota, Odaw), back 17:40 to 19:22, GH¢5 [Press](https://www.myjoyonline.com/see-the-schedule-for-the-new-accra-tema-train-service/).

---

## 7. Numbers for the physics model

From the sources unless marked [Mine]. Where two values exist, both are given.

| Quantity | Link II (002) | 847 RegioFox (001) | Unit | Source |
|---|---|---|---|---|
| Length over couplers | 43.73 | 44.465 (44.20 marked on 001) | m | de-wiki, cs-wiki, [Seen] |
| Width | 2.88 (2.90 in pl-wiki) | 2.82 | m | de-wiki, cs-wiki |
| Height over rail | 4.28 (4.185 in pl-wiki) | 4.28 | m | Pesa, cs-wiki |
| Floor over rail (low part) | 0.600 | 0.600 | m | de-wiki, cs-wiki |
| Axle arrangement | B'2'B' | B'(2)B' | | de-wiki, cs-wiki |
| Axle spacing, driven bogie | 2.10 | 2.40 | m | de-wiki, cs-wiki, [Seen] |
| Axle spacing, Jacobs bogie | not found | 2.90 | m | cs-wiki, [Seen] |
| Bogie centre to bogie centre | 16.82 [Ours] | 17.04 | m | cs-wiki |
| Wheel diameter, new | not found (use 0.78 [Mine]) | 0.780 | m | cs-wiki |
| Mass empty | about 84.4 to 89 (state not given) | 81.4 | t | pl-wiki, cs-wiki |
| Mass in service | not found | 92.1 | t | cs-wiki |
| Mass, most allowed | not found | 100.76 | t | cs-wiki |
| Passengers | 255 a train (Ghana) | 115 seated + 96 standing (Czech) | people | Graphic, cs-wiki |
| Engines | 2 x MTU 6H 1800 R85L | 2 x MTU 6H1800R86 | | de-wiki, cs-wiki |
| Engine power | 2 x 390 = 780 | 750 continuous, both | kW | de-wiki, cs-wiki |
| Engine speed at rated power | 1,800 | | rpm | MTU (R84, summary only) |
| Engine peak torque | 2,150 at 1,300 rpm (R84 taken as same) | | Nm | MTU (summary only) |
| Gearbox | ZF EcoLife: torque converter + 6 gears + retarder | hydromechanical | | ZF, cs-wiki |
| Driven axles | 4 of 6 | 4 of 6 | | de-wiki |
| Tractive effort, most | not found | 250 (doubtful, see 2.3) | kN | cs-wiki |
| Starting acceleration | 0.74 (0 to 30 km/h) | not found | m/s² | de-wiki |
| Top speed | 120 (Ghana, Poland, ČD); 140 (DB) | 120 allowed, 140 design | km/h | RK, pl-wiki, cs-wiki |
| Brakes | air discs, load-weighing, magnetic track brake, retarder, ep | KE-R-A-Mg-H, discs | | de-wiki, [Seen] |
| Hand (parking) brake | | 47 | kN | [Seen] |
| Smallest curve | 150 in service, 100 depot | 100 | m | de-wiki, [Seen] |
| Fuel | 2 x 780 | not found | l | pl-wiki |
| Units coupled together | up to 3 | | | pl-wiki |

**Assumed for the model where nothing was found** [Mine, typical of European diesel units of this size, to be tuned]:

| Quantity | Value | Unit |
|---|---|---|
| Power at the wheel | about 0.85 x 780 = 660 | kW |
| Starting force (gives 0.74 m/s² at 92 t with 8 % for turning parts) | about 75 | kN |
| Running resistance R = A + Bv + Cv² (v in m/s) | A 1.5 kN, B 0.04 kN per m/s, C 0.006 kN per (m/s)² | |
| Adhesion, dry rail / wet rail | 0.30 / 0.15 | |
| Service brake, full | 0.9 to 1.0 | m/s² |
| Emergency brake with the track brake | 1.2 to 1.4 | m/s² |
| Air brake build-up time / release time | 2 to 4 / 5 to 10 | s |
| Retarder share of service braking above 30 km/h | most of it, fading out below 20 km/h | |

With these numbers a loaded 100 t train reaches 30 km/h in about 12 s (50 m), 60 km/h in 30 s, 80 km/h in 51 s and
100 km/h in about 80 s (1.4 km) [Mine, a simple simulation]. From 100 km/h it stops in about 440 m on a full service
brake and about 340 m on the emergency brake, build-up included [Mine].

---

## 8. What it means for building the train

1. **Two bodies on one layout.** Build 002 (Link) to AAA first, as part 7 says; then 001 as a second nose, cab
   and livery on the same cars, bogies and physics. Kobina decides whether both run (part 11).
2. **The old line needs its own train**: a GT18LC-2 style locomotive in blue and yellow and four blue coaches, or the
   Tangshan unit in flag bands. Neither is in the game. Part 11 question 1 should be put to Kobina as "the old line's
   real train (locomotive and coaches) or keep a Pesa there", not "Regio160 or Pesa".
3. **The physics** (part 8.2): the section 7 table. The retarder is the everyday brake; the track brake is the
   emergency's; the gearbox has six gears and a torque converter, so the pull rises smoothly and the engine note steps
   up and down through the gears.
4. **The cab** (part 7.4): build the Link desk from section 3.1. Kobina's photos of 002 might include its cab; none were
   found online.
5. **The saloon** (part 7.3): 001 can be built from section 4.1; the moquette (charcoal with grey, white and orange
   strokes) wants a texture of its own through the anti-tiling sampler (the CLAUDE.md rule).
6. **Timetable realism**: the new line's trains average about 31 km/h from Tema to Afienya today; 100 km/h in
   `src/rail/trains.ts` [Ours] is the line's design, not what runs.
7. **Life round the line** (part 8.6): goats, cows, people walking on the track, stones; the horn used often.

---

## 9. Not found

- **Ghana's own cab desk**: no photo or video description of the desk in 001 or 002. The cab section is built from
  the German and Polish Links.
- **Ghana's 002 inside**: no photo of its saloon, seats or colours.
- **The function of each cab control**: no manual or labelled photo of a Link desk. The functions in section 3.1 are my
  reading. Nor how many notches the power controller has, or the positions of the brake handle (release, running,
  lap, service steps, full service, emergency, as on most European brake valves, is my assumption).
- **The sander, the wipers' and lights' switches, the door controls and the radio** as named controls: only seen as
  unlabelled buttons.
- **Braking rates**: no deceleration, brake percentage or stopping distance for any Link or 847. Two Czech accident
  reports that might hold them were found but are PDFs I could not read with the tools here.
- **Link mass empty, in service and loaded** stated as such; its tractive effort; its wheel diameter; the EcoLife
  gearbox's own ratios; the retarder's power.
- **Ghana's vigilance device, train radio and cab signalling**: not found.
- **Lights**: whether LED, and any night photo of either unit.
- **Sounds**: no recording of a Pesa Link or 847 horn, engine, doors or brakes on Freesound; no YouTube cab ride of a
  Link or of Ghana's trains found by title.
- **Door chimes and announcements** in Ghana's trains.
- **The 2026 timetable** of the Tema to Afienya and Adome trains; whether 001 and 002 both run now.
- **Whether any train runs on the Accra to Nsawam line in December 2026**, and which stock the Accra to Tema shuttle
  uses this month (the May 2026 report says four coaches).
- **The Pesa catalogue PDF** (`spalinowy_PL.pdf`) could not be read here.
- **Seen but not readable**: a box of figures on 001's side next to the brake marking (it may give the brake weights).
