# AGENTS.md — Real-Time 3D Quality, Performance, and Adaptive Fidelity

## Mission

Build a visually excellent, polished 3D game using Rust compiled to WebAssembly (WASM), Three.js, WebGL, and GLSL. Aim for premium, AAA-inspired presentation while maintaining responsive controls, stable frame pacing, and broad compatibility across explicitly supported hardware.

Performance goals:
- Preferred target: sustain 120 FPS on capable supported systems (8.33 ms per frame).
- Minimum target: sustain 60 FPS on minimum-spec supported systems (16.67 ms per frame).
- Treat these as end-to-end frame intervals, not independent CPU and GPU budgets. CPU and GPU work can overlap, and browser/compositor overhead also matters.
- Never promise these targets on unspecified hardware. Maintain a documented support matrix and validate on representative real devices.
- Prefer graceful, visually coherent reductions in detail over stutter, input lag, crashes, or abrupt visual changes.

These are engineering constraints, not permission to reduce visual quality indiscriminately. Optimise measured bottlenecks and preserve the intended art direction.

## Non-negotiable working rules for every agent

1. **Profile before making performance claims or large optimisations.** Identify the measured bottleneck and establish a reproducible baseline.
2. **Change one major variable at a time** when benchmarking. Record the result, hardware, browser, scene, resolution, and quality settings.
3. **Protect correctness and visual intent.** Performance changes must preserve gameplay, collision, animation semantics, material appearance, and accessibility unless the task explicitly changes them.
4. **Do not optimise solely by FPS averages.** Track frame-time percentiles, spikes, dropped frames, CPU/GPU time when available, memory, loading, and visual artifacts.
5. **Keep the main thread responsive.** Avoid long synchronous work, repeated allocation, needless scene traversal, and high-frequency Rust↔JavaScript calls.
6. **Prefer scalable architecture.** Shared assets, data-oriented simulation, instancing, streaming, quality tiers, and measurable budgets should be reusable systems, not one-off hacks.
7. **Use graceful degradation.** Lower the least perceptually important cost first, change settings gradually, and avoid visible popping or quality oscillation.
8. **Respect browser and WebGL limitations.** Feature-detect capabilities; do not assume a GPU, refresh rate, timer extension, memory capacity, or shader feature exists.
9. **Avoid premature complexity.** Do not introduce custom rendering, workers, compute-like passes, or sophisticated culling unless measurements and expected scale justify them.
10. **Document trade-offs.** Every material optimisation should explain what it saves, what it costs, what quality can change, and how it was measured.

## 1. Frame-time targets and performance telemetry

Frame interval targets:
- 120 FPS: 8.33 ms per frame.
- 90 FPS: 11.11 ms per frame.
- 60 FPS: 16.67 ms per frame.
- 30 FPS: 33.33 ms per frame.

Build a performance HUD/debug mode and automated benchmark scenes. Where feasible, capture:
- Frame interval and FPS.
- Median, p95, p99 frame time and longest frame.
- CPU main-thread time and long tasks.
- Rust/WASM simulation time.
- JavaScript orchestration time and Rust↔JS call counts.
- GPU time only when supported and measured correctly.
- Draw calls, triangles, geometries, textures, shader/program count.
- JS heap and WASM memory growth; GPU memory estimates where exact measurement is unavailable.
- Asset loading, shader compilation, first-render and scene-transition stalls.
- Active entities, visible objects, lights, shadow casters, transparent pixels/particles.
- Quality tier, render scale, display dimensions, device pixel ratio, browser and GPU information when available.

Rules:
- FPS is derived from frame intervals; do not confuse monitor refresh rate with achieved rendering performance.
- `requestAnimationFrame` generally follows the browser's presentation cadence and may be throttled in background tabs or power-saving modes. Detect and report actual conditions rather than assuming 120 Hz.
- Do not rely on a single benchmark or a single machine. Test representative low-, mid-, and high-tier supported devices.
- Warm up shaders/assets before steady-state benchmarks, but also measure cold-start and scene-transition behavior separately.
- Do not use blocking GPU queries or synchronous readbacks in the production frame loop.
- If GPU timing uses timer-query extensions, feature-detect them, check availability asynchronously, and handle disjoint/invalid results. Never assume the extension exists.
- Keep instrumentation low overhead and allow it to be disabled or sampled in production.

