# three.js r186 → r187: what it would give us, and how to upgrade

8 Nov 2026. Research only: nothing changed in the game, nothing installed in the checkout. The r187 package was
unpacked in a scratch folder to diff it against our `node_modules/three` (0.186.1).

## What r187 is

- Released 30 Oct 2026 (npm `three@0.187.0`). We are on 0.186.1 (24 Sep).
- The changelog (github.com/mrdoob/three.js/releases/tag/r187) is about 670 lines. Its speed work is nearly all in
  `WebGPURenderer` and TSL:
  - `compileAsync()` compiles pipelines in parallel. One measurement: WebGPU precompile went from 1,400 ms to 228 ms
    median in a 48-tree scene.
  - cache-key allocations and bind-group rebuilds removed;
  - consecutive `BatchedMesh` draws merged;
  - `ArrayCamera` culled per sub-camera;
  - meshlet and visibility-buffer drawing pipelines;
  - faster node builds.
- **None of that runs in our game.** One `THREE.WebGLRenderer` (`src/main.ts:216`) draws everything. The water's
  WebGPU device is our own code (gpuocean), not three's renderer.
- Independent measurements: no WebGL frame-time gain reported anywhere.
  - Sirocco moved a WebGLRenderer exhibit to r187 and saw no difference beyond capture-to-capture noise; it
    did not time frames.
  - copenhagen-twin's WebGPU five-scene benchmark: 44.9 → 45.9 fps mean, called inconclusive by its author, with
    one r187 run below 30 fps.

## What reaches our renderer

