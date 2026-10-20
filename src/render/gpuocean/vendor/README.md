# Vendored: gpuocean

Kobina's WebGPU ocean, copied from `~/WebstormProjects/gpuocean` (commit `67f28af`) on 10 Oct 2026. The game runs this
code as it is, on its own WebGPU device next to the WebGL city (`../host.ts`), and composites its frame into the scene
(`../composite.ts`).

**Unlike `src/sky/vendor`, these files are not byte-identical to the originals.** gpuocean is a renderer for one
authored cove with its own sky, land and tonemap; the game needs it to read Accra's coast, hand over linear radiance,
and not shade water nobody can see. Those seams could not be made from the host alone. Every edit is marked `ACCRA` and
says what gpuocean had there:

```bash
grep -rn ACCRA src/render/gpuocean/vendor            # the edits
S=~/WebstormProjects/gpuocean                         # what changed against the originals
for f in gpu noise waveField foam chain clouds ocean; do diff "$S/src/$f.js" "src/render/gpuocean/vendor/$f.js"; done
diff <(sed -n 232,333p "$S/src/ui.js") <(sed -n 4,105p src/render/gpuocean/vendor/presets.js)   # (ui.js as of 10 Oct 2026)
for f in atmosphere wave_common wave_field ocean foam filmfoam; do diff "$S/shaders/$f.wgsl" "src/render/gpuocean/vendor/shaders/$f.wgsl"; done
```

