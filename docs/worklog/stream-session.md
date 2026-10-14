# Work log: chunk uploads and the size of the authored buildings

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "Stage big chunk uploads under the per-frame budget" (Claude Desktop), 12 Oct 2026, started from a chip of
the landmark-loading session, with Kobina's word on top: "let's try and get this size very low without compromising
quality. Lazy load / stream components of this big chunk of content if need be".
State: **not committed.** Other sessions' uncommitted work is in the same files (see "Shared files" below).

## The problem

The benchmark flight on High had two frames of about half a second (`docs/perf/2026-10-12-cuts2-high.json`,
`longFrames`: 538 ms at t = 90.75 s with 19.2 MB uploaded, 508 ms at t = 83.9 s with 15.7 MB). Each was one streamed
chunk put on the GPU in a single frame: `Streaming.pump()` lets the first result of a frame through whatever its size.

## What the chunks were (measured first)

`node tools/stream/uploadprof.mjs census --at=3657,-3484` (the camera where the first long frame fell, 150 m up,
High): 100 building results in range, 171.9 MB in all, 15 of them over 3 MB. The two long frames are the two heaviest:

| result | MB | opaque | small parts | glass | procedural mesh |
|---|---|---|---|---|---|
| buildings 49,18 (x 4500..5000, y -1000..-500) | 19.23 | 10.49 | 6.67 | 1.98 | 0.09 |
| buildings 49,17 (x 4500..5000, y -1500..-1000) | 15.69 | 7.30 | 6.37 | 1.77 | 0.25 |

Both are Airport City, and nearly all of it is the authored (M5 "hero") buildings: 22 in one chunk (Empire Business
Centre 150,000 vertices, Atlantic Towers 84,000, Atlantic Tower, the Marriott ...), 21 in the other (Stanbic Heights,
One Airport Square, CBG, NIB ...). Roads, street detail and walls never passed 1.7 MB a result.

What the vertices were: 99% of them belong to flat rectangles (walls, reveals, mullion and frame faces, panes). Each
was stored as four full vertices (position, normal, uv, colour, surface: 32 bytes each) and six 32-bit indices: 152
bytes for a face whose content is its corners, one uv rectangle and one set of surface values. And the "small parts"
stream (mullions, frames, sills, rails), 35 to 40% of the bytes, is only ever drawn within `heroDetailR` (450 m on
High) but came with the chunk from as far as the buildings load (2.3 to 6 km).

## What was done

1. **Faces, not vertices** (`src/gen/hero/out.ts`, `src/render/heroMaterial.ts`, `Quality.heroPack`). A face is one
   record: four corners (metres from the chunk's centre), the uv at two of them, colour, surface values: 72 bytes
   (76 for glass, which carries its mullion colour). The mesh is one unit quad drawn instanced, a face an instance;
   the vertex shader picks the face's corner for each of the quad's vertices and takes the normal from the corners.
   A triangle is a face whose last two corners coincide. Nothing is blended or re-derived that could move: a corner
   two faces share is the same bits in both, as before. There is no index buffer to speak of (six indices).
2. **Stacked faces joined** (`Stream.merge`). Two upright rectangles of the same colour and surface, one standing
   exactly on the other with the uv running on, become one: a wall strip is one face for the height of the building
   instead of one a storey. Same surface, fewer faces (22% fewer opaque faces in chunk 49,18). Upwards only, so the
   joined face's long edges are vertical and its neighbours' corners lie on them exactly.
3. **The small parts stream on their own** (layer `hdetail`, `src/stream/layers.ts` `heroDetailLayer`; worker job
   kind `hdetail`). Radius `heroDetailR * 1.15 + 200 m` (717 m on High, 1120 m on Ultra; nothing above
   `heroDetailR + 200 m` of height): a building's reach beyond its chunk plus room for the job to finish before the
   parts could show. The buildings job no longer builds them; the `hdetail` job builds only them (the other two
   streams switched off in the generator).
4. **Every chunk layer stages** (`src/stream/layers.ts` `staged()`): buildings, roads, street detail, walls and the
   small parts build their meshes when the result arrives and hand the streamer their vertex buffers, which go to the
   GPU a few a frame within `Quality.uploadMB` through the landmark session's `Stager`. Index buffers (three sends
   them when a mesh is first drawn) are counted in the frame the mesh is shown (`Upload.rest`). The packed faces have
   none; the largest index buffer left is a dense procedural chunk's, 0.66 MB.
5. **Off the main thread while there**: the night lighting used to walk every glass triangle of a chunk on the main
   thread when it appeared, to place the lobby lights. The worker now ships the places (`HeroMesh.lobby`,
   `lobbyPicks` in `src/gen/hero/chunk.ts`) and `lobbyLights` only copies them.

