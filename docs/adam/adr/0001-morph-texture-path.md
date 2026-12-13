# ADR-0001: How the editor evaluates morphs live

Status: accepted (default; reversible). 20 Nov 2026.

## Context

- §4.2 asks for the editor's preview to evaluate morph targets in the vertex stage from a float texture, in WebGL2
  GLSL, at the screen's rate, with hundreds of targets active.
- Clay's `headMorph.ts` does something smaller: 16 rows of 13 vec4s, read as smooth fields round 8 landmarks.
- The body base is MakeHuman's hm08 at 13,380 vertices, or a retopology of about that size (asset evaluation).
- Hundreds of targets are active at once:
  - each macro is multilinear over 2–4 anchors per axis (sex × age × muscle × weight is 16 universal targets at a
    time, plus height and proportions);
  - then the regional sliders and the face space (50–100 PCA components over the head).
- Three ways to evaluate them, for one character at 13.4k vertices:

| Option | GPU memory | Per frame | Problem |
|---|---|---|---|
| three's built-in `morphTargets` (`DataArrayTexture`, all targets dense) | ~107 KB per target per attribute (RGBA16F); 300 targets × position + normal ≈ 64 MB | loops every target per vertex | its program key changes with the target count (a compile in the frame); every target dense |
| Every active target, sparse, in one texture (per-vertex lists) | small | variable-length loop per vertex, divergent | hard to make fast and deterministic; long tail on dense face components |
| **A baked base plus a small live set (chosen)** | ≤ 64 layers × 13.4k × 8 B × 2 ≈ 13.7 MB | ≤ 64 fetches per vertex, each skipped when its weight is 0 | needs the worker bake to be fast (it already must be: ≤ 50 ms, §11.1) |

## Decision

1. **The base:** the mesh the DNA bakes to, computed by `wasm/accra-human` in its worker, with normals and tangents.
   It is uploaded as the editor mesh's own position and normal buffers.
2. **The live set:** when a control starts to move (slider, region blend, landmark drag, age), the worker sends the
   deltas of exactly the targets that control moves:
   - a macro's anchor set;
   - a region's preset deltas;
   - a PCA basis vector.

   These are packed as position and normal deltas into one RGBA16F `DataArrayTexture`, up to **64 layers**.
3. **Per frame:** only the weight changes move, in a `uniform float uLiveW[64]`. One vertex chunk, injected with
   `onBeforeCompile` in Clay's way, adds `Σ (w − w₀)·Δ` to position and normal. **One program, compiled at load.**
4. **On release:** one undo entry; the worker re-bakes the base (≤ 50 ms); the live set empties.
5. **Over the limit:** a control that moves more than 64 targets (rare: a whole-head preset blend) puts its first 64
   by magnitude live and lets the bake on release catch the rest.

The street never uses this path. There, identity is baked into variants plus the identity row (ADR-0002).

## Consequences

- Slider to pixel stays one frame, whatever the DNA's total target count, because the count only matters to the
  bake.
- Phase 2 must expose, for each control, **which targets it moves** (the "affected set") and their weights as a
  function of the control.
- Normals during a drag are delta-approximated; they are exact after the release bake. Check this in the editor
  shots.
- Measure in Phase 4: slider-to-pixel latency at 16, 32 and 64 live layers, plus the bake's p50 and p99 in the worker.
  If 64 is too slow, the cap drops; if the bake misses 50 ms, Phase 2 fixes the bake, not this path.

## Amendment: the live set is the path's slopes (Phase 4, 20 Nov 2026)

Building it showed a simpler live set that is exact where the 64 target layers were not.

- **A drag moves one parameter.** For a body control, every target it touches is linear in that one number, so the
  whole set collapses to one slope per vertex: Σ rate·Δ. The slope also has to carry the stature scale and the
  floor, which the target deltas alone don't (age and height rescale the whole body).
- **So the worker bakes the slope** (`api.rs live`, the worker's `live` request):
  - it bakes the DNA with the parameter a step up and a step down (5 % of its range, or less at a bound);
  - it sends the bake and four slopes per render vertex: positions up and down, normals up and down.

  The stage keeps them as vertex attributes. Two uniforms carry the drag: up = max(dc, 0) and down = min(dc, 0).
  One program, compiled once, as decided.
- **Exactness:**
  - positions are exact for a control (tested to 2e-5 m), scale and floor included;
  - for a macro the slope is a secant, within 1 mm over the step;
  - normals are delta-approximated, as before.
- **During a long drag the set is re-centred.** The window asks for a new live set at the dragged value once the
  drag is half a step (2.5 % of the range) from the set on show, and the latest wins. Asking at every move (as first
  built) re-sent 0.7 MB a move and cost the move's handler; at half a step the slope is used no further out than it
  was measured. The release still makes one undo entry and one exact bake.
- **Measured** (Phase 4, `tools/human/editor_shots.mjs`, a 60-move drag in the dev build): every move that changed the
  value was drawn in the next frame (53 of 53); event to draw p50 14 ms, p95 22 ms; a live set 3.6 to 4.2 ms in the
  worker.
- **Cost:** three bakes in the worker (about 6 ms) and 12 floats a vertex (0.7 MB for 14,517 vertices), instead of up
  to 64 layers of target deltas (13.7 MB).
- **The affected set (Phase 2) stays.** Several parameters moving at once (a region dragged between three slots,
  landmark solves: Phases 5 and later) need it. The texture of target layers waits for that case.
