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

## 4. The quality picked by itself

- `src/core/pick.ts`: the card does a fixed piece of work (twelve texture reads and some sums a pixel, over 1024 x 1024, more at a time until one go takes 8 ms) for 70 ms on a context of its own,
  and what it managed is held against `COST`, what each quality costs at street level in Accra (ms whatever the size, and ms a million pixels). The best that takes under 15 ms, a quarter of
  the way up its range of sharpness, is the one. Kept under `clay.quality` with the screen; the player's own choice is kept there too and comes before it.
- `watchPick`: with the frame hold at its softest and still late for half a minute, after the first minute, the next start is one lower. Found while trying it: without that first minute
  the city coming in on a busy Mac counted as being late.
- Found in the city: an address that differs only after its `#` does not load a page again, so a choice kept in the browser changed nothing until the next start. `loadAgain` does both
  kinds; `reloadHere` in the city uses it, so the editor's own reloads have it too.
- A page a program opened (`navigator.webdriver`) is not tested, so the bench and the checks start where they always did; `?pick=1` has it done all the same.
- Reused: `defineSetting` and the settings panel, `FrameHold.status`, the presets' own `scaleFloor` and `pixelRatioCap`. New: the test itself; nothing we had times the card before the game is up.
- Checks: `tools/game/qualitycheck.mjs` (18), two in `tools/host/exportcheck.mjs`. Seen: the settings panel in the city and in an exported game; `/playground/quality.html`.

```
Perf: the quality picked by itself
Scales with: nothing
Loading: the first start, about 0.1 s once (70 ms of work, and the program it is made with); any other, one read of what is kept (0.02 ms)
Frame (street, 1920 x 1080, game on, no cars or people; M3 Pro, Chromium uncapped, medians of 2 x 120, Low 3 x 120): low 2.9, medium 4.5, high 12.4, ultra 16.9 ms;
  at 960 x 540: 2.0, 2.7, 5.9, 7.6. Before this, the same place: 3.9, 4.4, 12.6, 15.8. Nothing was added to a frame but a look every ten seconds.
  High and Ultra are over their gates (7.0 and 14.0) in this street, as they were before.
Draws / triangles / GPU MB: the same   Worker: none   Download: about 2 kB
Per preset: it picks among them, so it has no Quality field of its own
Not measured: any other machine, a phone, a whole load with it and without
```

What other devices would get is a sum with guessed speeds, never tried. A player it gives too little or too much can choose in Settings.