6. **The per-second allowance and jumps** (`bulkUntil` in `src/stream/streaming.ts`). The landmark session added a
   rate for staged uploads (`Quality.stageRateMB`, 12 MB a second after a first 8 MB), because Chromium stalls when
   more than 16 MB is on its way to the GPU process. With every chunk layer staged that rate governs the whole city.
   In flight that is right (2 to 9 MB a second arrive). On a first load or a fly-to it would stretch a second of
   uploads to 7 to 10 s, so the rate is left off from the start (20 s at most) and for 8 s at most after the camera
   jumps more than 600 m between two streaming updates, and comes back the first time everything asked for is in.
7. **The packed-face programs are warmed** (`warmFaces` in `src/stream/layers.ts`): one face of no area with each of
   the three materials, in the scene while the city loads, shadow passes included. The landmark session found that on
   Metal a program's cost comes with its first draw, a second of it, whatever `compileAsync` says.

Things that had to follow the new format:
- **Shadows**: three's depth material draws a mesh from its `position`, here the unit quad, so packed meshes carry
  `customDepthMaterial` (`heroFaceDepth()`).
- **The picker** renders with an override material: packed meshes are hidden for that pass and drawn after it with a
  depth material of their own (`Picker`'s `faces`; the layers keep the set of meshes).
- **Gotcha, cost me an hour**: a geometry without a `normal` attribute makes three compile a MeshStandardMaterial
  flat-shaded from screen derivatives and drop the shadow lookup's offset along the normal (`HAS_NORMAL`). The picture
  then differs only in the shadows seen in the glass. The unit quad carries a `normal` attribute nobody reads.
- **Normals are rounded to 1/127 in the shader**, as the old format stored them in signed bytes. Exact normals move
  the sun's glint on glass by up to half a degree; the brief here was the same picture. Dropping the rounding is a
  one-line change in `FACE_NORMAL` if the exact ones are wanted.

## Result

Sizes (deterministic; `uploadprof.mjs census`, High, the same camera):

| | before | after |
|---|---|---|
| buildings 49,18 as it arrives from 2.6 km | 19.23 MB, one frame | 4.96 MB, two frames (2.69 + 2.28 MB) |
| buildings 49,17 | 15.69 MB, one frame | 3.95 MB, two frames |
| their small parts, when the camera is within about 700 m | (in the above: 6.67 and 6.37 MB) | 3.16 and 3.02 MB, results of their own |
| building results over 3 MB, of 100 in range | 15 | 8 (5 of them dense procedural chunks, 3.0 to 3.8 MB) |
| all building buffers in range (2.6 km) | 171.9 MB | 104.7 MB + 2.1 MB of small parts |
| most sent to the GPU in one frame by one chunk | 19.2 MB | 3 MB (`uploadMB`) |

Picture: `docs/screens/stream-pack/before-after.jpg` (before, after, difference x 8, five views of Airport City by
day and night). Mean difference 0.002 to 0.07 of 255 against the build from before the change; 0.003 to 0.16% of
pixels differ by more than 8 levels, single pixels on edges (the corners are more precise than before). With the old
format and everything else new (`?qset=heroPack:0`) the difference is the noise between two runs.

GPU memory held for buildings (the streamer's count): at the camera above, 229 MB before, 107 MB after; standing
among the towers (`4600,-1100`, 30 m up), 168 MB before, 73 MB after (63 + 10 of small parts).

Times. The machine was shared with five other sessions all day (load average 8 to 80, resting frame 16 to 35 ms where
a quiet one is 7 to 11), so every time below was taken before and after back to back, and none is a gate number.
"Before" is a production build frozen before the change (`dist-stream-before`), "after" the dev server; street life
and vegetation (other sessions, landed meanwhile) are off in both.

| what (High, 1920x1080) | how | before | after |
|---|---|---|---|
| chunk 49,18 held back and released alone: longest frame | uncapped, median of 5 | 916 ms (903 to 919) | 37 ms (28 to 61); usual frame 17 to 23, longest in the second before 27 to 36 |
| the same | frame rate capped, median of 5 | 96 ms (22 to 119) | 28 ms (28 to 33); longest in the second before 20 to 29 |
| most sent to the GPU in one frame on that arrival | counted in `gl.bufferData` | 19.23 MB | 2.69 MB |
| a jump of 12 km and back: time until the city is in | capped, median of 3 | 1.91 s | 1.30 s |
| longest frame during that jump | capped | 25 to 83 ms | 19 to 26 ms |
| the same jump | uncapped | 6.3 s, frames of 1.0 to 1.7 s | 6.6 s, frames of 1.3 to 1.8 s |

The uncapped jump stalls in both: 3 MB a frame at an uncapped frame rate fills Chromium's 16 MB transfer buffer. It
is the measuring mode's own (capped, the longest frame of the jump is 26 ms), and it is why the rate limit is off only
for jumps and the first load.

Frame time in steady state, packed against the old format on one build (`pairprof.mjs`: uncapped, pairs of 240
frames, the other browser frozen while one is read; High, 1920x1080, street life and vegetation off). Taken when the
machine had gone quiet (07:25 to 07:35, resting frame 11 to 13 ms), 6 to 8 pairs a pose:

| pose | packed | old format | packed - old (median of pairs; the pairs) |
|---|---|---|---|
| Airport City from the air (4300, -1750, 220 m) | 13.6 ms | 13.6 | +0.1 (0.0 to +0.2) |
| among its towers at 14 m | 11.4 | 11.4 | 0.0 (-0.5 to +0.5) |
| facing them at 30 m | 12.2 | 12.2 | 0.0 (-0.2 to +0.1) |
| at 70 m | 12.3 | 12.4 | 0.0 (-0.1 to +0.1) |
| from 2.6 km (3657, -3484, 150 m) | 12.0 | 12.2 | -0.2 (-0.5 to -0.1) |
| bench (1452, -7145, 150 m) | 12.7 | 12.5 | +0.3 (+0.1 to +0.3); 0.0 (-0.1 to +0.1) when repeated |
| street (Circle, 1.7 m) | 12.7 | 12.7 | 0.0 (-0.1 to 0.0) |

No cost: within 0.3 ms either way, and the one +0.3 did not repeat. The tool's sensitivity was checked in the same
quarter of an hour on a known cost: ambient occlusion on against off read +1.8 and +2.1 ms with every pair within
0.2. Draws and triangles are the same in both (491 and 4.2 M at the bench pose, all passes). Two earlier runs under
load (resting frame 21 to 35 ms) scattered 1 to 3 ms either way and showed nothing.

Picking a point on a packed building returns the same point as before, to the centimetre, at six places.

Bench flight (`OUT_DIR=... PREVIEW_PORT=... npm run bench`), before-build then the tree as it stood, back to back,
twice. The second pair was on the quiet machine and is the one to read; the first (resting frame 17.7 ms) says the
same. "After" ran with `--qset=traffic:0,people:0,birds:0,vegRadius:0`, because street life and vegetation are in
the tree now and were not in the before-build.

| High, 1920x1080, uncapped | before (`stream-before2-high`) | after (`stream-after2-high-...`) | gate |
|---|---|---|---|
| p50 / p99 | 13.0 / 25.2 ms | 13.0 / 25.7 ms | 7 / 8.3: fails, as before |
| longest frame after the first 2 s | 576.7 ms (19.23 MB in it), then 569.4 ms (15.69 MB) | 37.2 ms | 16.7: fails |
| frames over 33 / 50 ms | 2 / 2 | 4 / 0 (33.5 to 37.2 ms, none with an upload in it) | |
| GPU memory, most | 426 MB | 352 MB | 1200 |
| triangles, most | 7.13 M | 6.74 M | 6: fails, as before |
| time to flyable (25 Mbit/s) | 5.08 s | 4.72 s | 10 |

| Low, phone viewport | before | after | gate |
|---|---|---|---|
| p50 / p99 | 2.7 / 5.9 ms | 2.7 / 5.9 ms | 3 / 5: p99 fails, as before |
| longest frame after the first 2 s | 442 ms (a landmark model; the landmark session's commit 25aa9df fixed that, and it is in "after") | 11.8 ms | 16.7 |

So the two half-second frames are gone and nothing else moved. The High gate still fails on p50 and p99, by the
same margin before and after: that is the frame itself (13 ms where the target is 7), not streaming.

## The report

```
Perf: authored buildings as packed faces, their small parts streamed near only, every chunk layer staged
Scales with: authored faces in the building radius (bytes held), chunks arriving a second (bytes sent); a frame
  sends at most uploadMB (low 1, medium 2, high 3, ultra 4 MB) and, in flight, stageRateMB (12 MB/s after 8 MB)
Frame, old format -> packed (uncapped interval, median of 6 to 8 pairs x 240 frames, M3 Pro, 1920x1080, high):
  bench: 12.5 -> 12.7 ms (+0.3; +0.0 when repeated)
  street (Circle): 12.7 -> 12.7 (0.0)
  Airport City from the air: 13.6 -> 13.6 (+0.1)
  among its towers, 14 m up (the worst case for authored faces): 11.4 -> 11.4 (0.0)
Arrival of the heaviest chunk (49,18), longest frame, before -> after: uncapped 916 -> 37 ms; capped 96 -> 28 ms
  (the resting frame's own jitter is 20 to 29)
Draws / triangles / GPU MB (bench flight, most): 656 -> 661 / 7.13 -> 6.74 M / 426 -> 352
Heap MB (at the flight's longest frames; the bench keeps no maximum): 500 to 538 -> 400 to 433
Main thread: nothing each frame (the lobby lights' walk over a chunk's glass moved to the worker)
Worker: buildings job of chunk 49,18 47 to 104 -> 20 to 54 ms; its small-parts job 16 to 20 ms, near only
Download: unchanged (8.51 MB to flyable on High)
Per preset: low and medium: no authored buildings; staging only (largest chunk 3.8 MB, sent 1 or 2 MB a frame);
  high: as measured; ultra: the same code with heroDetailR 800 m (small parts within 1120 m), loads clean, not timed
Bench flight: high p50 13.0 / p99 25.7 / worst after 2 s 37.2 ms (was 13.0 / 25.2 / 576.7): gate fails on p50, p99,
  worst and triangles, the first two and the last exactly as before the change; low 2.7 / 5.9 / 11.8: p99 fails as before
Not measured: Medium and Ultra on the flight; any other machine or browser; the water (not in the bench)
```

## Measuring

- `tools/stream/uploadprof.mjs` (no change to the game needed: it wraps the page's workers and GL context):
  - `census --at=x,y`: every result that arrived, by layer and by buffer; the largest;
  - `arrive --cell=buildings:49,18 --at=3657,-3484 [--budget=1] [--vsync]`: that one result held back with everything
    else in, then released: the longest frame, and the MB really sent to the GPU in each frame (`gl.bufferData` is
    counted, index buffers and all);
  - `flight`: the bench flight on the dev build with every result over 5 MB and every frame over 33 ms;
  - `load`: time to flyable and time for the city to come in after a jump;
  - `frame --variants=...`: frame time at fixed poses, a page load a variant.
- `tools/stream/pairprof.mjs`: the same question when the machine is busy: two browsers, one a variant, read in turn
  in pairs with the other frozen (SIGSTOP), difference = median over the pairs.
- Dev server for this session: `accra-stream` in `.claude/launch.json` (port 5182, hot reload off).
- Comparing pictures: other sessions add things to the tree while you measure (street life and vegetation both
  landed during this session). Switch them off in both pages (`life=0`, `qset=vegRadius:0`) or the difference is
  theirs. A frozen build of "before" in its own folder (`npx vite build --outDir dist-stream-before`) keeps its own
  copy of the data.
- Uncapped against capped (from the landmark session): Chromium hands vertex data to its GPU process through a 16 MB
  buffer; uncapped, the page runs about half a second ahead of that process, so a wait on the buffer lasts that long,
  where a player with vsync sees 70 to 100 ms. Say which way a stall was measured.

## Shared files

`src/stream/streaming.ts` is the landmark session's (`stage`, the `Stager`, `stageRateMB`); mine in it are the
`rest` field of `Upload` and its four lines in `onResult` and `pump()`, `'hdetail'` in `want()`, three header lines.
`src/workers/protocol.ts`, `gen.worker.ts`, `src/main.ts` and `src/core/quality.ts` hold lines of several sessions.
Stage hunks, not files.

## Not done, and what it would give

- **A far version of the authored buildings.** A third of the opaque faces in the heaviest chunk are window reveals
  (12 to 18 cm deep), which nobody can see from a kilometre. Leaving them out at distance needs the glass moved flush
  with the wall for that version, or the gap shows the sky through the building: a second set of geometry and a
  cross-fade, and a change to how facades look between about 500 m and 2 km. Kobina's call. About another 20 to 33%
  off the far chunk.
- **Joining faces along a facade** as well as up it (spandrel bands, transoms, slab edges): more faces saved, but the
  joined edges then run along slanted lines that neighbours' corners only nearly lie on. Not without a look at
  hairline gaps.
- **The procedural chunks** are now the bulk of what is held (about 85 of the 105 MB in range): 31 bytes a vertex and
  32-bit indices from the Rust kernel. The densest are 3.8 MB a chunk.
- **The landmark models' format**: 6.5 MB for the largest, with normals as 32-bit floats (1.9 MB of it).
- **Worker time**: the buildings job of chunk 49,18 took 47 to 104 ms before and 28 to 59 ms now on a busy machine;
  the 50 ms job limit is not safely met there.
