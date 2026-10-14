# Reuse: archetypes, placements and caches

How things that appear many times are made once, placed in a few bytes and drawn in one call. The existing example
is street furniture: `src/render/props.ts` (one `InstancedMesh` per model, rebuilt when the set of near road chunks
changes) with placements from `pipeline/` (roads.py furniture).

Contents: the archetype table, a placement record, where placements come from, drawing them, the model cache,
kits of parts, what to cache and where, a worked example.

## The archetype table

One table for a family of things, built once at load, indexed by a small integer the pipeline and the generators
both know (as `PROP` in `props.ts` mirrors roads.py).

| Per archetype | Notes |
|---|---|
| id (`u8` or `u16`) | dense, assigned in one place, shared with the pipeline |
| geometry per rung | built once (procedurally at load or in a worker, or loaded from a glTF); never per placement |
| bounding radius and height | for culling and for choosing the rung by size on screen |
| material family and texture-array layers | from the shared set, not its own |
| variation it accepts | which per-instance fields mean something: tint, scale range, lit at night |
| switch sizes | the projected size at which each rung takes over |

Everything about an archetype that is the same for all its instances lives here and nowhere else.

## A placement record

Fixed size, a multiple of 4 bytes, the same layout in the pack, in Rust and in the instance buffer:

| Field | Type | Meaning |
|---|---|---|
| x, y, z | 3 x `i16` | position relative to the chunk origin, at 1.5 cm in a 500 m chunk (z from the terrain where it is not stored) |
| yaw | `u16` | 65,536 = a full turn |
| archetype | `u8` or `u16` | index into the table |
| scale | `u8` | 0.5 to 2.0 in 256 steps, or unused |
| variant | `u8` | tint index, texture layer, or a seed |
| flags | `u8` | bits: lit, casts shadow, authored |

Twelve bytes. A chunk with 2,000 placements is 24 KB before compression, and compresses well when sorted by
archetype then by Morton order of position (similar bytes next to each other).

The shader builds the instance matrix from position, yaw and scale. Sixteen floats (64 bytes) per instance is five
times the bandwidth for the same picture.

## Where placements come from

In order of preference:

1. **A rule evaluated from a seed.** "Lamps every 35 m along roads of class 2 and above, alternate sides, offset by
   the way's hash." Nothing is stored but the rule and the data it reads (the road axes already in the pack). The
   same seed gives the same lamps on every machine. Evaluate it in the pipeline (preferred: then the run time only
   reads placements) or in the worker job.
2. **Pipeline output from real data**: OSM-mapped objects, surveyed positions, results of city-wide analysis. Stored
   as placement records in the pack section for that chunk.
3. **Authored by hand**: the hero specs, city edits. Few, and merged with the others so the run time sees one list.

Never a placement decided on the main thread, and never one decided per frame.

## Drawing them

- One `InstancedMesh` per archetype per rung, with capacity from the preset's cap for that family. The live set is
  the placements of the chunks in range, written into the instance attributes when the set of chunks changes, not
  every frame.
- When the set changes, rewrite ranges (`addUpdateRange`), reusing the buffers. If a rewrite takes more than a
  fraction of a millisecond, do it in a worker and transfer the filled buffer, or spread it across frames by chunk.
- One instanced mesh covering the whole loaded area is culled as one object, so it always draws everything. Either
  keep one per region of chunks (so the frustum culls whole regions), or have the per-frame Rust pass write only
  the instances that are in view and big enough (`perf-rust-wasm`, the boundary reference). Choose by measuring: a
  few thousand small instances are cheaper to draw than to cull.
- Per-instance variation is read in the vertex shader from the packed fields. No material per variant.
- Night lighting on instanced things is an emissive mask in the model (`aGlow` in the props) driven by a uniform,
  with any phase or colour per instance: no CPU work per lamp, per frame.

## The model cache

Models made by code are parametric: a pole of some height, a window of some width, a balcony of some depth.