## 2. Establish a bottleneck diagnosis before choosing a fix

Classify the limiting factor:
- CPU/main-thread bound.
- Rust/WASM simulation bound.
- JavaScript↔WASM boundary bound.
- GPU vertex/geometry bound.
- GPU fragment/pixel/shader bound.
- Draw-call/state-change bound.
- Memory/bandwidth bound.
- Asset-loading/decompression bound.
- Synchronisation or frame-pacing bound.
- Thermal/power/browser throttling bound.

Use controlled experiments:
- Temporarily reduce render resolution. A large improvement suggests pixel/fragment or post-processing cost.
- Temporarily disable shadows, post-processing, transparency, and expensive materials one at a time.
- Temporarily reduce entity/simulation counts while keeping rendering comparable.
- Temporarily replace complex meshes/materials with simple ones.
- Compare CPU profiles and GPU timing rather than inferring GPU cost from JavaScript duration.
- Inspect Three.js renderer statistics and browser performance traces.
- Reproduce the same camera, scene, asset state, quality tier, and input sequence.

Do not assume fewer polygons, fewer objects, WASM, or a lower draw-call count automatically improves the actual bottleneck.

## 3. Rust and WebAssembly

### Simulation and algorithms
- Keep CPU-heavy, suitable workloads in Rust: simulation, deterministic world logic, pathfinding, procedural generation, broad-phase physics, and batch calculations where benchmarks justify it.
- Keep browser APIs, DOM, input, audio, presentation orchestration, and Three.js object ownership in JavaScript unless a deliberate architecture says otherwise.
- Use appropriate algorithms before micro-optimising: spatial hashing, grids, BVHs, trees, broad-phase collision, incremental updates, and bounded work queues.
- Avoid recomputing unchanged state. Cache derived data and invalidate it explicitly.
- Schedule non-urgent work over multiple frames; use time budgets for pathfinding, world generation, and background preparation.
- Use fixed or semi-fixed simulation steps where appropriate, with a capped catch-up loop. Do not run an unbounded number of simulation steps after a long frame.
- Separate simulation timestep from rendering cadence. Interpolate visual transforms between simulation states when useful; avoid changing authoritative physics semantics to chase FPS.

### Data layout and allocation
- Prefer contiguous typed arrays, packed numeric buffers, and data-oriented layouts for large homogeneous populations when profiles show benefits.
- Consider structure-of-arrays (SoA) for systems that process one component across many entities; use array-of-structures (AoS) where it makes access patterns simpler or more local. Measure instead of treating either as universal.
- Reuse vectors, matrices, temporary buffers, and scratch storage in hot paths.
- Avoid per-frame allocation of large collections, strings, closures, wrapper objects, and temporary vectors.
- Avoid unnecessary cloning and serialization. Do not convert large numeric data to JSON.
- Bound memory growth and clean up unused assets and world data.

### Rust↔JavaScript boundary
- Minimise the number of crossings per frame. Prefer one batch call or a small number of well-defined calls over per-entity calls.
- Expose compact, documented APIs. Transfer batches of transforms/state rather than individual properties when practical.
- For large numeric data, consider WASM linear-memory views backed by typed arrays. Document ownership, element layout, alignment, capacity, and validity lifetime.
- Handle WebAssembly memory growth correctly: a memory buffer can be replaced/grown, invalidating old JavaScript views. Refresh views after operations that may grow memory or use a robust view-management layer.
- Avoid copies when safe and useful, but do not claim zero-copy end-to-end if Three.js must upload the data to GPU buffers.
- Do not retain views into mutable memory across unsafe lifetime boundaries or assume data remains unchanged after calling Rust.
- Avoid excessive `wasm-bindgen` object conversion, per-entity wrappers, and string conversion in hot loops.
- Keep boundary APIs safe, explicit, and testable.
- Use workers for suitable independent CPU work only when data transfer, synchronization, browser support, and debugging costs are justified.
- Do not assume WASM threads are available. They generally require cross-origin isolation and appropriate browser support. Feature-detect and provide a single-thread fallback.
- Use release builds and verify WASM size, optimisation settings, panic strategy, and debug-symbol policy for the deployment target. Do not remove useful diagnostics from development builds.

