# The real flight deck, and ours

Seen by eye in two photographs on Wikimedia Commons (both CC BY-SA 2.0; looked at, not copied into the game or the repo):
- **A**: [CRJ-705, every lamp lit by the test switch](https://commons.wikimedia.org/wiki/File:CRJ-705_panel_all_lit_up_(3010347823).jpg), by Shawn from Airdrie, Canada. The best one. The CRJ705 is
  [a variant of the CRJ900](https://en.wikipedia.org/wiki/Bombardier_CRJ700_series) (s), so it is our aircraft.
- **B**: [CRJ-700 through the open door](https://commons.wikimedia.org/wiki/File:CRJ-700_Flight_Deck_(23406398973).jpg), by Tony Webster. Dark; agrees with A on the middle.

## What is where

| Place | What is there | From |
|---|---|---|
| Board, left to right | captain's PFD; captain's map (MFD); engines (EICAS 1); small standby horizon, higher and in the middle; systems (EICAS 2); first officer's map; first officer's PFD | A |
| PFD | speed tape left, horizon, height tape right; below it a compass arc and a round climb gauge | A |
| Map | text lines above, compass arc, the route in magenta, terrain or weather behind | A |
| EICAS 1 | four rows of paired round gauges, green; fuel and temperatures as figures; messages right | A, B |
| EICAS 2 | trim and rudder pictures, cabin and other systems' figures | A |
| Glareshield, middle | the flight control panel: about a dozen knobs and keys in two rows (course, heading, speed, height), a pitch wheel marked DOWN and UP | A |
| Glareshield, each side | a row of square warning and master keys before each pilot | A |
| Under the middle screens | gear lever (LDG GEAR, UP and DN), horn key | A |
| Pedestal, top | two FMS units with screen and keys, left and right | A, B |
| Pedestal, middle | two thrust levers; spoiler lever and thrust-reverser switches to the left; flap lever to the right, its gate marked 30 and 45 | A |
| Pedestal, lower | two radio units with screens, the flight deck door's switch between them | A, B |
| Overhead, front edge | landing lights (left, nose, right), recognition and taxi lights; seat belt and no smoking signs; emergency lights | A |
| Post between the front panes | standby compass | A |
| Captain's side | nosewheel steering switch and lighting knobs; [the steering tiller](https://www.flyradius.com/bombardier-crj900/cockpit-flight-deck) | A, link |

Also: [Collins Pro Line 4, six displays, FMS-4200](https://www.flyradius.com/bombardier-crj900/cockpit-flight-deck);
[overhead carries lights, APU and others](https://www.flyradius.com/bombardier-crj900/cockpit-flight-deck). Levers' stops: [shut off, idle, climb, TOGA, max power](https://www.brainscape.com/flashcards/flight-controls-2652797/packs/4564604)
(a student's cards, not the maker's). [No autothrottle](https://flyawaysimulation.com/ask/answers/fly-aerosoft-crj-msfs/) (said of a simulator's copy): the player's own hand on the thrust is right for this type.
Which display is the PFD on the outer side is read from A; the Flyradius page counts "4 primary and 2 multifunction", which does not fit A. A is followed.

## Ours today (`wasm/accra-airport/src/plane/deck.rs`, looked at 1 Jan from between the seats)

Right: six screens and a standby in the middle, two yokes, FMS screens at the pedestal's top, a panel on the glareshield and overhead, compass on the post. Wrong:
- every screen is a painted picture; PFDs have no compass; EICAS 1 and 2 are the same picture;
- **four levers of one kind** in a row on the FMS keys, one red. Real: two thrust levers in the middle, spoilers left, flaps right, each another shape;
- no gear lever, no warning keys before the pilots, no tiller, no radio units, no switch for reverse;
- standby horizon level with the screens; real: higher;
- overhead panel is blank with eight sticks; the flight control panel has nine plain knobs and no wheel;
- labels are few; nothing moves, nothing can be clicked.

Not found: switch-by-switch overhead, sizes in mm, a daylight photograph of the whole deck. More photographs are looked for before the overhead is modelled.
