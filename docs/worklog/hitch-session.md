# Work log: Medium's 0.37 s frame, and shader programs first used in flight

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "the 370 to 450 ms frame at 3.31 s of Medium's bench flight" (Claude Desktop), 12 Oct 2026, from a note the
vegetation session left ("Found on the way, not this layer's").
State: **not committed.** Other sessions' uncommitted work is in three of the files (see "Shared files").

## The problem

The benchmark flight on Medium had one frame of 371 to 452 ms at t = 3.31 s, every flight, at the same place
(x 1237, y -6757), with vegetation on or off: no upload, no streaming pass. Low had the same kind of frame at 0.58 s
(inside the 2 s the gate leaves out); High had none.

## What it was (measured first)

`tools/firstuse.mjs` (new, below) wraps the page's WebGL calls and lists every shader program with the second it was
made and the second it was first drawn. Medium, old code:

```
* #39 MeshStandardMaterial 110869 b [aUv aPrm uOrigin ...]  made 3.31  first drawn 3.69
WebGL calls over 8 ms: ... getProgramInfoLog 378 ms at 3.31
```

A CPU profile of the same seconds: 390 ms in `getProgramInfoLog` < three's `onFirstUse` < `getUniforms` <
`renderBufferDirect`. So a program was made in flight: the road decals' (lane lines, crossings), on the frame the
first decal chunk came into range. `programs` in the bench samples does go 39 to 40 there.

**Why it was made in flight when `main.ts` compiled the road programs at load.** The load-time warm-up drew one
stand-in triangle with every road material, and that triangle had a `normal` attribute. No road, decal, drain-mask
or cable mesh has normals, and three 0.186 keys a program on it (`vertexNormals: !!geometry.attributes.normal`,
`#define HAS_NORMAL` in the vertex shader: the two decal programs' GLSL differ by that one line, `--src=` to see).
So the warm-up compiled four programs nothing ever drew, and the real ones were made when their first mesh appeared:
the road surface's just after the city became flyable, the decals' 3.3 s into the flight, the drain mask's and the
cables' whenever the camera first came down to street level.

**Low's frame at 0.58 s** was the same call for another reason. The footbridges' steel and mesh-panel programs were
compiled at load with the right layout (those meshes have normals), but the stand-in triangle stood 1000 m under
the origin and on Low's upright window it was outside the view, so it was never drawn: `renderer.compileAsync` alone
is not a program's first use. That came with the first footbridge in range, 0.58 s into the flight (three programs
first drawn together after one `getProgramInfoLog` of 373 ms).

**On High** the warm-up compiled for the screen, and the scene is drawn into the post chain's buffer, which is yet
another program (linear output): about twenty programs were compiled that nothing drew (98 programs in the flight
then, 78 now). The stand-in was in view there, so the frame loop made the right ones while loading, one after another.

**How long it really is.** The wait is three asking the GPU process a question; uncapped, the page runs ahead of
that process and the question waits for everything queued. With the frame rate capped (`--vsync`, 60 Hz) the same
program is still made at 3.3 s, the call takes **11 ms**, and no frame is dropped on this machine. So the bench's
0.37 to 0.45 s is what the gate sees, not what a player on this machine saw: about one frame at 120 Hz, more on the
hardware Medium is for (not measured). Uploads and any other waiting call read the same way uncapped (the trap the
M5 session found for vertex data).

## What changed

- **`src/render/warm.ts`** (new): `warmPrograms(parent, objects)`. Objects of no area, one per (material, vertex
  layout, kind of object), are drawn with the scene until each has been drawn 32 times with materials that have not
  changed for 1.5 s, then removed and disposed. Not culled, not raycast. (three marks a blended two-sided material
  changed every time it draws one, so those are left out of the "has it changed" test: the footbridge panels never
  settled otherwise.)
- **`src/stream/layers.ts`**: the road layer and the street-detail layer each warm their own programs, with
  geometry from the same functions as their chunks (`solidGeometry`, `decalGeometry`, `maskGeometry`, and the cables
  through a new `cableGeometry`) fed records with nothing in them: `roads_warm`, `decals_warm`, `detail_warm`,
  `drainmask_warm`, `cables_warm`, and with road wear on (High, Ultra) a second `roads_warm` and `detail_warm`
  carrying `aRd`. `roadLayer` and `detailLayer` take the scene.
- **`src/roads/structures.ts`**: the same for the structures (`struct_warm`, `struct_warm_steel`,
  `structfence_warm`, `structdecal_warm`), through `mesh()` and a new `decals()`; the interchange kit's deck and
  markings are now built by those two functions as well (same attributes, names and `userData` as before). The
  `materials` getter went (only the old warm-up used it).