## 4. JavaScript and browser runtime

- Avoid allocations and garbage collection in per-frame hot paths.
- Avoid unnecessary closures, array/object creation, string formatting, spread copies, and temporary collections inside animation loops.
- Avoid repeated DOM reads/writes and layout-triggering work in the render loop.
- Use `requestAnimationFrame` for visual scheduling; avoid fixed `setInterval` loops for rendering.
- Keep event listeners stable and remove them when systems are disposed.
- Avoid long synchronous tasks; chunk work or use workers when justified.
- Use asynchronous loading for large assets and decompression where possible.
- Never use synchronous GPU readbacks such as frequent pixel reads in the main render loop.
- Handle tab visibility, context loss/restoration, resize, device-pixel-ratio changes, and browser lifecycle transitions.
- Do not treat browser timing APIs as perfectly precise or universally available.
- Avoid excessive logging in hot loops.

## 5. Three.js scene and render management

### Object and resource reuse
- Reuse `BufferGeometry`, materials, textures, and shared immutable assets wherever compatible.
- Do not create/destroy meshes or materials every frame.
- Dispose GPU-backed resources when genuinely no longer needed; avoid both leaks and disposing shared resources still in use.
- Pool frequently spawned objects only when profiling shows allocation/GC or creation overhead is significant.
- Keep the scene graph as simple as practical. Do not create a scene node for every tiny logical datum if a batch or buffer is more appropriate.
- Update transforms only when they change. Use change tracking/dirty flags where useful.
- Disable matrix auto-updates only when transforms are managed correctly and benchmarks show a benefit.
- Use visibility layers and dedicated render lists where useful; avoid expensive per-frame scans of all entities.

### Draw calls and materials
- Track draw calls, program/material changes, geometry count, and triangle count.
- Use `THREE.InstancedMesh` for repeated geometry/material with per-instance transforms and compatible per-instance attributes.
- Use `THREE.BatchedMesh` where suitable for many different geometries sharing compatible materials and batching conditions; verify version and feature support.
- Merge static geometry when it reduces meaningful overhead and does not harm culling, streaming, lighting, or update costs.
- Avoid merging an entire world into one object if that prevents effective culling or streaming.
- Share materials and textures when visual properties are genuinely shared.
- Use texture atlases or texture arrays only where they simplify material usage and fit the asset pipeline; consider UV complexity, filtering, mip bleed, memory, and compatibility.
- Minimise unnecessary material variants and shader program permutations.
- Avoid one mesh per particle, grass blade, repeated rock, or similar object at scale. Use instancing, merged chunks, point/particle systems, or custom buffers where appropriate.
- Do not assume a single draw call is always best. Preserve spatial culling and avoid huge batches that render invisible geometry.

### Buffer updates
- Use `BufferAttribute` and typed arrays for dynamic geometry when appropriate.
- Update only changed ranges when supported and beneficial; set update ranges correctly for the Three.js version in use.
- Avoid reallocating GPU buffers or replacing attributes each frame.
- Set usage hints such as dynamic/draw usage before first upload when appropriate; hints are not guarantees.
- Use interleaved or separate attributes based on actual access/update patterns and measured results.
- Avoid uploading all transforms or vertices when only a small subset changed.
- Batch updates; measure the CPU cost and GPU transfer cost.
- Avoid unnecessary `needsUpdate` flags and redundant uploads.
- Consider custom instancing attributes or transform buffers for large populations, but keep compatibility and maintenance cost in mind.

### Culling and visibility
- Use camera frustum culling; ensure bounding volumes are correct and updated for dynamic geometry.
- Use spatial cells/chunks so visibility tests and streaming operate on manageable groups.
- Consider occlusion culling only if the scene structure and occlusion queries/CPU methods provide a measured benefit. WebGL does not offer every modern desktop rendering feature; avoid assumptions based on native engines.
- Use portals/rooms/zones for suitable indoor layouts.
- Cull particles, lights, decals, shadow casters, and expensive effects independently where useful.
- Do not update/render distant or hidden simulation entities at full fidelity unless gameplay requires it.
- Keep culling conservative to avoid visible popping. Account for animated bounds and camera motion.

