# What we have, and the city's limits

| Have | Where | Use |
|---|---|---|
| The jet, three levels, its doors, cabin, seats, flight deck, fans that turn | `src/airport/plane.ts`, `wasm/accra-airport/src/plane/` | the aircraft. **Its flaps, ailerons, elevator, rudder, spoilers and gear do not move**: they are in one shell and must be cut from it by marked triangles (`feedback-panels-by-triangles`) |
| Rigid bodies, wheels, damage, fire, people thrown about | `wasm/accra-phys` (`vehicle.rs`, `boat.rs`, `damage.rs`, `ride.rs`) | the aeroplane is a craft like the boats: forces on strips, one body |
| Driving helps, live desk, state texture, screens in Rust, mouse on every control | `wasm/accra-train` (`drive.rs`, `desk.rs`, `screen.rs`), `src/rail/cab.ts`, `pesaDesk.ts` | the pattern for the flight deck; what both need is lifted out to be shared, not copied |
| Engine sounds | `wasm/accra-audio` | recorded there, no jet among them: a Freesound search, files named to Kobina before any download |
| Runway on the ground, flattened, heading 202 from its north end | `pipeline/accra_pipeline` (osm, terrain, pack), bookmark `kotoka-runway` | take-off and landing; edge lights are painted into the night ground (`src/gen/nightPainter.ts:147`); **no threshold, end or PAPI lamps, and no lamp that stands, were found** |
| Apron masts, placeable lights | `busway.rs` MASTS, `src/render/lights` | lights near the camera |
| Camera under the world's roofs, near plane by height | `src/main.ts` `topNear` | low flight |
| His drive | `airplane_jet_lowpoly.glb`, `Airplane CRJ-900 Cityjet.zip` (ours already) | seen by name only; no cockpit among them |

## The city at speed

- Streaming is designed for [100 m/s with 8 s of look-ahead](../../../ARCHITECTURE.md) (about line 280); the bench flies at 70 m/s, 150 m up.
- Buildings are drawn to 3.2 km on Low, 4.5 Medium, 6 High, 8 Ultra (`maxLoadRadius`). At 100 m/s Low's edge is 32 s away: enough, if loading keeps up. The ground goes to 40 km.
- So: 100 m/s under 300 m, 129 m/s above, where only far forms are needed. To be measured, not assumed.
- Another aircraft in the sky is a copy on a path, not a physics body.
