---
name: perf-world
description: >-
  How Accra Flight holds a whole city at GTA V quality without paying for a whole city: one of each model reused
  everywhere, cached model creation and compact placement, the LOD ladder, chunk streaming, culling, memory, and
  simulation tiers for traffic and pedestrians. Load it before adding or changing models, props, buildings,
  vegetation, vehicles, pedestrians, lights, landmarks, anything placed many times or that scales with the size of
  the city, anything in the streaming, generation or pipeline path, and whenever a feature's cost would grow with
  how much city is loaded.
---

# A whole city, the cost of a neighbourhood

GTA V draws a city on hardware far weaker than what it looks like it needs. It does that with a small number of
ideas applied without exception, and none of them is a clever shader:

1. **Nothing is made twice.** A model is defined once and placed many times.
2. **Nothing is shown at more detail than it can be seen at.** Every object has cheaper stand-ins, down to nothing.
3. **Nothing far away is simulated like something near.** A car three blocks off is a rule, not a physics body.
4. **Nothing is loaded that is not near, or about to be.** The world arrives around the player and leaves behind.
5. **Nothing is decided at run time that could be decided before.** The expensive thinking is in the tools.
6. **Everything has a cap.** Pools are fixed; when one is full, the least important thing goes.

This game already works this way in places (500 m chunks, workers, instanced props, the detail ranges). This skill
keeps every new thing inside the same six rules. The table of what GTA V does, why it works, and what each is here:
[references/gta-playbook.md](references/gta-playbook.md).

## 1. One of each

The unit of content is the **archetype**: a geometry (per LOD), a material and its textures, made once. Everything
in the world is a **placement**: an archetype id and a few bytes saying where and which variant.

- A new kind of thing (a tree species, a kiosk, a vehicle, a balcony, an air-conditioner) is added as an archetype
  and a placement list, never as unique geometry per occurrence.
- One `InstancedMesh` per archetype per LOD, as `src/render/props.ts` does for street furniture. Variation is in
  per-instance attributes (tint, wear, a texture-array layer, a seed the shader hashes): one model reads as fifty.
- **Buildings are kits of parts.** A facade is a wall plus repeated windows, mullions, sills, balconies, railings,
  units and tanks. The parts are archetypes placed along the facade's runs, not triangles regenerated per building.
  Unique geometry is only what is truly unique: the footprint's walls and the roof.
- **Model creation is cached** by what the model depends on. A parametric model (a pole of a given height, a
  window of a given module) is built once per distinct quantised parameter set and looked up after that, so 4.02 m
  and 4.04 m poles are one pole. Authored models (Blender, glTF) load once and are shared.
- **Textures and materials are shared across archetypes**: texture arrays and one material per surface family. A
  new model that brings its own material and texture set costs a draw call and memory for every such model.
