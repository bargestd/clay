# Work log: lighting upgrade (PLAN §4 later task 1)

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "Lighting task" (Claude Desktop), started 8 Oct 2026 on Kobina's word ("work on the lighting task").
State: **done and accepted; committed b374f3c; on by default on High and Ultra.**

## Now

8 Oct 2026, late. **Accepted by Kobina and committed (b374f3c); lighting is on by default on High and Ultra**
(`?light=0` turns it off; Low and Medium never load it). Possible next steps: shadow proxies for the far cascade
(shadow triangles over the 2 M budget), parallax-corrected probes, SSR noise, car-park and sign lights when those tasks
land, and the rest of M2 (sky, time of day, clouds, TAA).

## The task (PLAN §4 "Later tasks", item 1)

Sun shadows (CSM) on facades, roofs and streets; ambient occlusion in reveals, soffits and arcades; tone mapping and a
colour grade; reflections of the city in the glass (reflection probes per district; SSR on Ultra); night lighting of
lobbies, signs and car parks. **Accept when the Airport City reference views are shot again next to the M5 ones**
(`docs/screens/hero-v2/`, `hero-v3/`, poses in `tools/hero/poses.json`).

## How it is built

- `src/render/lighting/` (all new, loaded by dynamic import from `main.ts` only when `q.light`):
  - `sunShadow.ts`: `CityShadow extends SunLightShadow` (three r186 addon: one light, cascades in one depth atlas,
    sampled by the built-in chunks, so **every MeshStandardMaterial receives shadows with no per-material code**).
    N cascades in a square atlas (3 → 2x2 tiles), splits from `nearHint` (height above ground minus the tallest roofs)
    to `far` (grows with height), sphere-fitted slices snapped to the texel grid, radius in 2% steps, one depth span for
    all cascades. `patchSunShadowChunk()` rewrites `shadowmap_pars_fragment`: `SUN_LIGHT_CASCADES` = N, and the depth
    and normal offsets scale with each cascade's texel size (stored in the unused `w` of `_cascadeData`).
  - `post.ts`: pmndrs `EffectComposer` (half float, stencil for the drains) → `RenderPass` → `N8AOPostPass` →
    `EffectPass(bloom, GradeEffect)` → `EffectPass(SMAA)`. `GradeEffect`: exposure, white balance, tone map (ACES / AgX /
    neutral via three's functions), saturation, contrast, lift/gain, vignette. The renderer's own tone mapping is off.
  - `index.ts`: `Lighting`: replaces the M0 sky's DirectionalLight with the SunLight (follows its colour and intensity),
    shadow flags by object name prefix on scene `childadded` (casters: `chunk_ hero_ heroglass_ herodetail_ walls_`,
    plus `props` if `shadowProps`; everything receives), day/night looks (`look.day`, `look.night`), per frame cascade
    and AO radius from the height above ground, `setSunAngles(az, el)` for look-dev, `stats()`.
- Quality knobs (end of `Quality`, after the M5 session's `hero` fields): `light`, `shadowCascades`, `shadowRes`,
  `shadowFar`, `shadowProps`, `ao` (0/1 half/2 full), `bloom`, `smaa`. `?light=1` turns it on; any knob via `qset`.
- `sky.ts`: `setSunDirection()` (look-dev). `main.ts`: renderer without MSAA when `light`, the dynamic import,
  `lighting.update/render/setSize/setNight`, `api.lighting`, `stats().light`.
- Dependencies (ARCHITECTURE §12 pins, licences checked): `postprocessing@6.39.5` (Zlib), `n8ao@2.0.1` (ISC). n8ao has
  no typings: `src/render/lighting/n8ao.d.ts`.

## How to run and look

- My dev server: preview `accra-light` (:5176), config `tools/vite.light.config.ts` = project config with **HMR off**
  (the other sessions' edits otherwise reload the page mid-debug). Reload by hand after edits.
- `node tools/lightshots.mjs --out=light-wip --poses=ac-air,ref-oas-w --variants=0,1 [--sun=az,el] [--sheet]`:
  the authored-street poses with `light=0` and `light=1` (a variant can carry URL params: `"1&qset=ao:0"`).
- In the page (dev): `window.THREE`, `window.__accra.lighting` (`look`, `apply()`, `setSunAngles()`, `sun.shadow`,
  `post.ao.configuration`, `post.grade.set()`).

## Findings

- The M0 sun (azimuth 215°, elevation 38°) is exactly behind the `ac-air` pose (heading 35°): all shadows fall
  behind their buildings there. Use cross-light poses to judge shadows.
- With the M0 balance, a shadow removed only a third of the light (sky env ~0.14, hemisphere ~0.05, sun ~0.1 radiance
  on albedo 0.2 ground): rebalanced to sun x3.5, hemisphere x0.5, exposure 0.62 (`index.ts` `DAY`).
- The terrain uses 16 texture units; the shadow atlas makes 17: `capabilities.maxTextures` raised to the combined limit.
  Its fragment stage is at ~14 of 16 samplers when lit (terrain session's count): tell that session before adding any
  texture the terrain material would sample (e.g. cloud shadows or sky irradiance in M2).
- Pre-existing, not lighting: some far authored buildings show a red/yellow speckle (also with `light=0`).

## Coordination

- Shared checkout with "Buildings task quality and scope" (M5 authored buildings; committed 42f55c6 by path, leaves my
  hunks unstaged) and "Terrain work completion". Same rules as their logs: never `git add -A`/stash/reset; stage by
  path; build a temporary index for mixed files. The Buildings session offered a hook in `heroMaterial.ts` for probes
  (`#ifdef HERO_PROBE` in its `lights_fragment_maps` replacement).
- 8 Oct: a third session, "Roads upgrade and city tools" (dev server :5177), owns roads.ts, roadMaterial.ts, labels,
  menu, toolbox and new src/roads/*; its footbridge/interchange meshes are `struct_*` (added to CASTERS, 4b6d25a).
- My files: `src/render/lighting/*` (index, sunShadow, post, probes, nightLights, ssr, n8ao.d.ts), `tools/lightshots.mjs`,
  `tools/lightprof.mjs`, `tools/vite.light.config.ts`, this log, `docs/screens/light-*`, `docs/perf/2026-10-08-LIGHT*`;
  hunks in `src/main.ts`, `src/core/quality.ts`, `src/render/sky.ts`, `package.json`, `package-lock.json`,
  `.claude/launch.json`, `docs/PROGRESS.md`, `docs/ARCHITECTURE.md`.

## Log

**8 Oct 2026**
- Read PLAN/ARCHITECTURE/BRIEF and both work logs; told the Buildings session my plan and files.
- Installed postprocessing and n8ao; wrote the lighting module, quality knobs, main wiring, lightshots tool.
- First shots showed no shadows: found the sun-behind-camera pose and the fill balance (above). Shadows confirmed by a
  probe (plain box on a plane) and an atlas overlay.
- Perf hunt (tools/lightprof.mjs: interleaved rounds, uncapped; the WebGL timers and gl.finish timings are useless on
  this machine): frames were GPU back-pressured, not fill-bound. N8AO's transparency auto-detection re-rendered the
  scene twice (assigning `transparencyAware = false` is a no-op when already false: set `autoDetectTransparency`);
  MSAA's depth resolve for the AO cost ~3 ms → FXAA; bloom only at night; AO off above 600 m.
- Staggered cascades (beginFrame / scissored clear / face→cascade mapping / `needsUpdate` setter as the end-of-pass
  hook); small casters only in cascades 0-1 via `onCascade`.
- Reflection probe (probes.ts): far plane had to reach the 70 km sky dome; then sky-only pass + city to 3 km.
- Found and fixed: pmndrs turns `autoClear` off and its ClearPass leaves stencil → drain masks accumulated and cut the
  terrain and roads (sea showing through in streaks) after camera motion. `clearPass.stencil = true`.
- Night light pools (nightLights.ts) from always-lit ground-floor glass; SSR (ssr.ts) with the glass alpha marker; the
  grade blends with SRC so alpha never leaks into it.
- Bench (High, m5): off 150 fps / p50 6.0 / p99 12.6; on 95 fps / p50 10.9 / p99 20.0, 3 frames > 33 ms both.

**24 Oct 2026: Ultra's AO at street level** (a side session of the street-lights session, which found it measuring
the bus shelters)
- Cause: N8AO on Ultra (`ao: 2`) runs at full resolution in its High mode, 64 hemisphere taps a pixel, each a projected
  depth fetch: 236 M scattered fetches a frame at 2560x1440. High (`ao: 1`) is half resolution with 16 taps, a
  sixteenth of that. The cost follows pixels x taps. Not the radius: a fixed 0.5 m radius was slower at a facade 0.6 m
  ahead (more taps land on screen; off-screen taps are skipped), and a cap on the projected radius (a patched program,
  tested in the page only) helped only inside the shelter at full res (+24 -> +9.4 ms) and nothing at half res.
- Tool: `tools/aoprof.mjs` (N8AO switched live in one page, interleaved rounds, street poses plus a `wall` pose made by
  walking up to a facade, `bench` and `air`; `--shots=` frozen screenshots per variant, the reference twice so the
  sky's frame-to-frame change can be masked out). Dev server :5176 (accra-light).
- Measured uncapped in Playwright at 2560x1440, Ultra, load average 4 to 19 (other sessions, and Kobina's Brave on
  :5173). AO's cost over none, median of 5 rounds x 240 frames (wall and the full32/full16 columns: 3 rounds):

  | pose | full 64 (now) | full 32 | full 16 | half 64 | half 32 | half 16 (High's) |
  |---|---|---|---|---|---|---|
  | inside a shelter (-1918.6, -8625) | +24.0 | +13.5 | +7.4 | +3.7 | +2.4 | +1.6 |
  | Ring Road, eye level | +17.0 | +7.5 | +3.8 | +3.2 | +3.8 | +3.6 |
  | signalled junction (jn-a) | +12.7 | | | +1.8 | +0.7 | +1.0 |
  | mausoleum walk | +10.9 | | | +2.9 | +2.5 | +2.1 |
  | facade 0.6 m ahead (4710.9, -1061.1, h 55) | +9.8 | +8.1 | +3.1 | +1.2 | +0.8 | +0.0 |
  | 150 m (the bench's height: AO at full strength there) | +8.0 | | | +2.9 | | +1.9 |
  | 600 m | 0 | | | 0 | | 0 |

- Page per value, A B C A B C, through `qset` (the game's own config): mausoleum 25.1 / 26.1 ms (`ao:2`) -> 18.8 / 17.6
  (`ao:1`, 64 taps) against High's 16.6 / 16.6; shelter 37.3 / 37.8 -> 16.7 / 16.6 against 15.2 / 14.8.
- Bench, Ultra, one build, A B A B: `ao:2` p50 23.5 / 23.3, p99 61.6 / 54.7, frames over 50 ms 166 / 130; `ao:1` with
  64 taps p50 18.5 / 18.6, p99 43.0 / 45.0, over 50 ms 25 / 24 (`docs/perf/2026-10-24-aoultr{a,b}-ultra-ao-{1,2}.json`).
  Gate fails either way (14 / 16.7 / 33.3): Ultra at street level with no AO at all is 12.5 to 19 ms here.
- Look, frozen scene, same poses: half 64 against full 64 differs by 0.03 to 0.68 /255 on average, p99 1 to 7 /255.
  Where it differs: silhouettes near the camera (full res draws a crisp 1-2 px dark line along the shelter's beams,
  half res a softer broken band, as High has today) and foliage (slightly softer). Half 16 is visibly blotchy on the
  shelter's back panel; half 64 is as clean as full 64. Sheets in the side-session notes folder, not in git.
- Done: `Quality.aoSamples` (16 Low/Medium/High, 64 Ultra: nothing changes yet), N8AO's mode and taps from it in
  `post.ts`, passed from `index.ts`. Proposed, waiting on Kobina: Ultra `ao: 2` -> `ao: 1` (half resolution, 64 taps).
- Open: N8AO's targets are not registered with `memory.add` (about 74 MB at full res and 41 MB at half at 2560x1440,
  estimated from the sizes and formats); N8AO allocates a few vectors a frame in `render()`; on a Retina screen with
  Ultra's `pixelRatioCap: 2` the drawing buffer is four times the bench's, so full res would cost four times as much.