| File | Edited | What |
|---|---|---|
| `gpu.js`, `noise.js`, `waveField.js`, `clouds.js` | no | half floats, the wave noise and foam plates, the scrolled wave fields, the cloud deck's uniforms |
| `shaders/wave_field.wgsl`, `foam.wgsl`, `filmfoam.wgsl` | no | |
| `chain.js` | `SLOPE`, `cols` | `SLOPE` 0.15 → 0.06, the game's beach above the waterline; the number of columns simulated is a field (`cols`), so the host can leave the island's 96 out |
| `presets.js` | cut out | the `PRESETS` table of `src/ui.js`, lines unchanged, exported (the river, lake and lagoon looks of the inland water) |
| `spec.js` | cut out | the `SPEC` table of `src/ui.js` (its panel's groups and controls; lines 21-230 of the working tree on 15 Oct 2026), lines unchanged but three controls added (the wind speed, first of the waves, with a `hint`; a group of its own, `edge`, with the inland water's edge offset, marked `inland` so the sea's Properties leave it out; and `godRays` in its underwater group after its caustics, 20 Oct 2026, the strength of the god rays the game draws under the water in `../composite.ts`, 0 none: gpuocean itself does not read it), exported: the editor's Sea and Inland water rows make their fields from its water groups (`src/editor/panels/sea.tsx`, `waterBodies.tsx`) |
| `foam.js` | `bind()` | takes extra bind group entries (the sea bed the terrain function now reads) |
| `ocean.js` | bindings, `update()`, pipelines | bindings 13, 14, 16, 17, 18 (sea bed, host uniforms, water level, sheltered water); the layers' scrolls absorb the floating origin; each gravity layer's slope variance in its unused `scroll.z`; the coast table's valid stretch in the unused `padC` / `qPad1`; with `opts.auxFormat`, `envGridPipeline` and `envRibbonPipeline` (the surface with a second target, `fs_env`); the water's clock (its `time`, the layers' and ripples' phases) runs at `params.windSpeed` (1 when absent), the foam's life in real seconds |
| `shaders/wave_common.wgsl` | `coastSDF`, `terrainHeight` | read the game's coast field and heightmaps (`accraSea`) instead of the baked 768 m SDF; `AccraUniforms`; `accraInland`; for inland water `accraPond` and `accraLevel`; `accraCalm`; `accra.shore.z` (the inland edge offset) |
| `shaders/atmosphere.wgsl` | 1 line | cloud shadows take the floating origin |
| `shaders/ocean.wgsl` | see below | |

`ocean.wgsl`:

- **Inland water's solid edge** (18 Oct 2026): for inland water (`accra.levelRect.w`) the coverage is a step on the
  shore field, `accra.shore.z` m (the edge offset) inside the game's own water edge, smoothed over a pixel, in place of
  the thin column's fade, and no sand of gpuocean's own is drawn where it thins. The sea is as it was.
- **The editor's reflection switches** (17 Oct 2026): `accra.frame.z` scales the sky's reflection and `.w` the sun's
  glitter (`mix(water, skyR, fresnel * z) + spec * w`; 1 and 1 are gpuocean's own).
- **A second target for the game's reflection of its surroundings** (17 Oct 2026): gpuocean's `fs` is now `fsMain`,
  returning `AccraOut` (its colour, and the surface's normal x, z, unresolved roughness and share not under foam,
  premultiplied by that share). The entry `fs` returns its colour, as before; `fs_env` returns both, for the host's
  pipelines with two targets (`../composite.ts` envSea marches the reflected ray across the scene with them).
- **Output.** `fs` ends in premultiplied linear radiance with the water's coverage in alpha. gpuocean's own aerial
  perspective, submerged-view murk, tonemap and gamma, and its blend to its own dry sand, are gone from the end of it:
  the haze, exposure and grade are the game's, and so is the beach.
- **Sky.** The reflection takes the game's sky (`accraSky`) when the host supplies it; gpuocean's Preetham sky and
  cloud deck are still there behind `accra.skyTop.w`.
- **Shore.** The grid ends at the film's junction only along the stretch that has a film and a ribbon (`accra.film`);
  the mainland ribbon is cut outside the host's coast table.
- **Cost, same picture.** Inland and too-deep vertices go behind the far plane; wave layers and ripples that the
  footprint attenuation has reduced to zero are not fetched; nor are the foam plates without foam, the film's foam off
  the ribbon, the foam buffer outside its window, the caustic web without focus, or the sea bed under a column that
  lets nothing through. `textureSample` became `textureSampleLevel(…, 0)` on the single-mip wave fields to allow it.
- **The far sea (not the same picture, on purpose).** The footprint is taken per layer along its travel direction
  rather than once for all, so the layers go out one after another instead of at one distance; what they leave is kept
  as slope variance (`NormalSample.lost`) and widens the glitter and roughens the Fresnel term; the whitecaps thin out
  with the share of the breaking measure still rendered and leave their mean. Where nothing is filtered out, all of it
  reduces to gpuocean's own expressions.

- **Leaving early.** `fs` returns at its first lines for grid fragments over ground that stands clear of the water
  (their coverage was zero at the end). For that it takes its screen-space derivatives first and hands them to
  `surfaceNormal`, and the submerged view's one `textureSample` became `textureSampleLevel`.
- **Inland water.** The same shaders draw the lagoons, the reservoir and the rivers for a second instance
  (`../scenes.ts`). `VSOut.lvl` is the height of the water's surface: everything still takes the surface to be at
  y = 0, the level is added where a position leaves for the screen and taken off the camera where a fragment looks
  back at it. The bed's albedo is the host's (`accra.bedColor`; gpuocean's sand for the sea).
- **Sheltered sea.** `VSOut.calm` (from `accraCalm`): where the sea is a lagoon or a basin it keeps a share of the
  waves, does not break, and takes the host's turbidity, chlorophyll and bed colour in place of the look's.

Not copied: `main.js` (its frame loop is `../host.ts`), `coast.js` (the authored coastline; `../accraCoast.ts` traces
the game's), `camera.js`, `mat4.js`, `ui.js` (but for its presets, above), `sky.js` + `shaders/sky.wgsl`, `gputimer.js`, `debug.js`. The three
foam plates are in `public/water/`.

Not from gpuocean: the `.d.ts` files (the project is strict TypeScript without `allowJs`). They declare only what the host
uses; for the god rays (20 Oct 2026) that is also `Ocean.time` (its clock) and the capillary noise's `channels.height`
(its heights, which `../composite.ts` turns into the same ripple field on the game's side).
