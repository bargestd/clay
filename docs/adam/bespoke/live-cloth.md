# Live cloth: what it would take (P5.4, written down, not built)

> **25 Nov 2026: built for the editor** ([ADR-0043](../adr/0043-live-cloth-in-the-editor.md)). Adam simulates what
> the character wears, in workers, while the window shows it. W8 and I7 stand for the game, and what follows is still
> what live cloth in the game would take.

Bespoke's hangs (skirts, dresses) move by their weights (ADR-0032) and by correctives fitted at tool time from an XPBD
drape (ADR-0034). Nothing is simulated while the game runs. Two rules require that:

- **W8** (the Wardrobe's work order, §3): no cloth simulation in v1. The manifest keeps a `simulation` field, always
  `none`.
- **I7** (its invariants): nothing per frame beyond skinning. No allocation, shader compile or readback in the frame
  loop, and every change that reaches the game passes the perf gate at every preset.

This note records what live cloth would need, so it can be decided later with its cost in hand.

## What it would change

1. **An ADR that changes W8 and I7** for the garments it covers. It would say:
   - which characters get live cloth (the hero and the few nearest, on the full rig only);
   - on which presets;
   - what the manifest's `simulation` field holds (`xpbd`, and the constraints' parameters);
   - that the street's crowd keeps its weights and correctives.
2. **The solver per frame.** drape.rs would serve as is: its links, bends, tethers, max distances from the skinned
   place, collision and friction. It would be stepped each frame from the last frame's state (its `Run`), not swept
   from the rest. It would run in a worker on a SharedArrayBuffer, or as WebGPU compute (the second device, feature
   detected), never on the main thread.
3. **A collider the frame can afford.** The tool-time drape collides with the body's signed distance, at about 6 cm
   reach, each frame. In the game the body is skinned on the GPU, and reading it back is forbidden (I7). Live cloth
   would collide with capsules, two a leg and the pelvis's, posed from the street matrices the CPU already has.
4. **Blending the result in.** The skinned and corrected cloth (today's) is the guide. The simulated cloth stays within
   its max distance of it, as at tool time. A character that leaves the live set fades back to the guide over a few
   frames, so nothing pops.
5. **A `Quality` field** (`clothSim`, in `src/core/quality.ts`): off on Low and Medium, the hero on High, the hero and
   three nearest on Ultra. Its cost goes in the field's comment, and off means zero: no worker message, no buffer.

## Its cost, to be measured before it is built

The perf gate's loop applies: say the cost, measure before, set a budget per preset, build, measure after.

- **Worker time per garment per frame:** measured at tool time on this machine (M3 Pro, Node, one thread), the
  maxi skirt with a slit at its editor level (about 5,300 vertices) drapes 2,552 frames in 13.4 s: about 5.2 ms a frame,
  the eight substeps, the collision and the posing of the body each frame together. Its close level has about half
  the vertices; at the same cost a vertex that is about 2.6 ms a frame, an estimate, not measured. Either is most of a
  worker's frame for one garment at 60 Hz, and more than the 120 Hz frame's share a feature may take.
- **Main thread:** one buffer upload per live garment per frame, which the skinning's morph path does not do today.
- **What it scales with:** the live characters (a hard cap per preset), never the crowd.

## Until then

The correctives carry the drape's look into the close characters' poses. The street's crowd draws hangs with their
weights alone: J6's street rig has no correctives. Phase 5's worklog has how far that holds in the game's clips.
