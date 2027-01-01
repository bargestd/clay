# Inside the airport, Terminal 3

Research, 31 Dec 2026. Kobina: "like we did for the accra mall and the trains station, let's build the Kotoka international airport interior. follow the rules. AAA not trash toish stuff." His answers: an interactive page; all four sources; all public areas of Terminal 3; the whole passenger journey, flying not included. He offers to supply models. The page: `page/index.html`, answered the same day. Being built in `playground/airport.html`.

## Found
- The operator published a coloured plan of both main floors, the counts and every tenant. Traced into the building we have, departures lands within a metre at the front; arrivals fits to about 2 m. `rooms.json`, `trace.py`, `reports/real-place.md`.
- Today there is nothing inside: a white box on bare earth behind black glass, and the arrivals level is brown dirt (`page/img/today-*.jpg`).
- Most of the machinery exists from the mall, the station and the core. `reports/games-and-papers.md` has what an airport adds.

## Decided (until he says otherwise)
| Decision | Why | Turned down |
|---|---|---|
| Rooms from the operator's plan, in Rust, from a table | the best evidence there is; editable | a modelled block |
| The mall's openings, baked light, glass, shop and lift code is moved to where both can use it | his rules: reuse, and build into the core | a copy for the airport |
| One timetable drives boards, staff, belts and gates; the crowd is calm at every hour (his call, 31 Dec) | he chose calm | a crowd that follows the flights |
| People follow a chain of rooms; one direction field per destination, in the worker | bounded cost | a route search each |
| Belts and escalators really carry people and bags | what players remember | a sliding texture |
| The outside glass becomes clear, with the apron beyond | the gates are about the view | black glass |
| Invented airlines, shops and airport name | as the mall | real brands |
| Playground first: `playground/airport.html` | his rule | the city |

## Reused
Mall: rooms and openings (`sight.rs`), panes, baked light, shine, shop fit-outs, food court, bank and cash machines, rope barrier, lift, sounds, doors. Station: ticket machine, gates, sliding doors, clerks, passengers' boarding, toilets, seats. City: Adam's people, signs in Rust, Eden plants, `accra-phys` belts hook.
**New, and why:** airliners, suitcases, trolleys, X-ray lanes, escalators, belts, booths. The repository (by file name and by text) and three folder levels of his drive (by file name) were searched for them: none found. Archives were not opened. **Changed 31 Dec 2026**: Kobina had put a baggage belt on his drive (Horrd's bend), and the belts are now made from it; the escalators stay ours, by his word ("you don't need to use the escalator model if you can fix yours").

**Not kept, 1 Jan 2027**: none of the mall's shop fit-outs, goods, food counters, bank, doors or lift was used; `things.rs` drew plain shelves and boxes of its own. Kobina saw it. They come out, and the mall's own (`wasm/accra-mall`, `src/mall/fitout.ts`) go in.

## Limits set, not measured
See the page. The gates are the project's own: 3.0, 6.5, 7.0, 14.0 ms. High already misses its gate in the city, and unlike the mall the pier looks out on the city: the main risk.

## His calls
Answered 31 Dec 2026, on the page:
- **Name**: Chale City International Airport.
- **Gates**: parked airliners first; landing and taking off is its own project later.
- **A weapon at security**: the alarm sounds, it may go in a tray and he walks on; run, and the police come.
- **Without a ticket**: yes, by staff doors and the belts, with police if he is seen.
- **How busy**: always calm (the page had recommended following the flights). The timetable still drives boards, belts and gates, but not the size of the crowd: queues stay short at every hour.
- **Wear**: used but cared for; scuffs, trolley marks, a few leaks on the ceiling.
- **Lounges**: open to anyone (recommended: business tickets or pay).

- **Security cameras that work** (added by him, 31 Dec 2026: "i wan't securit camrea that work as well"): their pictures show live on the screens of a security room one can walk into, and being in one's view is what "seen" means when slipping past; they can be dodged or broken. Drawn a few at a time, and only while a screen is in view.
- **The plane first** (31 Dec 2026): from the model he put on his drive, with an inside made here. In `playground/plane.html`; docs/worklog/airport-session.md.

## Not settled
**How the public gets from arrivals up to departures, and where the hall's lifts are**: not on the plans, not in the videos gone through. Ours to choose. The hall's two stairs, the gates' lift and escalator and the jet bridges ARE seen: `reports/real-place.md`, "Ways up and down" (1 Jan 2027).
Floor heights; levels 4 and 5; the order of shops; the insides of security and the lounges. Airline names are to be checked against real ones.

## Order to build
1. Shell: floors, trusses, ceilings, glass, stairs, lifts, escalators; walking through all of it.
2. Check-in hall complete, at final quality, timed on each preset. He sees it before the rest is made.
3. Passport control, security, the pier and gates; food court and lounges.
4. Arrivals: upper level, immigration, belts, customs, the kerb.
5. The timetable, people and the player's journey; sound.
6. Look check, cost on each preset, then the game and the editor.
