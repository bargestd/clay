# Light that comes back off the walls (27 Dec 2026)

Kobina: "take all six recommendations and start building the test room". Research and decisions: `docs/research/room-light/`. In the lights playground only: the game and the editors do not make any of it (`LocalLights.install(..., rooms)` is asked for by the playground's test room alone).

Page: `playground/lights.html?set=room` (:5411), Scene tab, "Bounced light".

## What there is
- `wasm/accra-bounce`: the tracer (each lamp apart, one lumen of white, ten bounces, 1,024 paths a point), kept at points as a mean and a lean, with how much sky is seen; the doors open and shut traced apart and blended; the room found from a point inside it; the Mixer that sums the lamps as they are now. 9 tests.
- `src/workers/bounce.worker.ts`: runs it, some paths at a time; a lamp moved meanwhile stops the trace it made useless.
- `src/render/lights/bounce.ts`: rooms, the 3D texture, the few rooms nearest the eye written in the lights' own block. `glsl.ts` `LL_ROOM_GLSL`, `LL_ROOM_LIGHT`.
- A light's own `bounce` (0 to 3, 1 as in life). `Quality.bounce`, `bounceSpacing`: Low 0; Medium 1 (one colour a room); High 2 at 0.6 m; Ultra 2 at 0.45 m.
- `src/playground/lightsRoom.ts`: two rooms, a door, a louvred window with a board, furniture, paints, five lamps. Kept in the browser. An agent's calls: `rooms`, `findRoom`, `setRoom`.

## Does it say the right thing
Lux on the surfaces as drawn (High), bounced light alone, against 60,000 paths traced at the same spot:

| | Drawn High | Drawn Ultra | Drawn Medium | Traced |
|---|---|---|---|---|
| Ceiling, 0.8 m from the lamp | 15.5 | 15.5 | 13.5 | 16.5 |
| Floor | 13.3 | 12.9 | 13.9 | 13.8 |
| Left wall | 13.8 | 13.0 | 13.6 | 14.7 |
| Small room's end wall, through the door | 2.1 | 2.0 | 1.4 | 2.2 |

High is 4 to 6% under, Ultra 6 to 12% (more points are nearer the walls and see less of the room each way). The ceiling had nothing before.

## Perf: bounced light
Scales with: pixels inside a room (four reads of a 3D texture each; Medium none). At most eight rooms. Tracing: worker only.
Uncapped interval, on and off in turns, median of 20 pairs of 24 frames, M3 Pro, 1600x900, load about 2:

| Preset | In the room, off | on | Outside it, off | on |
|---|---|---|---|---|
| Low | not made | | | |
| Medium | 3.11 | 3.43 (+0.32) | 1.17 | 1.25 (+0.08) |
| High | 5.04 | 5.56 (+0.52) | 2.81 | 2.91 (+0.10) |
| Ultra | 7.66 | 8.18 (+0.52) | 3.82 | 3.92 (+0.10) |

Main thread: 0.05 ms, only in a frame where a lamp changed. Texture: 20 KB High, 48 KB Ultra. Trace, both rooms: 2.4 s High, 5.5 s Ultra, the first rough light at once. Module 67 KB.
Not measured: the game, the bench flight, any other machine, more than two rooms.

## Found by looking, and mended
- A new wall colour left the old bounced colour: a trace under way was taken for the new one.
- The door shut still let the lamp's light through: the lamps' kept shadows were not told that it moved.
- A dark room lit only through its door came out blotched at 256 paths: 1,024.
- Light through a gap by the door's hinge: the test room's own frame.

## Still wrong or not there
- Daylight does not bounce: with the window open by day the room is no brighter for it. The second round.
- A half-open door is a blend of open and shut, not a trace of its own.
- Corners and the backs of furniture come out a little too even: points 0.6 m apart cannot hold small shade.
- Medium's one colour lights the space under the table as much as the wall.
- Not asked for in the game's own save (`world.json`), the world editor or the model editor yet.

TypeScript left: gathering the meshes (three.js objects), the texture and the block (WebGL), the panel.
