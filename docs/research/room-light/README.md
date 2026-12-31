# Room light: bounced light indoors

Research, 27 Dec 2026, on Kobina's question: can path tracing make a ceiling light reach the whole room, the ceiling above it too, and can it be limited to scenes or to light sources? The page to look at and answer is `page/index.html`; every claim's link is in `reports/` (`papers.md`, `aaa-games.md`, `engines.md`, `real-rooms.md`). Built in the lights playground on 27 Dec 2026 (`playground/lights.html?set=room`, `docs/worklog/room-light-session.md`); nothing is in the game yet.

**Answer:** yes to both, traced once and saved, not traced for every picture.

## What there is today

- No bounce at all: lamps light what they shine on, and the rest is one even sky light. Shot at Labadi's long bar by night: bare bulbs light the roof directly and look right; the same lamps made to shine only down leave it black (`page/img`; lamps changed in the test page only).
- three.js r186 has `LightProbeGridWebGL`, but it picks one grid for a whole object by its centre, uses 32-bit float textures and bakes on the main thread.

## Decided (his to change; a change is dated here)

| # | Decision | Why | Turned down |
|---|---|---|---|
| 1 | Trace the bounce once, save it at points; direct light stays live | Assassin's Creed Shadows' live bounce took 7.1 ms on PS5 with ray hardware, which browsers do not give | Path tracing every picture; screen-space bounce (the lit floor is off screen when looking up) |
| 2 | One Rust tracer: the pipeline for rooms that never change, a worker for an edited room | Small download, no wait | Tracing every room on every player's machine |
| 3 | Points per room, 0.5 to 1 m apart, cut to its shape, none inside furniture | Leaks are the fault every studio reports | One grid over several rooms |
| 4 | Saved per lamp group (one a switch) in white, scaled by brightness and colour, added into one live grid only when a lamp changes | As Call of Duty's UberBake does with its light sets | One result for all lamps |
| 5 | Four numbers a colour (L1) with Hazel's formula on High; nine (L2) on Ultra if it earns its cost | Smaller; the test room will compare them | Ambient cube, octahedral maps |
| 6 | Eight bounces | One gives about half the ceiling's light, two about two thirds | One or two |
| 7 | "Bounces" and a strength on each light, both editors and agents | As Unity, Unreal and Godot have | A light type of its own |

## Measured in the page's room (`page/demo.js`, M3 Pro; checks light, not frame cost)

Recessed 1,200 lm lamp, pale walls, eight bounces, 0.5 m. Lux:

| | Ceiling, 80 cm off | Under the table | Dark room, back of the wall |
|---|---|---|---|
| Path traced | 25.1 | 12.8 | 1.3 |
| Saved, L1 | 23.6 | 14.4 | 1.4 |
| Saved, L2 | 26.4 | 11.2 | 1.3 |
| Saved, one grid through the wall | 23.6 | 14.3 | 5.6 |
| One-line estimate, lumens x r / ((1 - r) x area) | 29.3 | 29.3 | 0 |
| Today | 0.2 | 0.5 | 0.3 |

At 1 m (90 points, not 720) L1 gave 24.9, 12.1 and 1.4. The demo uses plain L1, not Hazel's formula, and simple boxes: a furnished room will be harder.

Checked with `check.mjs`: CIE 171 case 5.8 at reflectance 0.5 and 0.8 gives 104.1 and 416.7 lux traced, 104.7 and 418.1 saved (reference 104 and 417). The worked 4 x 5 x 2.8 m room with a hung 800 lm bulb gives floor 17.1, ceiling 24.0, walls 15.3 (a separate radiosity solve: 17, 23, 15).

## Finishes to use

`reports/real-rooms.md` section 8 has reflectances for paint, render, ply, sheet and earth, and the ceiling to floor ratios to test against. Thatch, rusty sheet and PVC are unverified.

## His calls (27 Dec 2026: every recommendation taken)

1. **Where first**: a closed test room in the lights playground, then the Labadi and Laboma bars.
2. **Strength**: as in life, with a strength slider on each light.
3. **Low and Medium**: Medium one colour a room, averaged from the trace; Low nothing.
4. **Who says where a room is**: the editor proposes a box, he or an agent adjusts it.
5. **Daylight**: lamps first, daylight as a second round.
6. **Doors**: two traces, open and shut, and a blend between.

Added the same day: the inside of Accra Mall is to be built (docs/research/accra-mall), which will be this system's first big place.

## Risks

- The terrain's shader has no texture slot left: bare earth floors need another way in.
- Open-sided bars and markets are not boxes: the light has to fade out at the edge.
- People and moved furniture do not change the bounce; a moved lamp needs a new trace.
- Wasm ray speed is not known: the reports' estimates run from under a second to about five seconds a lamp for a room.
