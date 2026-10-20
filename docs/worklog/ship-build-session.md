# Ship build session: the editor out of the game that ships

Started 20 Oct 2026 on Kobina's request: keep the editor out of production builds, keep the game's own runtime working
(resume, drawn-road materials), and check the built bundle has no editor chunk.

## What changed

| Part | Where | Notes |
|---|---|---|
| Flag | `vite.config.ts` (`editorFlag` plugin), `src/buildFlags.d.ts` | `__EDITOR__` is true on the dev server and in `npm run build:editor`, false in `npm run build` (so in `npm run deploy`). A plugin and not a config callback: every `tools/vite.*.config.ts` does `mergeConfig(base, ...)` on the root config, which a callback would break (checked: `tools/vite.editor/water/sky.config.ts` resolve with it true) |
| Boot | `src/main.ts` | `import('./editor/boot')` and `readResume()` sit behind `__EDITOR__`; the T key already did nothing without `api.editor` |
| Script | `package.json` | `build:editor`: the old build, editor included (`EDITOR=1`) |

The shared code under `src/editor` the game itself imports stays where it is: the vendored road meshers
(`vendor/roads`), the sculpt maths, assets, sound catalogue and bridges (`vendor/sculptor/math`, `modules/*`), and
`roadIndex.ts`. Workers and renderers import it directly; it is game runtime by use, whatever the folder. Moving it
would have touched files other sessions have uncommitted edits in, and is not needed for the bundle.

## Checked

Builds into the scratchpad without `public/`, compared by the source maps' module lists:

| Build | Files (no maps) | JS bytes | CSS bytes | `boot-*.js` |
|---|---|---|---|---|
| Before (HEAD tree as it was) | 87 | 5,318,569 | 64,151 | yes |
| `build:editor` after | 87 | 5,318,569 | 64,151 | yes (identical to before) |
| `build` after | 67 | 3,923,943 | 6,814 | no |

- 207 modules leave the shipping build: all of `src/editor` but the shared code above, the sculptor UI and state,
  React, react-dom, zustand and lucide-react, the editor's two workers, the search worker and what only it reached
  (`src/hero/names.gen.ts`, `src/fuel/names.ts`), and the editor's water panels' `gpuocean/vendor/spec.js`.
  No module is new.
- The drawn-road materials (`roadMaterials`, `propGeometry`) are still in the shipping build as their own chunks.
- Served the shipping build (`npm run preview`): the city streams and draws, HUD and labels show, no console errors,
  no editor file is requested, `accra.editor` is undefined, T does nothing.

## The bar at the bottom: dev mode only

While flying, the bar at the bottom of the screen is the editor's status bar (`src/editor/vendor/sculptor/ui/
StatusBar.tsx`, `src/editor/ui/GameStatus.tsx`, `SearchBox.tsx`): Fly-to search, the fps readout, the sound switch,
the quality preset and the Edit button. With the editor out, the shipping build has none of them, and that is as
Kobina wants it (20 Oct 2026: "All those things are for dev mode"). No play-mode bar is to be built.

## Perf

```
Perf: editor out of the shipping build
Scales with: nothing per frame added; removes a lazy chunk and its boot after the city is flyable
Frame, before -> after: not measured (bench not run: the change adds no frame work; what the editor's idle hooks cost
  while flying is not measured)
Download (JS + CSS, uncompressed): 5.38 MB -> 3.93 MB (-1.45 MB); 87 -> 67 files
Per preset: the same on all four (a build flag, not a Quality field: it is not a picture setting)
Bench flight: not run
Not measured: frame time with and without the idle editor, gzip sizes
```