### Level of detail (LOD)
- Use geometry LODs for objects whose projected screen size justifies simplification.
- Choose LOD by projected size and distance, not distance alone; field of view, viewport, and object scale matter.
- Generate LODs with preserved silhouette, shading, UVs, and material intent.
- Use hysteresis or smooth transitions to avoid rapid LOD switching.
- Consider cross-fades, dithered transitions, or geometric transitions where the material pipeline supports them and the extra cost is acceptable.
- Use impostors/billboards for distant objects only when the visual viewpoint and motion allow them.
- Use per-instance LOD strategies for dense repeated assets where practical.
- Avoid overly aggressive LOD transitions and obvious silhouette changes.
- Ensure collision/gameplay geometry is independent of visual LOD.

## 6. WebGL and GPU performance

- Treat draw calls, vertex work, fragment work, texture bandwidth, overdraw, and render-target bandwidth as separate possible bottlenecks.
- Feature-detect extensions and limits. Do not assume WebGL 2, float render targets, timer queries, anisotropy, or particular precision/texture capabilities unless the supported-platform contract guarantees them.
- Prefer WebGL 2 where the project baseline and Three.js configuration support it; retain fallbacks only if they are required by the support matrix.
- Avoid synchronous GPU stalls and readbacks.
- Reuse render targets and framebuffers; do not allocate render targets every frame.
- Reduce unnecessary full-screen passes and render-target resolution.
- Avoid frequent framebuffer, shader, texture, and render-state changes where they can be batched.
- Avoid creating shader programs/material variants dynamically during gameplay. Precompile/warm up critical materials and shaders where supported; measure startup trade-offs.
- Handle `webglcontextlost` and `webglcontextrestored` appropriately.
- Avoid relying on unsupported native GPU features or assuming WebGPU behavior in WebGL.
- Use scissor/viewport regions for multi-view rendering when suitable, while measuring the added pass cost.

## 7. GLSL shader design

### General
- Keep shaders visually intentional and easy to profile. Do not sacrifice image quality based on assumptions alone.
- Minimise expensive per-fragment calculations when a cheaper representation looks equivalent.
- Move calculations from fragment to vertex stage only when interpolation and visual correctness permit it.
- Reuse computed values; avoid repeated expensive operations.
- Reduce unnecessary texture samples, dependent reads, expensive loops, and high-cost transcendental functions in hot fragment paths.
- Avoid divergent branches in heavily executed shader paths when profiling shows a problem; branches are not inherently bad on every GPU.
- Use appropriate precision (`highp`, `mediump`) after testing correctness and target-device behavior. Never lower precision blindly where it causes artifacts or instability.
- Avoid shader complexity and material permutations that cause compilation stalls or cache explosion.
- Validate shaders on actual low-, mid-, and high-tier supported devices and multiple browser/GPU vendors where possible.

### Overdraw and transparency
- Reduce large transparent surfaces and overlapping particles.
- Prefer opaque or alpha-tested materials over blended transparency when visually appropriate and correctly configured.
- Sort transparent objects correctly and avoid unnecessary layers of blended effects.
- Use depth testing/writes intentionally; do not disable them globally as a shortcut.
- Reduce expensive screen-space effects and full-screen passes, particularly at high resolutions.
- Use lower-resolution buffers for selected effects only when upscaling artifacts are acceptable.
- Ensure early depth rejection can help where shader/material setup allows it; don't assume every shader will benefit equally.

### Shader architecture
- Keep shader inputs and uniforms stable where possible.
- Avoid generating unique shader source for every object.
- Share shader programs across compatible materials and use uniforms/attributes for varying data.
- Limit unnecessary uniform updates.
- Ensure custom shaders work with the project's color-space, tone-mapping, lighting, fog, clipping, and shadow conventions.
- When using Three.js shader injection or custom materials, verify compatibility with the installed Three.js version.
- Keep a visual regression scene for shader changes.

