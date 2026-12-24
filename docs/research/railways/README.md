# Railways, stations and a train the player can drive: what Accra has, how games do it, and what we will build

Kobina, 10 Dec 2026: "our railways tracks and sleepers look basic and the ballast look darker than it should. where it
meets's roads or other things, the infrastructure there (concrete ramp for cars, traffic signals etc) isn't built. no
train stations ... the current one is great for mid maybe. but not high and ultra. AAA is the goal. our train is also
good for a start but too basic. wee need it upgraded and fitted with interior and dashboard, and all the materials to
being it up to speed with reality. we need a way for the player to drive it and so we need to add physics and all the
bells and whistles necessary to enable this. list everything that will be needed out and let's kill it when the
machine is free"

This file is the summary and the decisions. The list of the work is `00-what-is-needed.md`; the research, with every
source, is in five files:

| File | What it holds |
|---|---|
| [00-what-is-needed.md](00-what-is-needed.md) | What the game has today, read from the code; every piece of work, in order |
| [01-track.md](01-track.md) | The rail, joints, sleepers, clips, ballast, formation, signals and points of both kinds of line, from the railway company's own tables (a 2013 Master Plan annex) and 21 photos; colours read off them; 14 Street View spots to check |
| [02-level-crossings.md](02-level-crossings.md) | Every kind of crossing Accra and Tema have, what each looks like, how people behave at them, the law; every crossing in our map (74 road crossings at 68 sites, 6 foot crossings) with a Street View link each |
| [03-stations.md](03-stations.md) | Every station and halt in the game's area (12, and a 13th on the timetable), what each looks like and its state, Accra Central's building in detail, the new line's station design, what our map and routes get wrong |
| [04-the-train.md](04-the-train.md) | Which trains really run (both new ones are on the new line; the old line runs a locomotive and coaches), the Pesa Link and RegioFox in numbers, the cab control by control, the saloon, lights, sounds, how Ghana uses them |
| [05-driving-and-rendering.md](05-driving-and-rendering.md) | How train games model and control a train, and what this game should build; how games draw track near and far, and what this game should draw on each preset |

