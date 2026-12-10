# Street life's ground under the road at Makola (9 Dec 2026, side session of street paths)

The street-paths session's look check found Makola's south arm (section e75986, near 1479.74, -7125.42) drawn with its
lanes and walking bands 7-9 cm under the road (worst -0.093 m), so only their faint copies showed. The heights come
from the simulation worker's ground, which the street's cars and walkers stand on too.

## The cause

Not the ground: the worker's own `drawn.at` (MeshGround over its RoadBed) gives the road exactly. With Makola's road
tile present every lane point the worker fills from it is the page's `drawnAt` to the micrometre (720 of 720 on a fresh
load). The low heights were the roads' **height profiles** (every 4 m along a road, wasm/accra-sim graph.rs `prof`),
made while Makola's road tile was not in the worker (the ground before it is laid flat under the roads, up to
FLAT_TOL = 10 cm off), and never made again when the tile came back:

- A road chunk's tile coming or going calls `Graph::refresh_box`, which put every road with a profile in the box on the
  `need` queue, and **stopped at 1,000**: the rest kept their old profile and nothing asked again (`want` only asks for
  roads with none).
- A camera jump sends a burst of tiles: every chunk of the place left goes (each pushing every road there that ever had
  a profile), every chunk of the new place comes. When the steps drain `need` slower than the tiles come (a hidden pane,
  a busy machine), the cap is reached before the new place's tiles and their refresh is dropped.

Reproduced deterministically in the game (docs/screens/look/groundcheck.js `burst`, git-ignored): Makola's tile taken
from the worker (its roads re-profiled without it), then the 162 "tile gone" messages of the chunks round Alajo and the
signal junction, then Makola's tile back. Old build: the refresh counter rose by exactly 1,000 and Makola stayed at
worst -0.093 m (the afternoon's number), 137 of 720 lane points over 3 cm under, cars there median -5.1 cm (20 of 27
over 3 cm under). Sending Makola's tile again by hand put them back on the road, which is how the cause was first seen.

The same profiles carry the cars and walkers (`z_at`), so they stood low by the same amount there.

## The fix (wasm/accra-sim graph.rs `refresh_box`, `profile_begin`; lib.rs `refresh_box`)

- A road in the box within `live` of the camera (the vehicles' and people's reach round it, `veh_radius` x 1.18 or
  `ped_radius` x 1.25, plus 1.5 s of the camera's run and 60 m) goes on a queue of its own, `renew`, once (a bit a
  section, `erenew`), with no cap, keeping its old profile until the new one is committed.
- A road further out gives its profile up (NONE): nothing is on it, and it asks again (from the ground as it then is)
  when next used. No work for the place left behind, and nothing stale left there.
- `profile_begin` takes the roads asked for in `need` first (they have no heights), then `renew`, still at most 4,000
  points a step.
- The worker's comment on `bedTile` says so (src/workers/sim.worker.ts); no change to the messages.

After, same test, same build otherwise: 111 roads asked again (Makola's in use), the rest given up; within 4 s the
lanes are back to worst -0.021 m (none over 3 cm under), the walking bands -0.012 m, the cars median 0.

## Look check

Before (old build, stale state) and after (new build, the same jump ring and burst), editor open, Debug ▸ Street paths:
lanes, walks, crossings, stop lines. docs/screens/look/ground_before, ground_after, ground_after_final (the final
bitset build); sheets ground_sheet_main.jpg (25 m down, 12 m over the south arm, driver's eye both ways on it, the ring's
drive-in and walker's views), ground_sheet_rest.jpg (60 m down, obliques from the south and west, drive-out) and
ground_sheet_final.jpg (before | final build: 25 m down, 12 m over the arm, close from the north, driver's eye in). All
git-ignored.

- Before: in every view the south arm's lanes and walking bands are missing (only faint copies, as thin grey lines at
  the driver's eye); the other arms' are there.
- After: the south arm's two lanes with their chevrons and both walking bands are solid on the road in every view,
  like the other arms.
- Not changed by this and seen in the shots: the south arm's west lane runs close to the kerb (the lane graph against
  the road mesh, street paths' open item); one parked car 50 m north-west of the junction (1448.4, -7090.4) sits
  5.2 cm under the drawn ground in every state, a fresh load included (a parking spot's height, not a profile; not
  followed).
- Left as it was: between the profile's stations (4 m) a lane is a straight line between heights on the ground, so
  over a crease of the ground it is up to 2.1 cm under (lanes) here. The editor lifts its lines 5 cm, so they show.

## Perf

```
Perf: street life's height profiles refreshed when a road tile comes or goes (bug fix, not a feature)
Scales with: per tile message, one pass over the city's sections (as before) plus a distance test; the work queued is
  the sections in the tile within the live radius of the camera (before: every section in the tile that ever had a
  profile, up to 1,000)
Frame: no change by construction (simulation worker only; no main-thread, GPU or message change); bench flight not run
Worker, per tile message (jump ring Makola -> Alajo -> signal junction -> Makola, 538 messages, run.html, High,
  M3 Pro, busy machine): before 0.68 ms, after 0.74 ms (one run each; within the machine's noise)
Worker, profile points made over that ring: before +442,000, after +345,000 (one run each; the traffic differs)
Profile work a step: at most 4,000 points (~1 ms), unchanged
Memory: one bit a section (erenew) and the renew queue, in the worker
wasm: accra_sim_bg.wasm 618,293 -> 619,313 bytes (+1,020)
Per preset: the same everywhere (gameplay)
Not measured: other machines; frame times (nothing on the frame changed)
```

## Files

wasm/accra-sim/src/graph.rs (fields `renew`, `erenew`; `refresh_box`, `renew_done`, `profile_begin`),
wasm/accra-sim/src/lib.rs (`refresh_box` passes the camera and the live reach), src/wasm/sim/* (rebuilt: these files
also carry the street-paths session's uncommitted Rust), src/workers/sim.worker.ts (the `bedTile` comment only).
Nothing committed.