## 8. Lighting, shadows, reflections, and post-processing

- Use baked lighting/lightmaps for static scenes where the content pipeline and gameplay allow it.
- Use dynamic lights only where they add meaningful value; limit influence ranges and shadow casting.
- Use shadow distance, shadow-map resolution, update frequency, and caster selection as quality-tier controls.
- Avoid updating static shadow maps every frame when supported configuration allows reuse.
- Prefer a small number of high-value shadow-casting lights over many expensive shadow casters.
- Use light probes, environment maps, and reflection probes appropriately.
- Reuse reflection/environment resources and avoid excessive high-resolution render targets.
- Keep screen-space ambient occlusion, depth of field, bloom, motion blur, volumetrics, and similar effects configurable and profiled.
- Use lower-resolution rendering for selected expensive effects when quality remains acceptable.
- Reduce or disable effects in a deliberate order rather than removing all post-processing at once.
- Preserve temporal stability and avoid shimmering, ghosting, and unstable shadow transitions.
- Ensure tone mapping, exposure, color management, and material response remain consistent across quality tiers.

## 9. Geometry, textures, and assets

### Geometry
- Remove hidden/interior faces and unnecessary detail from assets.
- Use efficient topology and appropriate vertex attributes.
- Use normal maps, roughness/metalness maps, decals, or material detail instead of geometric micro-detail when the result is convincing.
- Optimise vertex attribute formats and layouts where supported and justified.
- Consider mesh compression and transfer compression for downloads; distinguish network compression from GPU-resident geometry size.
- Keep collision meshes simpler than visual meshes where appropriate.
- Avoid excessive material groups in one mesh, because groups can cause additional draw calls.
- Preserve silhouette, deformation quality, normals, tangents, and UV correctness when simplifying meshes.

### Textures
- Use GPU-friendly compressed texture formats supported by the chosen WebGL path and target devices.
- Use mipmaps for minified textures unless a specific reason justifies not doing so.
- Choose texture dimensions according to projected size, asset importance, and streaming budgets.
- Use texture streaming or texture LOD where supported by the engine/asset architecture.
- Use atlases or texture arrays when they reduce state changes without creating excessive waste or artifacts.
- Prevent atlas mip bleeding with appropriate padding and UV handling.
- Compress source assets for delivery and decode/upload asynchronously where possible.
- Account for GPU memory cost of decoded textures, mipmaps, render targets, and duplicate variants; download size is not resident memory size.
- Avoid unnecessary duplicate textures and material copies.
- Use anisotropic filtering selectively on surfaces that benefit from it, within supported limits.

### Asset pipeline
- Prefer modern compressed mesh/texture formats where supported by the chosen libraries and browsers.
- Use Draco or Meshopt geometry compression only after evaluating decode cost, payload reduction, and target-device performance.
- Use KTX2/Basis Universal texture delivery when the pipeline and runtime support it; verify transcoding, format support, and quality.
- Load critical-path assets first and defer optional detail.
- Use asynchronous loading and avoid large synchronous parse/decode work on the main thread.
- Cache immutable assets safely and version them.
- Report missing assets and failed decodes clearly; do not silently leave broken content.

## 10. World partitioning, streaming, and large scenes

- Divide large worlds into spatial chunks/cells with clear ownership and lifecycle.
- Load nearby or soon-to-be-needed cells asynchronously; unload distant cells when safe.
- Use hysteresis and prefetching to avoid rapid load/unload thrashing.
- Prioritise assets based on predicted visibility, player movement, and gameplay relevance.
- Budget work per frame for spawning, procedural generation, parsing, and uploads.
- Avoid creating or uploading a huge amount of content in one frame.
- Keep chunk boundaries visually seamless: terrain height, normals, lighting, materials, and LOD must agree.
- Reuse chunk buffers and object pools only where lifetime patterns justify them.
- Make streaming resilient to slow storage/network and cancellation when the player moves away.
- Separate persistent gameplay state from disposable visual representations.
- Keep memory limits per quality tier and unload unused textures, geometry, and render targets.
- Avoid giant merged meshes that defeat streaming and culling.

