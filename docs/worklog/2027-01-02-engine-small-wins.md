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

## 2. Keys and buttons the player can change

- `src/game/kit/keys.ts` holds what a game can do, each with its keys and its gamepad button; `src/ui/keys.ts` draws the list in Settings. `src/game/input.ts`,
  the free camera, jets, trains, the map, the radio and the mall ask for an action by name. Prompts say `{key:use}` and show the key as it is now.
- The menus are out of `kit/index.ts` and in `kit/menus.ts`, so an exported game has them (Esc, a button at the top left), fetched when first opened.
  Accra's own panels are in `src/game/screens/index.ts`, and none of them goes into another game's export.
- Reused: the panels, the settings' store, the key names and the "press the new key" way of the editor's key window (`src/editor/frame/Keymap.tsx`). That window
  itself was not used: it is React, and knows key chords of an editor, not a gamepad or when a key counts.
- Checks: `tools/game/keyscheck.mjs` (24), and the menu and a changed key in `tools/host/exportcheck.mjs`. In the city by hand: use on P, the map on J.

```
Perf: changeable keys
Scales with: nothing; a table of about 50 rows made again when a key is changed
Frame: nothing is drawn. Reading the keys once a frame: 0.16 us on all four presets (M3 Pro, Chromium, median of 5 x 100,000)
Draws / triangles / GPU MB: the same   Worker: none
Per preset: the same on all four, so no Quality field; the list is only there while it is open
Not measured: the same read before the change; a whole-frame A/B (0.16 us cannot show in one)
```

Not checked: a real gamepad (the check has one of its own), keyboards that are not laid out as QWERTY. Still fixed: the train's help table (`src/rail/cab.ts`).

## 3. Photo mode

- `src/camera/photo.ts`: the free camera on a leash with a lens and a tilt, over a game that stands still. `Menus.photo()` opens it, so the city, an exported game and a
  playground have the same one. The game lets its own camera go meanwhile (`GameMode.apart`), and someone seen from inside is drawn as from outside.
- Reused: `src/core/freeze.ts` by the menus' own hold, `FreeCamera`, `MouseNav`, the panels' look, `FrameHold.pin` for the sharpness. New: only the bar and the saving.
- Checks: `tools/game/photocheck.mjs` (16), one in `tools/host/exportcheck.mjs`. Seen: the city on Low and Ultra (the sea and the clouds are in the saved picture), from inside a car
  on High, the exported game.

```
Perf: photo mode
Scales with: nothing
Frame: closed, one compare; open, the game stands still and the picture is drawn at the preset's pixelRatioCap
Draws / triangles / GPU MB: the same   Worker: none   Download: 7 kB when first opened
Per preset: how far it flies, 30 / 30 / 40 / 40 m
Not measured: frames with it open (nothing moves in them); closed there is nothing to measure
```

Not checked: a real gamepad, a phone. Not offered aboard a jet. The camera goes through walls.
