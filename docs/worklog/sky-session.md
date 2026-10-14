# Work log: sky upgrade (my-sky on High and Ultra)

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "Sky upgrade" (Claude Desktop), 10 Oct 2026, on Kobina's word: "let's upgrade the sky ... if it will work with
simply copying the code, copy them and use them for the sky rendering on high and ultra" (his my-sky project,
`~/WebstormProjects/flight-sim/my-sky`). Shares the checkout with the Water, Buildings (M5), Roads, Lighting and Terrain
sessions: stage by path or hunk only, never stash / reset / `add -A`. Dev server: preview `accra-sky` on :5179
(`tools/vite.sky.config.ts`, HMR off, own dep cache).

## Now

10 Oct 2026. **Working and committed on Kobina's word; waiting on his review.** It did work by copying: the library
is untouched.
Second request the same day: "squeeze some more performance from the sky ... unnecessary calculations and draw calls
and anything that affects the frame rate". Done on the host side only (see "Performance pass"); the library is still
byte-identical.

## How it is built

- `src/sky/vendor/`: my-sky's `lib/` copied with `cp`, byte-identical (see its README for the list, the `cmp` check and
  what was left out). Never edit it here.
- `src/sky/volumetricSky.ts` (`VolumetricSky`): hosts the library on the city's renderer. Looks in `SKY_LOOKS`
  (day `partlyCloudy`, night `moonlitNight`, each with a `gain` and an optional `tune(preset)`); the library's auto
  exposure is off; the host's sun is written into the preset state (night: the sun stays below the horizon on the same
  bearing, the library puts the moon opposite); noise bake at start with a timer yield; any error disables it and the M0
  dome comes back.
  - `render(dt, camera)`: the library renders the frame's sky into its own HDR buffer (`system.rtHdr`); its last pass
    (exposure into a target) goes to a 1x1 sink.
  - `quad`: a full-screen quad at the far plane showing that buffer times the gain, `renderOrder` 1e6 so it is the
    last opaque object: the depth test rejects what the city covers, transparent objects (cables) still blend over
    it. It is on its own layer (`layer`, 4) that the main camera has only while the post chain renders, so the picker
    (it copies that camera and uses an override material) and the probes never draw it.
  - `lowestSkyRow` / `scissorTargets`: the library's per-frame targets get a scissor (three applies a render target's
    own `scissor` when it is bound) from the lowest screen row that can show sky: below the sea's far edge (85 km) and
    the Earth's horizon, plus 1.5 degrees. Off when the sun or moon is within a few degrees of that (its shafts are
    traced through those rows). No row at all (looking down): the library is not called.
  - `tabulate` / `followHeight`: the sky's horizon and upper colours by camera height, tabulated once per look (the
    library's sky-view pass at nine heights into one strip, one read-back), then interpolated on the CPU and reported
    when they move by 6% (`COLOUR_STEP`).
  - `setTier(base, over)`: a copy of one of the library's march tiers with `bloomLevels: 0` (added to its `QUALITY`
    table at run time); `MARCH_STEP` 1.5 on the march's fine step, per look.
  - `renderInto(dt, camera, target, view)`: the old path (full copy, no scissor) for another camera.
- `src/render/lighting/index.ts`: `createLighting` loads the sky chunk when `q.sky !== 'off'` (type-only import, so
  the chunk stays lazy); `Lighting.vsky`; `render()` updates and renders the sky before the post chain and gives the
  camera the quad's layer around `post.render`; `update()` takes the M0 dome off the main camera's layer while the
  sky is active (the dome stays on `SKY_LAYER` for the reflection probes, and its clone feeds the PMREM environment)
  and hides the quad with the dome (`cracks` debug); `setNight`, `setSunAngles`, `setSize` forward to it;
  `skySettled` for the harness's `idle()`. `post.ts` is unchanged.
- `src/render/sky.ts`: `setColours(haze, dome)`: the distance haze takes the new sky's horizon colour; by day the dome
  (probes, environment) takes its upper and horizon colours, at night it keeps the M0 palette (the accepted night
  light on the city is that blue).
  The probe is recaptured for a new look only; a drift with height waits for its next cell.
- `src/core/quality.ts`: `sky` ('off' | 'low' | 'medium' | 'high' | 'ultra') and `skyScale`. High: `medium` at 0.75;
  Ultra: `high` at 0.75; Low and Medium: off. `?sky=0|1`, `?qset=sky:high,skyScale:1`. Needs `light`.

## How to run and look