## 11. Physics, AI, particles, and gameplay simulation

- Use broad-phase collision detection (spatial grids, sweep-and-prune, BVHs, or equivalent) before narrow-phase tests.
- Avoid checking every object pair when a spatial structure can reject most pairs.
- Use simplified collision proxies where gameplay allows.
- Keep physics fixed-step and cap catch-up work after stalls.
- Avoid simulating distant or irrelevant entities at full frequency if gameplay semantics allow lower-frequency updates.
- Use tiered AI update rates, simplified distant behavior, and event-driven perception where appropriate.
- Spread non-critical pathfinding and procedural work across frames.
- Use deterministic or seeded logic when needed for reproducibility.
- Batch particle simulation and rendering; avoid one Three.js object per particle at scale.
- Limit particle overdraw, especially for large transparent effects.
- Pool high-churn objects if profiling shows allocation or lifecycle overhead.
- Never reduce authoritative collision accuracy or gameplay-critical simulation silently as a visual-quality adjustment.
- Keep gameplay correctness separate from visual detail settings.

## 12. Adaptive quality system: graceful fidelity reduction

Build a central, documented quality controller instead of scattered ad hoc checks.

### Quality tiers
Provide configurable presets such as:
- **Cinematic/Ultra:** highest supported visual quality; not guaranteed to hit 120 FPS on all hardware.
- **High:** strong visual fidelity with moderate costs.
- **Balanced:** suitable default for a broad supported-device range.
- **Performance:** prioritises stable frame pacing.
- **Minimum/Compatibility:** conservative effects and memory use for the lowest supported tier.

Do not equate “AAA quality” with maximum settings everywhere. Prioritise stable frame pacing and perceptually important detail.

### Adaptive signals
- Use a rolling window of frame intervals and robust statistics, not one slow frame.
- Where possible distinguish CPU-bound from GPU-bound workloads before selecting reductions.
- Include sustained performance, recent spikes, device/power constraints, and memory pressure.
- Use GPU timing only if safely available; otherwise use frame timing as an imperfect signal and avoid claiming it isolates GPU cost.
- Ignore or separately handle background-tab throttling, debugger pauses, loading screens, and intentional frame caps.
- Use a cooldown and hysteresis so settings do not oscillate.
- Never raise quality aggressively immediately after a single fast frame.
- Allow user override and expose current quality settings clearly.

### Suggested degradation order
Tune and validate per scene; this is a starting order, not a universal rule:
1. Reduce render scale modestly, preserving UI sharpness and aspect ratio.
2. Reduce the resolution or update rate of selected expensive post-processing effects.
3. Reduce shadow-map resolution, shadow distance, or number of dynamic shadow casters.
4. Reduce far-distance LOD detail and vegetation/prop density.
5. Reduce particle count, effect complexity, and distant animated details.
6. Reduce reflection/probe update cost and expensive ambient effects.
7. Reduce expensive material features on distant or less prominent objects.
8. Reduce simulation update frequency only for non-critical, safely lower-priority entities.
9. Reduce broader geometry or world detail only when earlier options are insufficient.

Do not reduce in this order blindly. If the bottleneck is CPU simulation, changing render scale may do little. If GPU-bound on fragment shading, reducing far-away entity AI may do little.

### Visual transition rules
- Change one or a small number of quality settings at a time.
- Smooth transitions where possible; use LOD hysteresis and dither/cross-fade transitions where supported.
- Avoid visible popping, sudden shadow disappearance, flickering, temporal instability, texture blur pulses, and quality oscillation.
- Do not alter HUD/text/UI resolution when changing 3D render scale unless explicitly designed.
- Preserve the focal subject, player readability, silhouettes, animation, and gameplay-critical effects.
- Make quality changes observable in telemetry and reproducible in tests.
- Provide a fixed-quality mode for debugging and comparisons.