```
key = archetype << 20 | quantise(param_a) << 10 | quantise(param_b)
```

- **Quantise before keying.** Round each parameter to a step the eye cannot see (5 cm on a pole, a module on a
  window). Hundreds of near-identical models collapse into a handful.
- **Bound the parameter space.** If a parameter can take any value, the cache is unbounded: snap it to a short
  list, or make it a per-instance scale the shader applies to one unit model.
- **Build on first use, off the frame.** In the worker with the chunk job, or at load for the common set. A cache
  miss on the main thread during flight is a hitch.
- **The cache holds geometry handles and counts users.** When the last chunk using a model leaves, the model is
  freed, or kept on an LRU list up to a memory cap.
- Prefer one unit model stretched by per-instance scale over many cached sizes, wherever the proportions allow.
  A cache is the second-best form of reuse; not needing one is the best.

## Kits of parts

A building's detail is mostly repetition: the same window in every bay of every floor.

- The generator emits, per building, the **unique shell** (walls from the footprint, the roof) into the chunk's
  merged mesh, and a **list of part placements** (window, sill, mullion, balcony, rail, unit, tank) in the placement
  format above.
- Parts are archetypes shared by the whole city, drawn instanced, within `heroDetailR` or `lod0Radius` only. Beyond
  that the shell's shader draws the rhythm, which is already how the authored buildings fall back.
- The part list for a facade is laid out by arithmetic along its runs (module, count, offset), so it can be written
  as a few numbers per run and expanded in the worker or even in the vertex shader, instead of one record per
  window.
- A part that appears fewer than a few dozen times in view is not worth its own draw: merge it into the shell.
  Instancing has a floor; measure the draw count both ways at a dense street.

## What to cache, and where

| Result | Lives | Key | Bound |
|---|---|---|---|
| Decisions needing the whole city | the pack | feature id | the pack format |
| Packs | the browser's HTTP cache, and decoded in an LRU in each worker (`gen.worker.ts`) | file name and data version | a few packs a worker |
| Archetype geometry, materials, textures | main thread, for the session | archetype id | the table's size |
| Parametric models | the model cache | quantised parameters | LRU with a memory cap |
| Chunk meshes | the GPU, while the chunk is in range | chunk, layer, rung | the streaming radius and hysteresis |
| Per-frame derived values (frustum planes, camera-relative origin, sun vector) | one place, computed once per frame, read by every system | the frame | one |
| Anything cheap to recompute | nowhere | | |

Two rules for every cache: a bound, so it cannot grow for the length of a session; and, for anything that outlives
a page load, a version in the key (the data version, and a generator version, which the architecture calls
`GEN_VERSION` and the code does not have yet) so a stale entry cannot survive a change to the generator.

## A worked example: street trees

Asked for: trees along the streets and in compounds, everywhere.

- **Archetypes**: 6 species x 3 rungs (full mesh of about 800 triangles, a 60-triangle cross-plane, a pixel-sized
  blob baked into the ground colour beyond that). 18 geometries, one material, one texture-array.
- **Placements**: by rule in the pipeline from land cover, plots and road axes; 12 bytes each; per chunk, sorted.
  A million trees city-wide is 12 MB raw across all packs, loaded by chunk.
- **Drawing**: instanced per species per rung, per region. Variation from the seed: yaw, scale, tint, sway phase.
  Wind in the vertex shader from the phase.
- **Rungs**: full mesh within `lod0Radius` and only below `roadMaxAgl`; cross-planes to the streaming radius; the
  baked blob beyond. Dithered swaps.
- **Shadows**: the cross-plane rung casts, in the nearest two cascades.
- **Caps**: full-mesh instances capped per preset; Low draws cross-planes only, and fewer of them (density knob).
- **Cost when off**: the `Quality` field at 0 loads no tree sections, creates no meshes and adds no draw.
- **Counts to report**: triangles and draws at the leafiest street on each preset, bytes added to the packs,
  milliseconds per chunk in the worker, and the frame before and after.