- **Placements are not stored when they can be derived.** A seeded rule ("a lamp every 35 m on this road class,
  offset by the road's hash") is a few bytes of rule and regenerates identically every time; only authored or
  surveyed placements are data. Derived placements are computed in the pipeline or the worker, never on the main
  thread.

Layouts, cache keys and the worker side: [references/reuse-and-placement.md](references/reuse-and-placement.md).

## 2. The LOD ladder

Every kind of thing has every rung, decided when it is designed, not after it is slow.

| Rung | Buildings | Props, vegetation, vehicles | Lights |
|---|---|---|---|
| Near (`lod0Radius`, `heroDetailR`) | parts as geometry: reveals, mullions, rails | full model | emissive geometry, pool on the ground |
| Mid (to the streaming radius) | shell with the rhythm drawn by the shader | simplified model or cross-planes | sprite |
| Far | merged blocks | impostor, or nothing | a texel in the night texture |
| Ring (20 to 40 km) | the built-up carpet | nothing | glow in the haze |

- **Choose by size on screen**, not distance alone: a stadium and a kiosk at the same distance are different rungs.
  From the air, height above ground is part of it (`roadMaxAgl` drops road detail entirely).
- **The silhouette is the same on every rung.** The shell has the same massing as the detailed building, so the
  swap cannot be seen in outline. Low-poly stand-ins are built from the same data by the same generator.
- **Swap with the dithered fade** already in the materials (`streamFade`, `uFadeR`) and with hysteresis: a thing that
  just changed rung does not change back until the camera has moved meaningfully. No hard pops, no flicker at a
  boundary.
- **Each rung has its own triangle budget**, and far rungs are merged so their draw count does not grow with the
  number of objects.
- **Small things end before the radius does.** A prop under a couple of pixels is dropped in the instance loop.
- **Shadows use a rung lower** than the eye does, and the smallest things cast none.
- **Collision is its own representation**, simpler than any visual rung and identical on every preset.

## 3. Streaming

`src/stream/streaming.ts` owns it: 500 m chunks, a wanted set recomputed at 4 Hz from the camera and a prefetch
point along its velocity, priorities, cancellation of jobs no longer needed, an upload budget per frame, eviction
with hysteresis. Layers plug into it (`src/stream/layers.ts`).

- **A new streamed thing is a layer or part of an existing layer's job**, with its own radius field in `Quality`.
  It does not fetch, schedule or upload by itself: two loaders fight over the same frame.
- **Jobs are at most 50 ms** and cancellable. A layer that needs longer is split by chunk quarter or by rung.
- **Results arrive ready to draw**: merged, indexed, with bounds, in transferred buffers. The main thread wraps and
  uploads; it does not compute.
- **Uploads are budgeted** (`uploadMB`, `maxNewMeshesPerFrame`) and new content fades in, so arrival is never a
  hitch and never a pop.
- **Generation is deterministic and cheap enough to repeat.** Meshes are regenerated when a chunk returns, not
  stored; the compact packs are what is cached. Anything too slow to regenerate (over about a job's budget per
  chunk) is a sign it should be decided in the pipeline instead.
- **Prefetch by where the camera is going.** At 100 m/s the city must be ready 8 seconds ahead.
- **Not needed to fly means not loaded before flying.** The initial download is 10 MB on High and 6 on Low.

## 4. Decide it before run time

The pipeline (`pipeline/`, Python) runs once and has the whole city in front of it. Anything that needs city-wide
context or heavy geometry is settled there and shipped as a few bytes: building types and heights, palettes, plots
and walls, junction shapes, road surfaces, lane axes, furniture placement, signal sites, names.

- Before writing a run-time search, a neighbour query across chunks, or a classification, ask whether the pipeline
  can ship the answer as an id, a class byte or an index.
- Dense ids come from the pipeline, so run-time lookups are array indices, not hash maps of strings.
- Pack formats stay compact (delta-encoded int16 decimetres, class bytes, bit flags): a field added to a pack is
  multiplied by 900,000 buildings. Count the bytes and report the pack size before and after.
- Other sessions share the data: pack into a staging folder and copy changed files, never rebuild the live packs
  under a running session (see the graphics session's worklog for the commands).

## 5. Simulation in tiers

For traffic, pedestrians and anything else that moves on its own (M9; the signal system in `src/traffic` is the
first piece). The rule: **fidelity follows attention, and the total is capped.**

| Tier | Where | What runs | Drawn as |
|---|---|---|---|
| Full | near the camera, in view | lane following, gaps, signals, steering, at the simulation step | full model, shadow |
| Rails | further, or near but behind | position along the lane axis at a speed, signals only, every few steps | simplified model, no shadow |
| Flow | far | nothing per vehicle: density and speed per road segment | lights flowing along the road in the shader |
| None | beyond the loaded city | nothing | nothing |

- **Caps per preset** are `Quality` fields (the architecture's starting values: 150, 300, 600, 1,000 vehicles).
  The cap, not the road network, sets the cost.
- **Spawn and remove out of sight**: ahead of the camera beyond view or behind occluders, with hysteresis so the
  same car is not created and destroyed at a boundary. Density comes from the road class and the time of day.
- **Fixed capacity, fixed arrays.** Entities live in a Rust structure of arrays sized to the cap; promotion and
  demotion between tiers moves an index between ranges. Nothing is allocated while flying.
- **Neighbour queries through a grid** or, on a lane, through the ordered list of vehicles on that lane: the car
  ahead is the next entry, not a search.
- **Fixed simulation step, capped catch-up, interpolated drawing**, in a worker (`perf-rust-wasm`).
- **Staggered thinking**: decisions every N steps, a fraction of entities each step.
- **Lookups are tables**: `Signals.ahead(x, y, heading)` and lane axes shipped by the pipeline.
- **Animation is on the GPU**: wheels and walk cycles in the vertex shader from a per-instance phase, or baked
  vertex-animation textures for crowds. No skeleton evaluated per pedestrian on the CPU.
- **Gameplay tiers do not depend on the preset**; only the caps and the drawn detail do.

## 6. Caps and memory

- Every pool has a size from the preset and a rule for what goes when it is full (farthest, smallest on screen,
  oldest). "Unbounded but usually small" is how a ten-minute flight ends in a stall.
- GPU memory: 1.2 GB on High, 450 MB on Low. Register everything with `memory.add`; evict by distance with
  hysteresis; drop CPU copies after upload where nothing reads them.
- Storage per placed thing is constant and small (10 to 16 bytes); storage per archetype is paid once.
- Fly out and back: memory returns to where it was, or something leaks.

## Culling, in order

Cheapest test first, each on the survivors of the last:

1. loaded at all (streaming radius);
2. layer rules (altitude, preset);
3. chunk frustum (bounds from the worker);
4. distance and size on screen, per instance, in the instance loop;
5. behind walls. **This and the view test come from the core, unasked** (`docs/core/README.md`): whatever is added to the scene, at any depth, is boxed by
   squares, judged against the picture and against the walls (`wasm/accra-core`, `wasm/accra-vis`), and left out of the main view and out of the shadows no one can see. No
   list to join. What a new thing does:
   - **many copies**: a `CopyStore` (`src/core/scene/copies.ts`): give it the placements and the levels. Not an `InstancedMesh` refilled on `viewCull.version`;
   - **a kernel that chooses its own copies**: `accra_view::View` and `List` (`wasm/accra-view`), and the store's chosen form (`chooseBy`);
   - **a shader that moves its corners** says how far, on that line: `/* core: room 2 */`;
   - **something solid that stands still** and is not a building: `occlusion.standing(mesh, true)`, and it hides what is behind it;
   - **a pass, bake or choice**: `plan.part(name, { needs, gone, turned, every })` and `if (part.due())`.
   Check it with `tools/core/seen.mjs` (the picture with everything against the picture with what is left out) and `tools/perf/waste.mjs`.
   From the air walls hide nothing (nothing is asked above 100 m).

## Before calling it done

- The count that drives the cost is named and capped per preset.
- New archetypes: triangles per rung, bytes per placement, draw calls added (should be per archetype, not per
  placement).
- The densest place (Nima, Jamestown, Circle) and the top-speed flight measured (`perf-measure`).
- Pack size and download to flyable before and after, if the data changed.
- Fly-out-and-back memory check.