### Adaptive quality target policy
- Target 120 FPS when the display/browser/device path supports it and the selected hardware can sustain it.
- Treat 60 FPS as the minimum desired sustained performance on the declared minimum specification.
- If the device is limited to 60 Hz, render/present according to its supported cadence; do not waste CPU/GPU work attempting to force 120 distinct displayed frames.
- Do not claim a hard 60 FPS guarantee without testing the supported minimum hardware and worst-case scenes.
- A 120 Hz display does not guarantee 120 FPS; browser scheduling, GPU load, power limits, and compositing affect delivery.
- Respect battery and thermal constraints, especially on mobile/laptops. Offer a user-selectable frame-rate cap or power-saving mode where appropriate.
- Do not run uncapped rendering when a supported cap would save energy without harming the experience.

## 13. Resolution and display scaling

- Treat CSS canvas size, drawing-buffer size, device pixel ratio, and render scale as distinct values.
- Avoid blindly using very high `devicePixelRatio` values on dense displays.
- Set a configurable maximum effective pixel ratio or render scale, based on device capability and benchmarks.
- Use dynamic resolution only with a clear quality controller and temporal/spatial stability checks.
- Resize render targets only when dimensions actually change.
- Recalculate camera aspect and relevant post-processing resources on resize.
- Keep text and UI crisp independently from a reduced 3D render resolution when possible.
- Test ultrawide, high-DPI, resized, and multi-monitor scenarios.
- Handle moving a window between monitors with different refresh rates and device pixel ratios.
- Use supported browser APIs to observe display characteristics, but feature-detect them and provide fallbacks.

## 14. Loading, startup, and runtime stability

- Measure initial load, time to first interactive frame, shader compilation, asset decode, scene transitions, and steady-state frame time separately.
- Avoid compiling a large set of unique shaders during gameplay when critical shaders can be warmed in advance.
- Show a useful loading state while large assets are prepared.
- Defer optional assets and effects.
- Avoid synchronous parsing/decompression of large assets on the main thread.
- Use cache headers and versioned asset URLs appropriately.
- Clean up event listeners, workers, textures, geometries, materials, render targets, and other owned resources.
- Handle WebGL context loss and restoration.
- Recover gracefully from asset failures and insufficient GPU capabilities.
- Test repeated scene entry/exit for leaks and performance degradation.

## 15. Quality, accessibility, and art direction

- Define visual acceptance criteria for important scenes and materials.
- Preserve silhouettes, character readability, material identity, lighting intent, animation quality, and visual hierarchy across tiers.
- Prefer reducing low-salience detail before focal objects or gameplay-critical cues.
- Use screenshot comparisons and human visual review alongside performance measurements.
- Test aliasing, shimmering, shadow acne, normal-map artifacts, LOD transitions, transparency sorting, texture mip behavior, and temporal effects at multiple resolutions.
- Avoid using blur, fog, darkness, or reduced contrast to conceal poor optimisation unless they are intentional art direction.
- Ensure accessibility and UI remain usable at every quality tier.
- Make quality settings understandable and allow manual control.

## 16. Testing and benchmarking requirements

Every meaningful rendering or simulation change should be validated with:
- A representative benchmark scene and a worst-case stress scene.
- A fixed camera/path and repeatable entity count.
- Warm and cold asset/shader states where relevant.
- At least one low-tier and one high-tier device from the support matrix when practical.
- Frame-time distribution, not only average FPS.
- Visual regression images or a documented manual review for appearance-sensitive changes.
- Memory and cleanup checks for lifecycle changes.
- Functional tests for gameplay, collision, input, and scene transitions.

When reporting a performance improvement, include:
- Before/after measurements.
- Device, OS, browser, GPU, resolution, refresh rate, and quality settings.
- Test scene, duration, warm-up method, and number of runs.
- Median/p95/p99 frame time and any relevant CPU/GPU measurements.
- Visual trade-offs, regressions, and uncertainty.
- Whether results are repeatable.

Do not report a synthetic estimate as a measured result. Do not compare runs with different scene complexity or hardware settings without explaining the difference.

## 17. Browser and platform compatibility

