# Sky and weather through the door

2 January 2027. Step 1 of the order in [ENGINE-GAPS](../../ENGINE-GAPS.md), after the [clouds](clouds.md). How they are used: `public/clay/scripts.md`, "A sky of your own" and "A weather of your own".

## The contracts

| | Told | Gives back | Clay does |
|---|---|---|---|
| Sky (`src/systems/sky`) | sun, night, cover, wind, time, what is set, the preset's numbers | `vec3 sky(from, way)`, or `start({gl})` for the six sides of a box; if it likes, `light()` | draws it behind everything, lights the world by it (its light and haze are read off it after a change, a small picture that is not waited for), mirrors, haze under the horizon |
| Weather (`src/systems/weather`) | time, hour, night, where whoever looks is, what is set | what the air is like: rain, wet, cover, haze, wind, lightning, what lies on the ground; and `falls`, things that come down or rise | makes the rain, the wet, the haze and the wind; draws what falls; lays snow or ash on what faces up |

Ours are in the same lists: Clay's sky and "Two colours", Clay's weather. The starters are a painted evening and snow. What all developers' shaders share is in `src/systems/shader.ts`, `air.ts` and `hand.ts`.
Water and the beds under it say so (`CLAY_WATER` in a material's defines), and nothing lies on them.

## What it costs

An exported game with five things in it, 1600 x 900, M3 Pro, the card waited for in every frame (longer than a frame in play; the differences count). Middle of three turns of 160 frames, ms:

| | Clay's sky and clouds | Clay's, no clouds | Two colours | Painted | Painted, and snow |
|---|---|---|---|---|---|
| Low | 1.7 | 1.7 | 1.7 | 1.7 | 1.7 |
| Medium | 1.8 | 1.8 | 1.9 | 1.7 | 2.0 |
| High | 3.9 | 3.2 | 3.2 | 3.2 | 3.3 |
| Ultra | 5.2 | 4.3 | 4.3 | 4.3 | 5.2 |

Snow: 6,000, 12,000, 22,000 and 36,000 flakes at the most. (The table was taken with these.) In the city, a street, old code against new: High 10.92 and 10.87 ms, Low 2.89 and 2.90; its
pictures differ no more than the old code's do from themselves.

## What is not there

- The city has no such menus: its sky and weather are not put together by the pack a project's are.
- What falls and what lies goes under a roof too: nothing knows yet what is covered.
- Clay's clouds are part of Clay's sky: with another sky, clouds of one's own or none.
- What lies has no thickness, and on a thing that moves its patches slide over it. Materials with a shader wholly of their own (grass) take none.
- A plugin cannot bring either yet, only a project's scripts.