| Change | Where it costs or saves | For us |
|---|---|---|
| PMREM made of cube render targets, not the CubeUV atlas (#34585) | GPU, per pixel | Each env lookup becomes one hardware `textureLod` on a cube. In r186 it is up to two `bilinearCubeUV` taps (face pick, UV maths, a 2D fetch each). Every MeshStandard/Physical pixel with an env map makes two lookups (irradiance + radiance), clearcoat one more, and our `probeCity` repeats it for the city probe. **The one real saving.** |
| Same | memory | A 256 PMREM: atlas 768×1024 RGBA16F = 6.3 MB; cube 6×256² with mips = 4.2 MB (arithmetic, not measured) |
| Same | the probe capture's prefilter, the sky env on a palette change | Direction unknown: `probes.timing.pmremMs` measures it |
| Program variants remembered (`getProgramVariant`) | CPU, when one material is drawn to the canvas and to a render target in one frame | r186 rebuilds the program's parameters and key at each switch. Our frame draws into the post chain's targets throughout, so probably not hit; unverified |
| Normalized attribute access, tangents once per vertex, tree-shaking | load time, download | small |
| `setProgram` now counts light-probe grids with a `for…of` on every draw | CPU, per draw | an empty array for us; negligible |

**Estimate (not a measurement):** about 0 on the CPU frame. On the GPU, the cube PMREM saves roughly 40 ALU ops and
one fetch per lookup. 1080p with overdraw ~1.5 and ~2.5 lookups a fragment is ~7.5 M lookups. That is about 0.1 ms
a frame on this M3 Pro (~7 TFLOPS) and a few tenths on an Iris Xe class laptop. Against High's measured 10.9 ms
(8 Oct), it does not move the gate.

**The case for upgrading is correctness, not speed:**

- the reversed-depth fixes: polygon offset #34606, PCF shadow bias #34892, depth function mapping #35264, log
  depth ignored under reverse-Z #35276;
- `setMRTBlending` cache reset #34990;
- `material.precision` no longer leaks into other materials #34818;
- better PMREM quality;
- staying close to upstream.

## What breaks for us

1. **CubeUV is gone, and it fails silently.** `ENVMAP_TYPE_CUBE_UV` is no longer defined (it is
   `ENVMAP_TYPE_PMREM`), `cube_uv_reflection_fragment` and `CubeUVReflectionMapping` are removed, and a PMREM
   texture is a cube. Our code written against the atlas:
   - `src/render/surfaces.ts`: `setCityProbe` (derives CubeUV sizes from the atlas height) and `SURFACE_GLSL`'s
     `probeTap` / `probeCity` (`sampler2D uProbe`, `cubeUV_*`, `getFace`, `getUV`);
   - `src/npc/materials.ts:48` `PROBE_GLSL` (a slice of `SURFACE_GLSL`);
   - `src/render/materials.ts:439` facade glass, guarded by `ENVMAP_TYPE_CUBE_UV`;
   - `src/npc/vehicleLook.ts:347-371` car paint and clearcoat probe reflections, same guard.

   Nothing errors. The `#if` blocks compile out, and facade glass, cars and road surfaces quietly lose the city
   probe. An unported A/B would even look faster. The port is `samplerCube` +
   `textureLod(uProbe, dir, roughnessToMip(r))`, with `uProbeInfo.x` the cube's top LOD.
2. **The look changes.** three says PMREMs are better quality and "materials look slightly different". The
   minimum roughness goes 0.0525 → 0.045 (glass, car paint, the sea's and inland water's standard materials).
   Side-by-side shots at fixed poses before Kobina sees it.
3. **Chunks we patch that changed:**
   - `envmap_physical_pars_fragment` (above);
   - `lights_fragment_begin` (light-probe grid loop);
   - `lights_physical_fragment` (min roughness, diffuse roughness);
   - `lights_fragment_maps`;
   - `uv_vertex`.

   Our `.replace()` anchors are the `#include` lines, which all still exist. The text-anchored replaces I found
   (`shopGates`, `shelters`, `streetMaterial`, `npc/materials`) anchor on our own kit text, not on three's.
4. **`setViewport` / `setScissor` no longer scale by the pixel ratio when a render target is bound** (#34460).
   `src/sky/vendor/SkySystem.js:245` divides by `dpr` to undo the old scaling. No call in our copy passes a
   viewport today (latent), but under r187 the bands would shrink by `dpr`. It is Kobina's my-sky code: fix it there
   and copy it in with `cp`.
5. **Dependencies:**
   - `postprocessing` 6.39.5 allows three `< 0.187`, so it needs 6.39.6 (`< 0.188`);
   - `n8ao` 2.0.1 (`>= 0.137`) is fine;
   - `@types/three@0.187.0` exists.
6. **Not affected:**
   - the r177 removals (`ColorManagement.fromWorkingColorSpace` / `toWorkingColorSpace`, old chunk aliases): not
     used;
   - the `SunLight` add-on: docs and the WebGPU registration only;
   - the vendored editor three code: to typecheck.
7. **Reverse-Z.** `docs/worklog/depth-session.md`'s step 2 table was designed on r186's behaviour: the bias sign in
   `sunShadow.ts`, and "three flips the factor" for every `polygonOffset`. r187 changes both. Upgrade first, then
   recheck those rows, not the other way round.

## Plan

1. **Port the probe sampling to read both formats** (`#ifdef ENVMAP_TYPE_PMREM` … `#elif ENVMAP_TYPE_CUBE_UV`, and
   `setCityProbe` telling a cube from an atlas). It lands on r186 first, and shots prove the picture is unchanged.
   The version swap then becomes a dependency change only. The files belong to the lighting and looks sessions:
   coordinate.
2. **A dev-only check that every `onBeforeCompile` replace found its anchor**, so chunk drift fails loudly in this
   upgrade and the next. Not in the shipped build (`__EDITOR__`/dev flag), zero cost there.
3. **A second dev server with three aliased to r187**: a vite config in `tools/` that imports the root config (it
   stays an object) and sets `resolve.alias` for `three` to a scratch install of 0.187.0 + postprocessing 6.39.6, on
   its own port. Both servers serve the same tree with only three differing. Swapping `node_modules` under the
   shared checkout would break every other session's running server. A worktree would lose the tree's uncommitted
   work.
4. **Measure, interleaved, in the Browser pane** (no Playwright):
   - poses: `bench`, `street`, `air`, a facade-glass close-up, a car close-up;
   - alternate r186 and r187 servers, at least 3 rounds of 240 frames after `__accra.idle()`;
   - read `stats().cpuMs`, draws, triangles, programs, memory, `probes.timing.pmremMs`, `faceMs`;
   - take shots at the same poses for the look.

   The pane is capped, so the uncapped interval (where the GPU saving would show) cannot be taken here. Say so in
   the report rather than estimate it.
5. **Swap in the shared tree** at a time agreed with the other sessions, since every dev server restarts and vite
   re-optimises deps. One commit: `package.json`, the lock file, our own files only.
6. **After a week with no reports, delete the CubeUV branch** from step 1.

Rollback: revert the commit (package.json + lock).

```
Perf: three r187 (research, not built)
Scales with: per-pixel IBL lookups (screen pixels × overdraw), on every preset with an env map
Frame, before -> after: not measured
Draws / triangles / GPU MB / heap MB: not measured (PMREM memory 6.3 -> 4.2 MB per 256 map, arithmetic)
Bench flight: not run (Playwright is off limits; the pane is capped)
Not measured: everything above; the GPU figure (~0.1 ms on M3 Pro, a few tenths on Iris Xe) is an estimate
```
