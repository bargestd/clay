# How it is done elsewhere

31 Dec 2026. Rooms and openings, shop levels, baked light, crowds, sound and parody names were researched for the mall four days ago and are not repeated: `../../accra-mall/reports/games-and-papers.md`. This is what an airport adds. **ours**: a judgement, not a source's. **unverified**: seen only in a search result.

## Airports in games
- **Max Payne 3** (Rockstar) ends in an airport terminal; players remember [riding the luggage belts and fights among suitcases](https://www.thegamer.com/max-payne-3-airport-level/) (**unverified**). Ours: the belts have to really move, and move the player.
- **Airport CEO**: its players reported the frame rate falling to 4 when [the queue of route requests grew to every passenger and worker at once](https://forum.apoglabs.com/t/airport-ceo-extreme-lag-fps-drops-solved/14579?page=2) (**unverified**, a forum). Ours: nobody searches for a route. The journey is a fixed chain of rooms, so one direction field per destination is made once and shared.
- No studio account of how a large airport was built was found, for any game.
- **Hitman** is still the best model for the people: over 1,000 cheap, about 300 full (mall report, section 5).

## Sizes, from the planners
[ACRP Report 25, volume 2](https://www.fd.cvut.cz/projects/k621x1ml/dokumenty/Airport-Passenger-Terminal-Planning-and-Design-vol-2.pdf) (American; feet turned into metres here):

| Part | Size |
|---|---|
| Check-in desk with its own belt | 1.8 to 2.1 m wide each, 3.7 to 4.6 m deep with the belt behind |
| Space at the desk, then queue | 3 m, then 6 to 7.5 m |
| Queue lane between ropes | 1.4 to 1.5 m; 1.8 m with trolleys |
| Two security lanes sharing one metal detector | 7.6 m wide, 18 m long recommended, 12 m the least |
| Gate lounge | 7.5 m deep at least, 9 m better; 1.5 m between facing seats |
| Gate desk for two | 2.4 to 3 m wide, 2.4 m to the back wall |
| Between two belts with trolleys | 10.7 to 12.2 m |
| Corridor with gates on one side | 6 m |

**Checked against the plan** (sum): 8 lanes in four pairs need 30 m; the traced screening room is 69 m wide at its widest and 24 m deep, so they fit. The pier's gate lounges are 9.6 to 17 m deep.

## Belts and escalators
- Rapier, the physics engine we have, lets a contact carry a surface speed, and [names conveyor belts as the use](https://docs.rs/crate/rapier3d/0.7.2/source/src/pipeline/physics_hooks.rs) (**unverified**, an older version). We already use that same hook in `wasm/accra-phys/src/matter/mod.rs`.
- Escalators are commonly sold at [30 degrees and 0.5 m/s](https://www.kone.co.uk/Images/Escalator%20planning%20guide%20GBIR_tcm45-86614.pdf) (**unverified**).
- Ours: steps and belt slats are one instanced shape each, moved along their track in the vertex shader from the clock. Nothing is sent each frame.
