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