The marks, as in the other research: **[Source]** a document, an agency or a maker; **[Press]** a journalist;
**[Forum]** an enthusiast or a player; **[Seen]** a picture we looked at; **[Ours]** our own code or data; **[Mine]**
a judgement or an estimate, not yet measured. The reference pictures (115 of them) are in `docs/screens/rail/refs/`
(git-ignored; each folder's `sources.md` gives the page and the licence). None of them goes into the game.

**What the research could not do**: look at Google Street View (the researchers were kept off the browser while other
sessions measured frame times). Every place that needs a look has its Street View link in the files; the 22 Oct rule
(Street View before building a site) still applies to each.

## 1. The short answer

1. **Accra has two railways, and they look nothing alike.** The old Cape-gauge lines (1,067 mm; Accra Central to
   Nsawam, and the Tema branch) are light rail bolted in short lengths on steel or hardwood sleepers 1.98 m long, and
   in town they are buried in red earth to the rail foot with litter between the rails and stalls a metre or two away
   **[Source, Seen]**. The new standard-gauge line (1,435 mm; Tema to Mpakadan, in the game as far as Afienya) is heavy
   welded rail on grey concrete sleepers 2.6 m long with spring clips, on its own banks, with 33 road bridges over or
   under it **[Source, Seen]**. The game draws one track for both, at the wrong gauge on the new line and with
   sleepers half a metre too long on the old.
2. **The ballast is mid grey.** Fresh ballast in daylight photos averages sRGB 121 to 160 a channel, a neutral to warm
   grey; the game's scan averages 79 and was drawn without the lift the other scans get **[Seen, Ours]**. Kobina's
   eye was right.
3. **Most of Accra's crossings are open, worked by a man with a red flag.** Barriers are rare and nobody says they
   still work; no working crossing light or sign shows in any photo found. In town the road runs flat over the rails,
   with concrete pavers and a check rail, timber boards, or broken tar between them **[Press, Seen]**. No concrete ramp
   was found in the photos: this needs Street View and Kobina's word (section 3).
4. **There are 12 stations and halts in the game's area.** Accra Central (1910) is the one real landmark; the new line's
   stations share one modern design; the old line's halts share another. Our map extract is a fortnight too old for
   the new line's stations, and the game's routes stop at a station that no longer exists and skip Achimota
   **[Ours, live OSM]**.
5. **Both of Ghana's new trains run on the new line.** Unit 002 is a Pesa Link (our model); unit 001 is a Pesa
   Regio160 (the Czech "RegioFox"), a second body on the same layout. The old line runs a General Motors diesel with
   four blue coaches, or a Chinese diesel unit of 2009 in the flag's colours **[Source, Press, Seen]**. The game puts a
   Pesa on the old line.
6. **A driven train is one equation and about forty numbers.** Pull minus brakes minus resistance and grade, over a
   mass of about 100 t, stepped at 120 Hz in Rust in the game worker; Rapier only holds each car as a kinematic body
   moved to its pose, as the street's cars are **[Source, Mine]**. From 100 km/h it needs about 370 m to stop: it
   cannot stop for a car on the line, and neither can the real one.
7. **Track at AAA is geometry near and maths far.** Rails with a real section and instanced sleepers within tens of
   metres; past about 30 to 45 m from a driver's eye the sleepers are under two pixels apart and real geometry can
   only shimmer, so beyond that the shader paints them, filtered, on the ballast. That also costs no triangles and
   repeats nothing **[Source, Mine]**.

## 2. The decisions

Each in the form of the Adam and stone decisions: what was known, what we do, why, and what was turned down.

### D1. The data: fix what is wrong in the pipeline, by hand where the map is stale

- **Context.** The new line was drawn at 1,067 mm (the gauge was read as a length and refused); the map extract
  (6 Oct 2026) predates the 19 Oct edit that put Ashaiman and Afienya stations where they are and deleted Tema Fishing
  Harbour; the routes skip Achimota and stop at Fishing Harbour (03, 1.1 and 1.2).
- **Decision.**
  - The gauge is read as millimetres (done in code, 10 Dec: `roads.py` `gauge_m`; it takes effect when the roads stage
    is next run, then `rail_routes`).
  - The stations go into a table of their own, from live OSM and Street View, read by the routes and the station
    builder; the routes are fixed against it (Achimota stopped at and turned at; Fishing Harbour gone; the new line's
    stops at the real Ashaiman and Afienya).
  - The rail graph (lines joined, points and diamonds found from the map's topology) is built once in the pipeline:
    the points to draw, the train to drive, the signals to place all need it.
- **Rejected.** Re-cutting the whole map extract now: it changes every road and building in the city under other
  sessions' work. Listed for Kobina (section 3).

### D2. The ballast colour, on every preset

- **Decision.** The ballast scan (`gravel_stones`, his pick) is kept and lifted: gain 2.5 and a slight warm tint, so
  its average is about sRGB 122, 119, 114 (done in code, 10 Dec: `roadMaterial.ts`). A colour, so it costs nothing.
  The look check in the game, against the photos `n01`, `n08` and `c03`, decides the final value.

### D3. Two kinds of track, three looks

- **Decision.**
  - *New*: 60E1 rail, welded; 2.6 m concrete sleepers 0.6 m apart with e-clips; clean grey ballast to the sleeper
    tops; a strong polished band on the rail head.
  - *Old, open*: 80 lb (BS 80A) rail, 4-bolt fishplates every 18.3 m; steel and hardwood sleepers 1.98 m, 0.714 m
    apart, mixed and some missing on the Nsawam line; keys and spikes, no base plates; a weak band on the Tema branch,
    almost none on the Nsawam line.
  - *Old, buried* (built-up Accra): the same track under red earth to the sleeper tops, a few stones showing, litter
    between the rails; no ballast bank.
  - Which stretch is which is decided once in the pipeline (gauge; buildings close by; Street View for the edges) and
    editable later.
- **Why.** It is what the photos show; it is what makes the old line read as Accra.

### D4. The track on each preset: geometry near, the shader far

- **Decision** (05, 4.2; every row a `Quality` field, every value measured before it is set):

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Ballast colour, gauge | fixed | fixed | fixed | fixed |
| Today's merged sleepers and box rails | kept | kept | replaced | replaced |
| Rails with head, web and foot | none | none | to 250 m | to 400 m |
| Detailed sleepers with clips (instanced) | none | none | to 40 m | to 60 m |
| Simple sleepers (instanced) | none | none | to 150 m | to 250 m |
| Rails and sleepers painted in the ballast, filtered | to be measured | to be measured | beyond the models | beyond the models |
| Polished band on the head | flat | flat | yes | yes, at the gauge corner on curves |
| Fishplates (old line), points | in the merged mesh | in the merged mesh | to 60 m, prefabs to 250 m | to 100 m, prefabs to 400 m |

- **How.** Rails swept along the line per chunk in the street worker (Rust); one sleeper model per kind and level,
  placements a few bytes; the switch from modelled to painted sleepers by their spacing on screen (the shader's
  derivatives), through the one fade (`fade.ts`); the rust and gravel through the anti-tiling sampler.
- **High has no headroom** (budgets.md): High's rows are measured first; if they do not fit, their ranges shrink, and
  Kobina is told the numbers.

### D5. Crossings: four kinds, set per site

- **Decision.**
  - *Open with a flagman*: the default on the old lines' tar roads. One person in a reflective vest with a red flag,
    stepping into the road 45 to 60 s before a train. The person is an Adam person (the single-source rule); the
    flag is a prop.
  - *Barrier*: only where Street View shows a boom; the four Tema port crossings first.
  - *Open, informal*: small residential, service and earth roads, and the new line's northern crossings.
  - *Bridge*: no crossing (part of the rail bridge work).
  - Between the rails, per site: pavers with check rails, timber boards, or tar (broken along the rails where it is).
  - The road stays flat and the track comes down to it in town; the road ramps up only where the track is on a bank.
    **Kobina named a concrete ramp for cars; the photos found show none.** Street View at the main crossings decides,
    and his word over the photos where they disagree (section 3).
  - The street's life: cars stop 5 to 15 m short (the law); some queue over the rails in a jam; some dash; motorbikes
    slip past the flag; people walk along the track; the train sounds its horn before every crossing. In the street
    simulation, from the trains' clock: the same on every preset.
  - A crossing is an entity of its own in the editor, its kind and finish in Properties.

### D6. Stations: two kits and two landmarks, one site at a time

- **Decision.** In this order (03, 5): Accra Central (the 1910 building as a landmark, its 180 m covered platform and
  the traders), Tema Harbour (both lines' hub), Afienya (makes the new-line kit: 250 m high platform, steel canopy with
  a maroon roof, herringbone pavers, the yellow band, cream building with a red band), Ashaiman (the kit again),
  Achimota (makes the old-halt kit: low paver platform, coping, name board on two posts, slim lamps, chain-link),
  then Odo, Baatsona, Asoprochona, Community 1, Addogonno and Dome. Each from its references, with the full look check.
  People waiting and boarding come from Adam, later.

### D7. The trains

- **Decision.**
  - Unit 002 (our Pesa Link) brought to AAA first on High and Ultra: real sliding plug doors, glazing with the saloon
    behind, bogies and underframe, lamps lit at night (emissive), its level ladder.
  - Its saloon and cab: the cab from the German and Polish Link photos (no photo of Ghana's own desk was found); the
    saloon from 001's photos (002's not found), the moquette through the anti-tiling sampler. Drawn only when the
    camera is inside or near a window.
  - Unit 001 (RegioFox) as a second body on the same cars, bogies and physics: its own nose, doors and livery.
  - The old line's own train, if Kobina wants it (section 3).
  - The timetable's trains at the speeds Ghana runs (Tema Harbour to Afienya in about 39 minutes, about 31 km/h on
    average) rather than the line's design speed, if Kobina agrees (section 3).
- **To check first.** One researcher thought our model's red then gold stripe is 001's livery and that 002 wears a
  green stripe; the model was built from Kobina's own photos of 002. His photos settle it.

### D8. Driving: one physics for everyone, a choice of who works the levers

- **Decision** (05, part 2).
  - The train is a one-dimensional model in Rust in the game worker at its fixed 120 Hz: its place on the rail graph
    (to the millimetre), speed, controller and brake positions, gear and engine speed, brake pressures, grip, and the
    next limit, signal and stop. The force: pull (75 to 90 kN at the start, 600 to 660 kW at the wheel, six gears with
    short dips) minus brakes (electro-pneumatic steps to about 1 m/s², the gearbox retarder above 30 km/h, the
    emergency with the track brake to 1.2 to 1.4 m/s², each taking a second or two to build) minus resistance
    (A + Bv + Cv²) minus grade and curves, over the mass with 8% for the turning parts. Numbers from 04, section 7,
    to be tuned.
  - Each car is a kinematic body in Rapier moved to its pose every step (as `traffic.rs` does for street cars); a car
    hit by the train is taken over as a full physics vehicle by the existing path; no derailing at first.
  - Three assist levels (Simulator, Standard, Assisted) that change who moves the levers (an automatic driver that
    keeps to the limits and stops at the marker), never how the train answers.
  - Getting in at the cab door (the cars' boarding pattern), a cab camera that looks round the desk, an outside
    chase camera for a 44 m train, the 3D instruments moving with the simulation, a small HUD (speed, limit, next
    signal, next station and its distance), keyboard and gamepad.
  - Physics and rules never depend on the preset; only the picture does.

### D9. Signals, points and the trackside

- **Decision.** The new line: colour-light signals and point motors, placed by rule (stations, points, crossings),
  since the map has none and the photos show none built. The old lines: no working signals; hand levers at points; a
  derelict semaphore where one is known (near Tema). Mileposts, cable troughs and the new line's side drains with
  the track work. Trees kept off the track (vegetation clears the rail corridor).

### D10. How it is measured and looked at

- Every part signs the perf-gate contract: a `Quality` field with four designed values, nothing when off, measured
  before and after at its worst pose (a long straight at the driver's eye; a junction with points; a station with a
  train in; a crossing with a queue; the cab at night; the aerial oblique from 150 m), interleaved, on a quiet machine.
- Every visible part gets the full look check in the game against its Street View and photo references, with the
  ballast and the painted far track also straight down from 25, 60 and 150 m and from a 30 m oblique (no repeat seen).

## 3. For Kobina to decide

1. **The old line's train.** The research changed this question: the old line really runs a GM diesel locomotive with
   four blue coaches (or a 2009 Chinese unit in the flag's colours), not a Pesa. Build the old line's real train, or
   keep a Pesa there? And should unit 001 (the RegioFox, which runs on the new line beside 002) be built as the second
   new-line train?
2. **The Nsawam line.** It has had no service since rails were stolen near Achimota in 2024. Leave it without a train
   (as it is), or run one? Show the missing rails?
3. **The crossings' ramps.** You named a concrete ramp for cars; the photos found show the road flat over the rails in
   town. Which crossings have one? Street View will be checked either way.
4. **Timetable speeds.** The real trains average about 31 km/h from Tema to Afienya; the game runs them at the line's
   100 km/h. Real speeds for the timetable's trains (the player can still drive to the limit)?
5. **How real the driving is**, and **where the player may drive** (any line from any station, or a run from one
   station to the next): the research supports one physics with assist levels (D8).
6. **The map extract.** A fresh extract would bring the 19 Oct station edits and everything else mapped since 6 Oct, for
   the whole city. Re-cut it (a city-wide rebuild, every session's data moves), or keep the stations by hand (D1)?
7. **Your photos of 002** (the livery stripe's colour, and its cab and saloon if you took any).

## 4. The order of the work

Each step is its own piece with its own measurement and look check; the GPU steps wait for a quiet machine.

1. **Data** (pipeline, CPU): the gauge fix through the roads stage and `rail_routes`; the stations table; the routes
   fixed; the rail graph with points; the track kinds per stretch; the crossings table with their kinds.
2. **The ballast colour** in the game, looked at against the photos.
3. **The track on High and Ultra** (D3, D4): rails, sleepers by kind, the painted far track, the band; measured.
4. **Crossings** (D5): the track through the road, the panels, the flagman and the barriers, the street's behaviour.
5. **Stations** (D6), one at a time.
6. **The train** (D7): 002's exterior, then its cab and saloon; lights; sounds; 001 and the old line's train if wanted.
7. **Driving** (D8): the physics in the game worker, boarding, cameras, the dashboard, the HUD, signals and limits.
8. **The editor**: a rail path kind and crossings, stations, signals and points as entities.

## 5. How it was found

10 Dec 2026, by five researchers working in parallel (one each for the track, crossings, stations, the train, and
driving and rendering), web only, kept off the browser and the GPU while other sessions measured. They downloaded 115
reference pictures for looking at only (Wikimedia Commons under free licences; news pictures without one, never to be
shown or shipped) and read the map extract on this machine. The best single source is the 2013 Ghana Railway Master
Plan's annex quoting the railway company's own track tables. Nothing was found on how GTA V, RDR2, SimRail or Train
Sim World draw their track, on the Pesa Link's real brake rates and controller notches, or on Ghana's own cab desks.