- `node tools/skyshots.mjs '{"a":"sky.looks.day.gain=2;sky.apply()","dome":"sky.failed=true"}' --poses=sky-anti --sheet`
  (poses in `tools/skyposes.json`; `--night`; variants are JS run in the page with `sky` = the VolumetricSky, `L` = the
  Lighting). `sky.failed = true / false` switches between the dome and the sky in a running page.
- `node tools/skyprof.mjs` (uncapped frame times, dome against sky variants, interleaved).
- In the page: `__accra.lighting.vsky` (`.system` is the library's SkySystem, `.looks`, `.apply()`).

## Findings

- First version (the library's copy pass into the scene buffer, nothing scissored), 1080p on the M3 Pro, quiet
  machine, full sky resolution: dome 13.4 ms a frame; sky `low` 16.5, `medium` 16.9, `high` 17.7.
- `low` march quality shows banding on cloud edges; `medium` at 0.75 is close to `medium` at 1 (at a pixel ratio of 1
  the cloud edges are a little stepped at 0.75; `?qset=skyScale:1` costs about 1.3 ms more).
- Ultra was first measured at `high`, full resolution (+5.6 to 7.8 ms, noisy), then set to 0.75 (numbers below).
- Start-up: baked 0.35 s after start, one 0.2 s frame when its shaders first compile (behind the loading screen); time
  to flyable unchanged (fresh browser per run).
- Chunk: `volumetricSky-*.js` 102 kB, 30 kB gzipped; Low, Medium, `?sky=0` and `?light=0` never fetch it.
- `render({ clouds: false })` in the library composites a stale cloud buffer when the deck is in view (flight-sim's
  `SkyRig.ts` records it): not used here.

## Performance pass (10 Oct, second request)

Measured by repeating one pass 16 times a frame (`tools/skyprof.mjs` header) and with dome / sky interleaved, 1080p,
`?qset=ocean:0` (the Water session's sea is otherwise in the baseline), only when no other session's browser was
running: with one running, every number roughly doubled.

Per pass at High (`medium`, 0.75), before: level view (sky-anti) march 1.7 ms, copy into the scene buffer 0.46,
composite 0.37, resolve 0.27, god rays 0.1 = 2.9; looking down at the city (sky-down) 0.66 + 0.46 + 0.32 + 0.22 + 0.09
= 1.75.

| What | Saves | How |
|---|---|---|
| Half-second stalls while climbing or descending | a 70 to 100 ms frame every 0.5 s | my own first version read the sky-view LUT back whenever it changed (every 25 m of height); `readRenderTargetPixelsAsync` blocks through ANGLE on Metal however small the read. Now one read per look (`tabulate`) |
| The copy pass | 0.46 ms, a render pass on the full-size HDR buffer, and the post chain clears normally again | the quad in the scene; the library's own copy goes to a 1x1 target |
| Sky work on rows that are always ground | up to all of resolve, composite, god rays and the march's early-outs | scissored targets; nothing rendered when no row has sky |
| March steps | a quarter of the march | `MARCH_STEP` 1.5 (fine step 83 to 125 m by day). 1.7+ hatches the cloud edges |
| The library's bloom pyramid | GPU memory only (5 half-float levels from half size) | `bloomLevels: 0` tier |

Whole frame, sky minus dome, after: High +1.0 ms looking down, +2.0 level, +2.7 at street level looking up, 0 looking
steeply down (was about +1.75, +2.9, +3.5). Ultra (`high`, 0.75): +1.4, +3.3, +2.7. Main thread: 0.12 to 0.16 ms a
frame for the sky's calls, 4 draws plus the quad of about 400.

Tried and left: march steps and light taps (64/5 to 32/3 saves 22% and thins the far deck: most rays leave the deck or
go opaque well inside the budget); `cloudScale` 0.5 or `skyScale` 0.65 (blocky edges); `stepConeFactor` (small).

What is left is the march (about 1.5 ms of the 2.0 in a level view), and that needs the library: (1) skip marching
pixels the city covers (a scene-depth mask in the march; the largest win at street level); (2) composite straight into
the host's target; (3) mip-mapped noise atlases for the far deck. Proposed to Kobina, not done: the vendored copy stays
byte-identical. (Later the same day he had the library itself made faster: "Library refresh" below. (2) is done there,
(3) became 3D textures, (1) is still open.)

## Library refresh (10 Oct, third request)

Kobina had the performance work done in my-sky itself (its README, "Performance": NxN temporal blocks, real 3D noise
textures, `present: false` + `output()`, the bloom pyramid allocated on first use), looked at it standalone, and asked
for it here. Copied with `cp`, 12 files, `cmp` clean (provenance in `src/sky/vendor/README.md`).

Host changes: `present: false` and `output()` instead of the 1x1 sink target; no `bloomLevels: 0` in the host tier (the
library no longer allocates the pyramid until its post chain runs); the type stubs. High's tier (`medium`) is now 3x3
blocks, Ultra's (`high`) the 2x2 it always was.

Two faults of mine in `lowestSkyRow`, found while checking what is shaded when (below):
- with a low sun the row cut was switched off before the test for "no row shows sky": looking straight down then ran a
  full-screen composite for nothing. The no-row test comes first now;
- the low-sun rule itself had a sign wrong (`s + 0.06` for `-s + 0.06`) and dropped the cut whenever the sun was below
  about 5 degrees (11 at 9 km). Replaced by the exact bound: the god rays are traced on screen from a pixel to the sun
  or moon (clamped to the screen), so the cut only has to stay below that point (`GOD_MARGIN`). Cut and uncut frames
  with the clouds held still differ by no more than two cut frames do (sun at 4 degrees and on the horizon, facing it
  and 50 degrees off, 300 m and 2500 m).

Cost of one sky render inside the game's frame (the sky drawn 9 times a frame, the difference over 8; 1080p,
`?qset=ocean:0`): level view `medium` 1.1 ms, `high` 1.6; street level looking up 1.2 and 1.9. The same view measured
about 2.0 for `medium` before. (Sky minus dome, single frames: +0.8 to +1.0 and +1.5; the whole frame is 9 to 11 ms
now, the city's draws, and varies by half a millisecond with what has streamed in.)

### What is shaded, and what of it is seen

Counted in the page: the library's passes in a frame with the pixels each may write (its targets' scissors), and the
scene's depth after the frame (1.0 = sky shows), sea as the opaque plane.

| View | Library passes | Rows shaded | Of the shaded pixels, sky seen |
|---|---|---|---|
| straight down, 45 degrees down (day, low sun, night; 300 m and 8800 m) | none | 0 | |
| 24 degrees down at 250 m | march, resolve, composite | 20% | 65% |
| level at 300 m | same | 64 to 66% | 90 to 92% |
| 120 m, 2500 m, in the deck, above it | same (+ god rays) | 47 to 50% | 81 to 89% |
| street level, level and looking up 20 degrees | same | 55 to 86% | 1 to 9% |

No pose had a sky pixel below the cut. (With the Water session's sea on, the sea has no depth in the scene buffer: the
quad draws under it and the sea's composite covers it.)

So: no sky in view, nothing runs; flying, a tenth of the work is behind the horizon margin and the skyline; at street
level nearly all of it is behind buildings, because the cut is by rows and knows nothing of the city. That is the
scene-depth mask of the list above, about 1.1 ms at High and 1.7 at Ultra at street level. Not built: the sky is
rendered before the scene, so the mask would be the frame before's depth (turned to this frame's camera and widened),
and masked texels need a "no history" mark in the library's resolve. Put to Kobina with these numbers.

## Limits (the library draws a backdrop; nothing here changes that)

- **Clouds never cover the ground.** The deck is at 4 to 8 km and the camera goes to 9 km: inside or above the deck the
  sky shows it, the terrain and sea below stay clear. Needs a depth-aware composite in the library.
- No cloud shadows on the city (`updateCloudShadows` exists; the terrain's fragment stage is near its sampler limit,
  see the lighting log).
- Glass reflections and the environment see the recoloured dome: right colours, no clouds.
- The hemisphere light keeps the M0 colours.

## For the Water session

`lighting.vsky.renderInto(dt, camera, target, 'reflection')` draws the sky from any camera (a mirrored one too) into a
linear HDR target, after the main view's `render` in the same frame (the cloud history belongs to one view at a time,
so a second view costs the main one its history for a frame). `sky.fog.color` is the sky's horizon colour while it is
active. The sky is no longer in the scene buffer before the render pass: it is the last opaque object of that pass.

## My files

`src/sky/*`, `tools/skyshots.mjs`, `tools/skyprof.mjs`, `tools/skyposes.json`, `tools/vite.sky.config.ts`, this log,
`docs/screens/sky/`; hunks in `src/render/lighting/index.ts`, `src/render/sky.ts`,
`src/core/quality.ts` (`sky`, `skyScale`), `src/main.ts` (one line in `idle()`), `.claude/launch.json` (`accra-sky`).
