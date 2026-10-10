# Vendored: my-sky

Kobina's volumetric sky library, copied with `cp` from `~/WebstormProjects/flight-sim/my-sky/lib` (flight-sim commit
`b0eeae3`, 20 Aug 2026, clean tree) on 10 Oct 2026. **The `.js` files here are byte-identical to the originals: do not
edit them.** Fix things upstream and copy again; host-side changes belong in `../volumetricSky.ts`.

Check or refresh the copy:

```bash
S=~/WebstormProjects/flight-sim/my-sky/lib
for f in SkySystem.js math.js quality.js sun.js AdaptiveScale.js presets.js shaders/{index,common,noise,atmosphere,clouds,post}.js; do
  cmp "$S/$f" "src/sky/vendor/$f"        # or: cp "$S/$f" "src/sky/vendor/$f"
done
```

| Copied | What it is |
|---|---|
| `SkySystem.js` | the engine: render graph, noise bakery, state, per-frame uniforms |
| `presets.js` | the 8 authored looks |
| `quality.js`, `AdaptiveScale.js`, `math.js`, `sun.js` | march tiers, the (unused here) resolution governor, helpers |
| `shaders/*.js` | GLSL: atmosphere LUTs, cloud march and temporal resolve, god rays, composite |

Not copied: `index.js` (it re-exports the demo chrome), `panel/`, `cameraControls.js` (the standalone preview's UI) and
the tests (vitest is not in this project).

Not from my-sky: `SkySystem.d.ts`, `presets.d.ts` and `quality.d.ts`, type declarations for the three modules the host
imports (the library is plain JavaScript; this project is strict TypeScript without `allowJs`).

The library's own sun model (`sun.js`, equinox at a latitude) is not used: the host writes its sun into
`state.sun.elevation / azimuth` so one sun lights the city and the sky.

The host adds its own march tier to `quality.js`'s `QUALITY` table at run time (a copy of a library tier with
`bloomLevels: 0`) and scissors the library's render targets from outside; neither changes a file here.
