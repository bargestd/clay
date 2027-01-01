# The cockpit and flying

Research, 1 Jan 2027. Kobina: "we'll have to cook the airplane cockpit and flying like we did for the train"; "do the research (interractive not needed, but be thorough) for
the cockpit and flying. also since it's a game we should[n't] take too long on tarmac to lift off." No interactive page, by his word. The aeroplane is the regional jet of the
airport (a CRJ-900 shell, `src/airport/plane.ts`), the one that can be boarded and has a flight deck.

Reports: `reports/cockpit.md` (the real flight deck, and what ours gets wrong), `reports/flying.md` (the physics, take-off worked out, landing, the runway), `reports/games.md`
(what other games do), `reports/ours.md` (what we have and reuse; the city's limits). `takeoff.py` is the sum behind the take-off table.

Marks: a link is where it was read. **(s)** = read in a machine summary of a long page, not in its own words. **Unverified** = no source found. "Ours" = our choice or our sum.

## Decided (his to change; a change is dated here)

| # | Decision | Why | Turned down |
|---|---|---|---|
| 1 | One physics in Rust, in the game's worker: a rigid body, with lift and drag on about ten surfaces (two halves a wing, flaps, tail, fin, body), 120 steps a second | wing drop, ground effect and a torn-off wing come out of it by themselves; MSFS and the Unity project after Khan and Nahon work this way | one lift number for the whole aircraft; MSFS's hundreds of surfaces (nobody would see it) |
| 2 | **Help is a layer over the same physics**: the stick asks for a bank and a climb, the computer moves the surfaces. Let go and it flies level. Off = the stick moves the surfaces | ArduPilot's FBWA does this on real aircraft; the train's helps work the same way | a separate easy aeroplane |
| 3 | **Take-off in about 12 s and 380 m**: the jet is light (24 t, real figures), engines answer in 1.5 s, thrust x1.3; built, it is 12.7 s and 405 m | see the table below | real full load: 32 s, 1.2 km; x1.5: 10 s but it jumps |
| 4 | **No long taxi**: sit down, and one key puts the jet at the runway's end, engines running; who wants to taxi can | his word: not long on the tarmac | starting always at the gate |
| 5 | The stick lifts the nose by itself at the right speed when help is on, and it cannot be scraped on its tail | rotation is where beginners go wrong | a take-off done for the player |
| 6 | Landing help: a path of lights (the real PAPI), the sink held near the ground, brakes, spoilers and reverse at touchdown | MSFS's landing path help; ArduPilot's flare | automatic landing as the only way (it is offered as a switch) |
| 7 | Flight deck modelled again from the photograph of a CRJ-705's: every screen live, every control that flies it works, the rest clicks | ours has the right shape but painted screens, and controls in wrong places | painting a better picture |
| 8 | Screens drawn as the train's are: listed in Rust, one picture, at most 12 times a second (the horizon is drawn by the shader, each frame) | exists, 2 to 3 us a frame | HTML or a canvas each |
| 9 | Speed held to about 250 kt (129 m/s), and 194 kt (100 m/s) below 300 m over the city | streaming is designed for 100 m/s | the real 470 kt: the city would not keep up |
| 10 | Cameras: seat, chase on a spring, wing window, fly-by, tower | brief, section 1 | |
| 11 | Hitting things: gear, wings, tail and engines break off at their own loads; then fire, wreck, respawn | `crash-fracture`, `vehicle-life` exist | a fade to black |
| 12 | Built in `playground/plane.html`: physics first, then the deck, then the runway, then the city | his rule | straight into the city |

### Take-off (our sum, `takeoff.py`; no wind, sea level, 30 C)

| | Leaves the ground at | Time | Run |
|---|---|---|---|
| Real, full (36.5 t) | 154 kt | 32 s | 1,250 m |
| Real, light (24 t) | 125 kt | 17 s | 510 m |
| Light, engines quick | 125 kt | 16 s | 500 m |
| **Light, quick, thrust x1.3** | 125 kt | **12 s** | **380 m** |
| Light, quick, thrust x1.5 | 125 kt | 10 s | 330 m |

The published field length, 1,778 m, includes a failed engine and a margin, so 1,250 m for the run alone is of the right order; the sum is not checked against a real run.
Kotoka's runway is 3,403 m: nine times what the chosen take-off needs.

## His calls (1 Jan 2027, "go": every recommendation taken)

1. **Lift-off**: 12 s (recommended), 8 s as in an arcade game, or the real 17 s?
2. **Where it starts**: at the runway's end by one key, taxi if you like (recommended), or always from the gate?
3. **Help at first**: on (recommended) or off?
4. **Buildings**: a jet that hits one is wrecked and the building only marked (recommended), or the building breaks too? Breaking them is a project of its own.
5. **Airline flying**: free flight first (recommended), or flights with passengers, a route and pay from the start?

## Limits set, not measured

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Physics (worker, one aeroplane) | 0.05 ms a step at most on all: the same physics on every preset | | | |
| Flight deck, triangles near | 12,000 | 25,000 | 40,000 | 40,000 |
| Screens, times a second | 6 | 10 | 12 | 12 |
| In the seat, cost of the deck | 0.3 ms | 0.5 ms | 0.7 ms | 0.7 ms |
| Runway lights | painted points | points | points, near ones real lights | as High |

The train's desk and cab measured +0.4 to +1.2 ms in the seat (52,000 triangles), so 0.7 is tight and the deck must be leaner than the train's. The larger risk is the **city from 300 m
at 100 m/s**: the bench flies at 70 m/s. It is measured before the jet is let into the city.

## Order to build

1. The physics and the help, with tests (take-off, stall, landing, trim, no wind-up), the jet on a runway in the playground. **Built 1 Jan 2027, waits for Kobina to fly it**: `playground/plane.html`, Enter. Measured there: lifts at 12.7 s after 405 m, touches
   at 1.3 to 1.4 m/s. The runway's lamps and the glide path's four came with it (part of 4).
2. The flight deck and its live screens. **Built 1 Jan 2027, waits for Kobina**: screens drawn by `wasm/accra-flight/src/screens.rs`, controls by `hands.rs`, both pages. They refresh 30 times a second on High and Ultra, 20 on Low and Medium (more than the limit set above).
   The landing, taxi and sign switches move and light nothing yet; part of the overhead panel and pedestal is dressing. Boarded and flown from the terminal too: `playground/airport.html`.
3. Moving flaps, spoilers, ailerons, elevator, rudder, gear, wheels; sounds.
4. The runway's lights and PAPI; landing help; damage.
5. He flies it. Then the city, the editor and the game: speed measured first.
