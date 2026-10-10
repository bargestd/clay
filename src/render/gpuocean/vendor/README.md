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
for f in atmosphere wave_common wave_field ocean foam filmfoam; do diff "$S/shaders/$f.wgsl" "src/render/gpuocean/vendor/shaders/$f.wgsl"; done
```

| File | Edited | What |
|---|---|---|
| `gpu.js`, `noise.js`, `waveField.js`, `clouds.js` | no | half floats, the wave noise and foam plates, the scrolled wave fields, the cloud deck's uniforms |
| `shaders/wave_field.wgsl`, `foam.wgsl`, `filmfoam.wgsl` | no | |
| `chain.js` | 1 line | `SLOPE` 0.15 → 0.06, the game's beach above the waterline |
| `foam.js` | `bind()` | takes extra bind group entries (the sea bed the terrain function now reads) |
| `ocean.js` | bindings, `update()` | bindings 13, 14, 16 (sea bed, host uniforms); the layers' scrolls absorb the floating origin; each gravity layer's slope variance in its unused `scroll.z`; the coast table's valid stretch in the unused `padC` / `qPad1` |
| `shaders/wave_common.wgsl` | `coastSDF`, `terrainHeight` | read the game's coast field and heightmaps (`accraSea`) instead of the baked 768 m SDF; `AccraUniforms`; `accraInland` |
| `shaders/atmosphere.wgsl` | 1 line | cloud shadows take the floating origin |
| `shaders/ocean.wgsl` | see below | |

`ocean.wgsl`:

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

Not copied: `main.js` (its frame loop is `../host.ts`), `coast.js` (the authored coastline; `../accraCoast.ts` traces
the game's), `camera.js`, `mat4.js`, `ui.js`, `sky.js` + `shaders/sky.wgsl`, `gputimer.js`, `debug.js`. The three
foam plates are in `public/water/`.

Not from gpuocean: the `.d.ts` files (the project is strict TypeScript without `allowJs`).
