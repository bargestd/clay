# Small wins for the engine: camera shake, changeable keys, photo mode, automatic quality (2 Jan 2027)

Rows 1 to 4 of "Next: small wins first" in `docs/ENGINE-GAPS.md`. How each is used: `docs/game/kit.md`.

## 1. Camera shake, and areas that set the camera

- `wasm/clay-camera` shakes the view (noise by time, falls off with the square of what is left, a gentler one for distance);
  `src/camera/shake.ts` is its page half, `src/core/pad.ts` the gamepad's motors. The physics says how hard a crash or a landing was
  (`accra-phys` `character.rs`, `camera.rs`), so nothing is guessed from the picture.
- An area has "The camera in it": wider, farther, from a fixed place, for how long it takes (`src/game/kit/cameras.ts`, the area's Properties).
- Ways in: `kit.shake`, the graph's node "Shake the camera", a script's `world.shake`, Rust, Zig and C++ plugins. Settings: "Camera shakes", "Gamepad shakes".
- Reused: the blast's own falloff, the triggers' areas and their worker, the settings and panels, the physics playground's ramp and vehicles
  (`playground/camera.html`). New: the noise crate, as no shake existed anywhere in the tree.
- Checks: `cargo test` in clay-camera (11), `examples/camera.rs` in accra-phys (14), `tools/game/cameracheck.mjs` (16), two in `tools/host/exportcheck.mjs`.

```
Perf: camera shake and camera areas
Scales with: nothing; one camera. Areas: 16 at most are looked at, in the physics worker.
Frame, on / off (uncapped interval, median of 4 x 240 frames in turns, M3 Pro, Chromium, street, in the game, no traffic or people):
  low 3.87 / 3.92 ms   medium 4.35 / 4.36 ms   high 12.64 / 12.54 ms   ultra 15.84 / 17.27 ms: all inside what two rounds of the same differ by
Draws / triangles / GPU MB: the same
Main thread: 0.01 us a frame with nothing shaking, 0.30 us while it does   Worker: under 1 us a step   Download: 3 kB
Per preset: 1 on all four (it is a feel, not a picture)
Bench flight: not run (it has no player, and nothing here runs without one)
Not measured: other machines. High and Ultra are over their gates at this place with or without this.
```

Not checked: a real gamepad's motors (the check has one of its own), the graph's node in a running game, the jets' shake by eye.