- **`src/traffic/signalHeads.ts`**: one head of no size of each of its two meshes (sharing the real geometry), for
  the same reason: its program was only compiled ahead, and its first use came with the first junction in range
  (seen once as 453 ms just after the city appeared on Low, uncapped). `get warm()` went.
- **`src/main.ts`**: the stand-in triangle is gone. `renderer.compileAsync(scene, camera)` stays, now made for the
  buffer the scene is drawn into (`lighting.post.composer.inputBuffer` on High and Ultra), so the programs it compiles
  in parallel are the ones drawn. `signalHeads` no longer needs a compile call.
- **`tools/firstuse.mjs`** (new): the tool above. `--secs`, `--vsync`, `--all`, `--profile`, `--src=<folder>`.

No `Quality` field: this is how the layers load, the same on every preset, and it leaves nothing in the frame.

## Result

Bench flights, uncapped, Apple M3 Pro, same source apart from this change (`dist-hitch-before` was built from a copy
of the tree with this session's edits reversed). p50 / p99 / longest frame after the first 2 s, ms:

| | flights before | flights after |
|---|---|---|
| Medium | 4.3 / 10.0 / **374**, 4.4 / 9.6 / **377**, 4.3 / 9.6 / **395**, 4.5 / 9.6 / **389** | 4.4 / 9.7 / 21.2, 4.3 / 10.1 / 24.9, 4.4 / 9.6 / 17.7 |
| Low | 2.9 / 8.0 / 20.1 (and 380 at 0.58 s) | 2.9 / 8.1 / 13.7 (11.6 at 0.57 s) |
| High | 14.0 / 26.6 / 39.5 | 13.4 / 25.7 / 47.0 |

(Three more Medium flights and one each of Low and High were flown with the same change and a 3 s stay instead of
1.5 s, `hitch-after*`: Medium 18.8, 17.7, 17.9; Low 11.8; High 13.2 / 25.3 / 39.0.)

- The frame is gone in six Medium flights of six, and `programs` is flat through each: 38 (was 39 then 40). Low 31
  (was 33). **High 78 (was 98).**
- Draws, triangles, GPU memory, before and after alike: Medium 126 avg / 145 max, 1.43 M, 158 MB; Low 44 / 55,
  0.55 to 0.58 M, 110 MB; High 413 / 690, 7.2 M, 387 MB.
- The picture: the same frame at rest with the warm-up objects put back in the scene and without is the same PNG,
  byte for byte, on Medium (looking down at the origin, where they stand) and High (down, and at street level).
- Time to flyable (25 Mbit/s, cold), Medium, alternating builds, six loads each: capped 2.70 to 2.80 s before, 2.67
  to 2.73 after (no change); **uncapped 2.80 to 3.11 before, 2.79 to 3.22 after (median 2.93 to 3.20, +0.27 s)**.
  That is the bench's number, and it is the same effect as above: first uses that now fall while loading wait for
  the GPU process when the page is uncapped. High's went the other way in the flights (5.19 to 4.97 and 4.47, one
  flight each: 20 programs fewer to compile). Low 2.74 to 2.80.

### What remains

- **Medium still fails "no frame over 16.7 ms after 2 s", by 1 to 8 ms**: one to three frames a flight of 17 to 25 ms,
  at different places each flight (loosely around 13 to 23 s, 55 to 61 s and 81 to 85 s). They are in the old code too
  (none in three of its flights, 22.7 and 17.1 in the fourth, six of 17 to 18 ms in a `firstuse` flight, 29 and 23 in
  one of the vegetation session's that day), with no upload, program or streaming pass in them; in a CPU profile the
  main thread is waiting inside an ordinary GL call (`drawElements`, `stencilMask`, a uniform). Cause not found.
  Every flight after had at least one, and five of eight flights of the old code had none: I cannot explain that by
  the change (nothing of it is in the frame after the first 1.5 s) and cannot rule it out with this many flights on
  a busy machine.
- **Medium's p99 (9.6 to 10.1 ms against 8.3) and Low's (8.0 to 8.2 against 5)** fail before and after.
- **High fails every frame gate before and after** (p50 13 to 14 ms against 7): it read 8.7 in the vegetation
  session's flights this morning. Not looked into. The Claude app was drawing something throughout (its GPU helper at
  30 to 55% of a core), Firefox was open, and another session ran a pipeline job during `hitch-fixed2`.
- Not flown: Ultra. Not measured: any machine but this one, and how long a new program takes on the hardware
  Medium stands for.

## Found on the way, not touched

- **Footbridges and interchange decks have `castShadow` and `receiveShadow` false on High**, though the lighting
  lists `struct_` as a caster: it flags objects when they are added to the scene, and the structures add theirs to a
  group that is already there. A chip was left for it.
