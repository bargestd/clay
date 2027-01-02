# Clouds through a door: the first system that can be swapped

2 January 2027. Step 1 of the order in [ENGINE-GAPS](../../ENGINE-GAPS.md). How it is used: `public/clay/scripts.md`, "Clouds of your own".

## What a door is (`src/systems/door.ts`)

One list of systems of a kind. Ours and "none" are added to it as anybody's are; a project's own are the exports of its scripts that say what they are
(`export const puffs = clouds({...})`), so they have the script editor, changes seen as they are saved, permissions, working together and the export with no more work.
The world keeps which is picked and what is set for each. The one in use goes on until the next is ready, and stays when the next is wrong; what is wrong is said with its
file and line. A new kind of system needs a `Door`, a line in `SYSTEMS` (`src/script/files.ts`), and its own contract.

## The contract for clouds (`src/systems/clouds`)

| Told | Gives back | Clay does |
|---|---|---|
| sun, sky light, wind, time, night, cover, what is set, the preset's numbers | a shader (`vec4 clouds(from, way)`), or `start({gl})` that draws by hand | size for each preset, only the rows with sky in them, resting while nothing changes, laying over the sky, mirrors, shade on the ground |

## What it costs

Empty project, 1341 x 964, M3 Pro, the graphics card waited for in every frame (so these are longer than a frame in play; the differences are what counts).
Middle of six turns of 60 frames, ms, while the camera turns (standing still in brackets):

| | None | Clay's | The starter's "Puffs" |
|---|---|---|---|
| Low | 2.24 (1.67) | 2.13 (1.70) | 2.84 (1.97) |
| Medium | 2.17 (1.69) | 2.13 (1.68) | 3.41 (2.17) |
| High | 3.84 (3.28) | 4.64 (4.22) | 5.33 (3.91) |
| Ultra | 4.36 (4.24) | 5.66 (5.18) | 8.32 (5.63) |

Taken before the four readings that gather the grain went in. In the city nothing of it runs (`High`, a street, old code against new: 13.53 and 13.41 ms).

## What is not there

- The city has no Clouds menu yet: its sky is not put together by the pack a project's is.
- Clouds are behind everything. From above they do not cover the ground, and nothing flies into one.
- Clay's own clouds lay no shade on the ground, and Low and Medium have none of ours.
- Materials with a shader wholly of their own (grass) take no shade from them.
- A plugin cannot bring clouds yet, only a project's scripts.
