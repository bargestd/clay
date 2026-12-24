# The moves kit: crouching, old people, jumps, vaults, climbing (from free motion capture)

Kobina, 2 Dec 2026: "the motion anim/mo-cap range we have is good but we need to improve it even more. we need
crouching, squatting, the old man walking is funny (they usually just walk, ver slowly, use walking stick or a walking
aid ...) the jumping mocap/anim is also trash. it's a sideways, almost high jump ... we need a forward jump, and a
jumps+dives from higher ground. we need climbing obstacles+ladders+walls, /pakour mo cap as well ... I want use to also
look for other free ones ... let's test it in the playground. not" (the message ends there: read as "not in the game").

**Nothing of it is in the game.** The kit loads only where a page asks (GameOptions `mocap`, the moves page alone).

## Where to try it

`/playground/moves.html` on a dev server ("moves" on the playground hub). Its panel puts you at each thing, plays any
clip by itself at any speed or held at a frame, and walks the four old people across. Space goes over, onto or up what
is ahead, off an edge, or jumps forward; X dives; Z crouches, standing still Z again squats; W and S climb. Shift and Z
is the crawl (on this page only Z alone is the crouch).

## What was built

| Piece | Where |
|---|---|
| Sources, licences | `tools/npc/mocap/SOURCES.md` (takes in `src/`, git-ignored: `fetch.mjs` gets them again) |
| Readers (BVH, the GLBs, Rocketbox, Mixamo FBX) to one skeleton | `tools/npc/mocap/load.mjs` |
| The bake: 35 clips to the 18-bone rig | `tools/npc/mocap/bake.mjs` to `public/data/v1/npc/mocap.bin/json` (git-ignored; 3,273 frames, 1,381 kB) |
| Stick-figure sheets of a clip | `tools/npc/mocap/sheet.py` |
| Film strips of a move on the page, the whole set | `tools/npc/mocap/film.js`, `films.js` (42 films, the look server) |
| The behaviour | `wasm/accra-phys/src/character/traverse.rs` (kit, probes, vaults, leaps, squat, climbs, hands) |
| Clip order, one list for Rust and the page | `src/game/moves.ts` KIT |
| Course, panel, stick and frame | `src/playground/arena.ts`, `Panel.tsx`, `subjects.ts`, `props.ts`, `playground/moves.html` |

Clip edits that fixed what the pictures showed (options in bake.mjs, above CLIPS): `lean` and `lower` (old people's
backs straightened; CMU's crouch lower), `ledge` (the jump down was captured off 0.8 m), `reach` (the diver's arms out
ahead), `straight` (the running jump's capture turned up to 42 degrees aside as it landed, the dive's roll came up 35
to 50 degrees aside: that sideways turn taken off), `clear` (squatting hands on the knees, not inside the thighs).

How it chooses, all in traverse.rs: a probe of a few dozen rays ahead finds what is there (height, depth, top, room);
up to 1.12 m and less than 1.15 m deep is vaulted by the clip for that height and pace (a low one is hurdled at a run),
deeper and up to 1.2 m got up onto, to 2.55 m hung from and pulled up, to 6.5 m climbed. An edge ahead: jumped down with the speed that clears it,
rolled out of when it was fast and high. Ladders are the page's own (`pg_ladder`).

## Looked at (2 Dec, the look server, film strips)

The 42 films twice on the last builds (after the very last bake, which changed the dive's clip alone, only the dives,
drops and running films again), all 35 clips alone (before the last three clip edits), the four old people from the side, front and standing, the
squat close up from front and side (and the man's squat), the running jump from the front and side, the old on-foot
page's jump beside it. Fixed on the way: floating take-offs, drops that landed back on top, dives that fell before they
leapt, hands outside the ladder, upright-to-inverted rolls, a climb that stalled when the camera swung, the sideways
landing, the landing that braked from 5.2 to 1.9 m/s (now 4.1), hands in the thighs.

Still wrong or not checked:
- no finger bones in the rig: hands on a rung, stick or frame are flat and open;
- a short pause, feet together, before a walked-up vault;
- the dive's hands and fingers dip a little into the grass as they push up;
- a blank 5 m wall is climbed as if it had holds (what to allow in the game is Kobina's to say);
- people's meshes, not from this: the frame's woman's thighs poke through her skirt, dark specks at an armpit;
- not tried: on the hero's own skeleton and his cloth, on slopes or kerbs, in the city's own walls, by an NPC that is
  not told to; sound; a controller.

## Cost

Scales with: people doing a kit move (one sample and blend each, and the probe's rays only while pressing Space). Off
(the game): nothing is fetched (checked on the on-foot page), one test of an Option a person a step.

- wasm `accra_phys_bg.wasm` 2,393,503 to 2,446,284 bytes (+53 kB; gzipped 870 to 889 kB, +18 kB): the game's download
  and compile carry this even with the kit off.
- A person on their feet with the kit off, native `stepcost` (release, M3 Pro, HEAD and this tree interleaved, 3 rounds;
  µs a person a step): standing 2.76 to 2.80, walking 5.75 to 5.67, jogging 5.68 to 5.81, jogging over kerbs 10.94 to
  11.24. The last is +0.3 (3%) and was so in all three rounds.
- Behaviour with the kit off: `climb` and `kerbstep` print the same on HEAD and here to the last digit; `person` and
  `rage` too, but for their timings.
- With the kit on (moves page, the worker's ms a step, four walkers and the player): 0.48 to 0.61 plain, 0.56 to 0.60 as
  the four old people: no difference above the noise. Alone, the player: 0.18.
- Not measured: frame time (nothing of it draws in the game), the bench flight, other machines.

Notes for the next: the film page must not be shot before its camera settles (a film begun on a swinging camera runs
off at a slant and misses the box); the look server has no hot reload, so reload after a bake.
