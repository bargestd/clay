---
paths:
  - "src/render/**"
  - "src/sky/**"
  - "src/roads/**"
  - "src/hero/**"
  - "blender/**"
---

# GPU-side game code and content

This file decides what the GPU draws: shaders, materials, passes, textures, meshes or the content that becomes them.
Before changing it, load `perf-gate`, then `perf-gpu` (and `perf-world` for models, placements, LOD and anything
placed many times).

- Most of this game's frame is pixels. For anything new, count the pixels it shades, the passes, and the texture
  fetches per pixel before writing it.
- One draw per archetype or per chunk, one material per look, no shader compiled in flight, no render target
  created in the frame loop, no read-back.
- Detail has a range and a cheaper stand-in beyond it; the swap is the dithered fade.
- Vendored libraries (`src/sky/vendor`, `src/render/gpuocean/vendor`) are Kobina's own projects copied in: change
  them only at marked seams, and measure with their own profilers (`tools/skyprof.mjs`, `tools/waterprof.mjs`).
- Measure before and after (`perf-measure`) and end with the report from `perf-gate`.