- Maintain an explicit support matrix: OS, browser/version, GPU class, memory class, WebGL version, and required extensions.
- Feature-detect capabilities and select safe fallbacks.
- Test multiple browser engines and GPU vendors for shader correctness and precision differences.
- Test context loss, resizing, tab visibility, low-memory behavior, and device pixel ratio changes.
- Treat integrated graphics, discrete GPUs, and mobile GPUs as distinct performance classes.
- Avoid assuming that a desktop GPU benchmark predicts laptop/mobile performance.
- Account for thermal throttling and battery-saving modes during long sessions.
- Document required headers and deployment configuration if using WASM threads/shared memory.
- Keep compatibility code isolated and testable rather than scattering user-agent checks throughout the codebase.

## 18. Suggested implementation architecture

Prefer reusable systems with clear ownership:
- `PerformanceTelemetry`: samples frame time, counters, and supported timing data.
- `BenchmarkRunner`: repeatable scenarios and reports.
- `QualityController`: quality tiers, adaptive signals, hysteresis, cooldowns, overrides.
- `RenderBudgetConfig`: central settings and device-tier defaults.
- `AssetManager`: async loading, caching, priorities, cancellation, disposal.
- `WorldStreamer`: cell lifecycle, prefetching, budgets, visibility.
- `VisibilitySystem`: spatial chunks, frustum tests, optional occlusion strategies.
- `LODSystem`: projected-size selection, transition hysteresis, per-instance support where practical.
- `InstanceManager`/`BatchManager`: reusable instancing and compatible batching.
- `WasmBridge`: batch APIs, typed-array views, memory-growth handling, boundary metrics.
- `SimulationScheduler`: fixed timestep, capped catch-up, tiered non-critical updates.
- `ResourceRegistry`: explicit ownership and cleanup for GPU resources.

These are conceptual responsibilities, not mandatory class names. Fit them to the existing architecture; do not create abstractions without a concrete need.

## 19. Agent workflow and definition of done

Before implementing a performance-sensitive feature, the agent should:
1. Read the existing architecture and relevant code.
2. Identify the expected workload and likely bottleneck.
3. Inspect current telemetry and benchmark coverage.
4. State the hypothesis and expected trade-offs.
5. Implement the smallest maintainable change.
6. Add or update instrumentation/tests when useful.
7. Benchmark before and after under comparable conditions.
8. Verify visual quality and gameplay correctness.
9. Document limitations and platform support.
10. Update this guidance if the project learns a durable new lesson.

A performance-related task is not complete merely because code compiles. Completion requires correctness checks and measured validation where the environment permits it. If hardware/browser benchmarking is unavailable, state that explicitly and do not claim a measured FPS gain.

### Pull request / task summary template

- **Problem and hypothesis:**
- **Bottleneck evidence:**
- **Change made:**
- **Before/after measurements:**
- **Test hardware/browser/resolution:**
- **Visual or gameplay trade-offs:**
- **Compatibility/fallback behavior:**
- **Known limitations and next steps:**

## 20. Quick decision guide

- Too many draw calls? Test instancing, batching, shared materials, and scene partitioning.
- CPU main thread overloaded? Profile JS, reduce scene traversal/allocations, batch WASM calls, and move suitable work off-thread.
- Rust simulation overloaded? Profile hot functions and algorithms, use spatial partitioning/data-oriented layouts, and schedule non-critical work.
- GPU bound at high resolution? Test render scale, fragment shaders, overdraw, and post-processing.
- GPU vertex bound? Test LODs, mesh complexity, culling, and vertex attribute cost.
- Memory pressure? Audit texture/render-target sizes, asset duplication, lifecycle cleanup, and streaming.
- Stutters during movement? Inspect asset loading, shader compilation, uploads, garbage collection, and world-cell transitions.
- Frame rate oscillates? Add adaptive-controller hysteresis, cooldowns, and a more reliable signal.
- Quality changes look bad? Revisit perceptual priorities, transition methods, LOD thresholds, and screenshot comparisons.
- No clear bottleneck? Improve profiling and build a reproducible benchmark before guessing.

## Final principle

Aim for premium visual quality within a measured performance budget. Use the highest fidelity the current device can sustain, degrade low-salience costs gracefully when necessary, preserve gameplay and focal visuals, and verify every meaningful optimisation with repeatable evidence.
