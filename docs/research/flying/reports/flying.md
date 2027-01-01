# The physics, take-off, landing and the runway

## The aeroplane

| | Value | From |
|---|---|---|
| Wing area, span | 71.1 m2; 24.9 m | [Airlines-Inform](https://www.airlines-inform.com/commercial-aircraft/bombardier-crj-900.html), [Flyradius](https://flyradius.com/bombardier-crj900/specifications) (760 sq ft there, 765 elsewhere) |
| Empty, full | about 21.4 t; 36.5 t (38.3 t for the LR) | [Airlines-Inform](https://www.airlines-inform.com/commercial-aircraft/bombardier-crj-900.html), [Flightglobal](https://www.flightglobal.com/ops-safety/2006/03/the-crj-900/). Wikipedia's 31.8 t for empty (s) contradicts its own table and is not used |
| Thrust | 2 x 58.4 kN; 64.5 with the reserve | [Skybrary](https://skybrary.aero/aircraft/crj9), [Flyradius](https://flyradius.com/bombardier-crj900/specifications) |
| Take-off, landing field | 1,778 m; 1,596 to 1,630 m | [Flyradius](https://flyradius.com/bombardier-crj900/specifications), Airlines-Inform |
| Cruise | Mach 0.78, 447 kt | [Flyradius](https://flyradius.com/bombardier-crj900/specifications) |
| Speeds, CRJ-700 | V1 120-145, VR 125-150, V2 130-155, Vref 125-140 kt | [Fly Away Simulation](https://flyawaysimulation.com/ask/answers/crj-700-takeoff-landing-v-speeds/); the 900's own: not found |
| Landing flaps | 45; 20 with one engine | [PPRuNe thread](https://www.pprune.org/tech-log/432039-crj7-9-flap-positions-uses.html) (search extract only; the page refused) |
| Flap speed | 230 kt at 8 degrees | [Flyradius](https://flyradius.com/bombardier-crj900/specifications) |
| Gear speed | 200 kt to move, 220 down | flashcards found by search; unverified |

## How it is worked out

- **Surfaces.** [MSFS](https://docs.flightsimulator.com/html/Samples_And_Tutorials/Primers/Flight_Model_Physics.htm) splits the whole aircraft into surfaces, stalls each by itself, and after the stall treats it as a
  falling plate (s). [Aircraft-Physics](https://github.com/gasgiant/Aircraft-Physics) (Unity, MIT by its sidebar; after Khan and Nahon, ICUAS 2015, [doi](https://doi.org/10.1109/ICUAS.2015.7152411)) does it with a
  handful, each with lift slope, skin friction, zero-lift angle, stall angles, chord, span, flap share. Its author says drag comes out about 1.5 times too high and thrust was raised to hide it. We set drag
  from the aircraft's own figures. No code is taken: the method is rewritten in Rust.
- **Lift against angle.** A table, as [MSFS's `lift_coef_aoa_table`](https://docs.flightsimulator.com/html/Content_Configuration/SimObjects/Aircraft_SimO/flight_model/aerodynamics.htm), flaps added on top. Starting values, from
  [Embry-Riddle](https://eaglepubs.erau.edu/introductiontoaerospaceflightvehicles/chapter/maximum-lift-stalling-spinning/) (s): most lift 1.4 to 1.6 clean at 12 to 16 degrees, near 3.0 with everything out. Ours: 1.5 clean, 1.65 at
  take-off flaps (gives a VR inside the CRJ-700's range), 2.3 at 45 (chosen, unverified).
- **Near the ground** the wing's own drag falls [from about half a span up](https://en.wikipedia.org/wiki/Ground_effect_(aerodynamics)), here 12 m, more the lower it is, and it stalls 2 to 4 degrees sooner. This is the float before touchdown.
- **Engines** follow the lever late. Real lag: not found; typical values are several seconds from idle. Ours 1.5 s, for play.
- **Wheels** as the cars' in `accra-phys`: springs, brakes, side grip, nosewheel steering.
- **Air**: a little turbulence over the town's heat, off near the ground with help on.

## The help

[ArduPilot's FBWA](https://ardupilot.org/plane/docs/fbwa-mode.html): the stick sets bank and pitch, both with limits; the throttle stays the pilot's; holding pitch does not hold height. Ours adds what a beginner misses:
- stick let go: wings level, height held; the rudder keeps the turn clean by itself;
- bank to 45 degrees, nose from -15 to +20; the nose is lowered before a stall, and thrust added;
- over the runway the nose comes up at VR: [the same page's family](https://ardupilot.org/plane/docs/automatic-takeoff.html) gives 10 to 15 degrees for the climb, wings held level at first;
- **the flare** starts at [a height or a number of seconds from the ground](https://ardupilot.org/plane/docs/automatic-landing.html), whichever comes first, and eases the sink to a small figure. Ours: 3 s, about 10 m; 0.5 to 1 m/s at touch;
- controllers must be cleared when switched off and limited when the surface is at its stop: [wind-up is the known fault](https://forums.flightsimulator.com/t/pid-control-in-autopilot-for-msfs-looking-for-2nd-opinion/517031).

## Turning, over this city (our sums)

| Speed | Kilometres a minute | Turn radius, 30 degrees | 45 degrees |
|---|---|---|---|
| 160 kt (82 m/s) | 4.9 | 1.2 km | 0.7 km |
| 250 kt (129 m/s) | 7.7 | 2.9 km | 1.7 km |

At 250 kt Accra's core is crossed in under two minutes and a turn takes in half of it: another reason to hold the speed down low over the town.

## The runway

- 03/21, [3,403 m, asphalt](https://en.wikipedia.org/wiki/RAF_Accra); width 61 m and elevation 205 ft in [one list](https://airport-data.com/world-airports/DGAA-ACC/) and others found by search. One document says 2,999 x 60 m; not followed.
- **PAPI at Kotoka: unverified.** A relighting with the overlay is reported [due by July 2027](https://www.ghanaweb.com/GhanaHomePage/business/KIA-runway-expansion-underway-after-30-years-GACL-2022074). An ILS on 21 is listed by some and denied by others.
- PAPI by the book: [four lamps, usually left, about 300 m past the threshold, 15 m from the edge, 9 m apart; red below, white above 2.5, 2.83, 3.17 and 3.5 degrees](https://en.wikipedia.org/wiki/Precision_approach_path_indicator). Two white and two red is right.
- [Lights](https://en.wikipedia.org/wiki/Runway) (s): edges white, amber at the far end; threshold green; end red; taxiways blue; centre line every 15 m, white, then red and white over the last 900 m, red over the last 300 m.
- A landing at 130 kt with brakes of 3.5 m/s2: about 640 m and 19 s (our sum).