- **Street life's programs are used at load but first drawn in flight** (`life.ts` shows its meshes with no
  instances while compiling): the birds' at 0.2 to 2.5 s, one vehicle or people level at 110 s. No frame over
  16.7 ms came with any of them here.
- **Uncapped only:** after the city is flyable the later loads each hold a frame (`texSubImage2D` 140 to 460 ms,
  `compressedTexSubImage3D` 200 to 480 ms, the vegetation's and the sky's first program use 130 to 430 ms). With
  the frame rate capped the longest frame after flyable was 50 ms (Medium and Low, four loads). The bench waits for
  these before it flies. (15 Oct: the east session found the `texSubImage2D` ones were the night light's strips going
  up from an ImageBitmap through a read-back, and now sends them as bytes: `docs/worklog/east-session.md`.)
- three sets `needsUpdate` on the footbridge panels' material twice a frame for each panel mesh in view (blended and
  two-sided, drawn back then front): a program lookup each time. `forceSinglePass` would stop it; the look would
  need checking.
- `Structures.update` walks every placed structure every frame.

## How to repeat

```bash
OUT_DIR=dist-mine PREVIEW_PORT=4197 node tools/firstuse.mjs --q=medium --secs=8            # what is made or first drawn in flight
OUT_DIR=dist-mine PREVIEW_PORT=4197 node tools/firstuse.mjs --q=medium --secs=8 --vsync --no-build   # the same, frame rate capped
OUT_DIR=dist-mine PREVIEW_PORT=4197 npm run bench -- <tag> --presets=medium,low,high      # the gates
```

A program with `*` in `firstuse`'s list after loading is a waiting call in flight. To see why two programs of one
material differ, `--src=<folder>` and diff the two files.

## Shared files

`src/main.ts`, `src/stream/layers.ts` and `src/traffic/signalHeads.ts` hold other sessions' uncommitted work.
This session's hunks: in `main.ts` the block that replaced "compile the road, decal, mask, cable and prop programs
now" (the stand-in triangle), the `scene` argument to `roadLayer` and `detailLayer`, and the two lines where
`SignalHeads` is made; in `layers.ts` the `warm` import, `cableGeometry`, `WARM_*` and `warmSolid`, and the first
lines of `roadLayer` and `detailLayer`; in `signalHeads.ts` the `warm` import, the `warmed` field, the end of the
constructor and the first line of `update`. Wholly this session's: `src/render/warm.ts`, `tools/firstuse.mjs`,
`src/roads/structures.ts` (clean before), `docs/perf/2026-10-12-hitch-*.json`, this file.

```
Perf: shader programs first used while the city loads (roads, street detail, structures, signal heads)
Scales with: nothing in flight; 11 objects of one triangle each on Low and Medium, 13 on High and Ultra, drawn for
  about the first 1.5 s
Frame, before -> after (uncapped bench flight, M3 Pro; no fixed-pose profile: nothing of it is left in the frame):
  Medium p50 4.3 to 4.5 -> 4.3 to 4.4 ms (4 flights, 3 flights); Low 2.9 -> 2.9; High 14.0 -> 13.4
  the frame at 3.31 s on Medium: 374 to 395 ms -> gone; capped at 60 Hz it was an 11 ms call, no frame dropped
  the frame at 0.58 s on Low: 380 ms -> 11.6 ms
Draws / triangles / GPU MB / heap MB: Medium 126 avg, 145 max / 1.43 M / 158 / 180 to 196, unchanged; programs
  Medium 40 -> 38, Low 33 -> 31, High 98 -> 78
Main thread: nothing a frame after the warm-up (one null test each in Structures.update and SignalHeads.update)
  Worker: none   Download: none
Per preset: the same on all four (High and Ultra two more objects, for the road-wear vertex layout)
Bench flight (p50 / p99 / worst after 2 s): Medium 4.4 / 9.7 / 21.2, 4.3 / 10.1 / 24.9, 4.4 / 9.6 / 17.7: p50
  pass, p99 FAIL (8.3, as before), worst FAIL (16.7) by frames the old code has too; Low 2.9 / 8.1 / 13.7: worst
  pass, p99 FAIL (5, as before); High 13.4 / 25.7 / 47.0: FAIL as before (14.0 / 26.6 / 39.5)
  time to flyable, Medium, uncapped: median 2.93 -> 3.20 s (gate 10); capped 2.71 -> 2.70
Not measured: Ultra; a quiet machine (the Claude app, Firefox and another session's job were running); hardware
  other than this; the cause of Medium's 17 to 25 ms frames
```
