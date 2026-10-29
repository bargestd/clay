# Freeze frame session

## 21 Oct 2026: the freeze frame button

Kobina: a button after the mute button in the status bar that stops the scene so nothing moves, with the camera still
free, as gpuocean's debug pause does for the water.

- `src/core/freeze.ts`: the switch (`frozen`, `setFrozen`, `onFrozen`), as `src/sound/master.ts` is for sound. Not
  kept across a reload.
- `src/editor/ui/GameStatus.tsx`: `FreezeToggle` after `SoundToggle` (Pause icon, Play while frozen, lit while on);
  icons `freeze.off` / `freeze.on` in `src/editor/icons.tsx`. Dev and editor builds only, as the whole bar is.
- `src/main.ts`: a scene clock beside the real one. `sdt` (0 while frozen) and `sNow` (the real clock less the time
  spent frozen, so equal to `now` until the first freeze) go to what moves: signals, street life, trees, grass wind,
  rain and lightning, effects, road time, the GLSL ocean, gpuocean (sea and inland: dt 0 is exactly its own pause),
  the inland looks, caustics, sea life, the lighting chain (the volumetric sky's clouds, the post chain). Buoyancy is
  not asked while frozen. The camera, its velocity, streaming, the HUD, perf overlay and the editor's frame hook keep
  real `dt` / `now`.
- Street life (`src/npc/life.ts` `update(..., still)`): while frozen it still asks the worker every 50 ms, with dt 0,
  so turning the camera shows what is there; `uAlpha` 1 and `uLifeTime` the last snapshot's time. In Rust
  (`wasm/accra-sim/src/lib.rs` `step`) dt 0 now takes no steps and only writes the snapshot for the camera's cone
  (it used to take at least one). `npm run wasm -- sim` rebuilt; 249 KB as before.

Checked at Jamestown, High, :5186: frozen, the life clock, gpuocean's wave time and the trees' time held for 2 s, and
two frames of the sea and palms 3 s apart were pixel-identical; turned 200° while frozen, the street life re-culled
(176 drawn to 25) with its clock held; unfrozen, all three clocks moved again.

```
Perf: freeze frame
Scales with: nothing (one boolean read and three assignments a frame; no Quality field: a dev control with no cost)
Frame, before -> after: not benched. Unfrozen, every system gets the same arguments as before; frozen, the sim's
  step is the snapshot write alone (no simulation), gpuocean skips its foam passes as under its own pause.
Not measured: a bench run (the machine was shared with other sessions' servers; the change adds no work when off)
```

## 21 Oct 2026: view modes (textured, white box, normals)

Kobina: the White box button becomes a segmented control of three, icon only with a tooltip, round gradient balls
(asked at 20 px, then 15 px): textured, white box, and a new normals mode. Then: plain must cover every kind of thing,
not only the buildings.

- `src/editor/tools.ts`: `whiteBox: boolean` became `viewMode: 'textured' | 'white' | 'normals'`. Kept per browser
  as `accra.viewMode` (an old `accra.whiteBox = 1` reads as white).
- `src/editor/whitebox.ts`: no material swap any more (a swap broke everything whose shape is made in its vertex
  shader: terrain heights, street life from the snapshot, tree wind, packed hero faces). Every material in the scene
  gets a second program beside its own, under another cache key, which it is on while a plain mode is: its own vertex
  shader, and for three's lit materials a short fragment shader (the normal, from the screen or the vertex normal,
  then the colour); alpha-tested materials (leaf cards) and shader materials keep their fragment shader with the
  colour replaced at the end of main(). White box or normals is one shared uniform. Back to textured every material
  is on its own program again (the wrapper adds nothing to its key or its source then). Covered: terrain and sea bed,
  roads (grey), buildings, hero and landmarks (glass pale blue), walls, props, placed assets, structures, trees,
  grass, vehicles, people, dogs, birds, sea life, cables (dark), far trees and far traffic (facing the camera).
  Hidden while plain: decals, drain masks, surface patches, drawn-road markings, the blob and cast shadows, smoke and
  fire, rain and lightning, plankton. Left alone: the sky. gpuocean (sea and inland) is switched off while plain and
  the old sea plane drawn plain in its place (a flat grey-blue); inland water then shows as its bed.
- `src/editor/vendor/sculptor/ui/StatusBar.tsx`: `ViewModes`, a radiogroup of three buttons in place of the White box
  button; the balls are CSS gradients in `src/editor/editor.css` (`.view-modes`, `.view-ball.*`), 15 px in a 22 px disc.

Checked at Jamestown, High, :5186: white box and normals cover the ground, roads, trees, people and buildings; the
water goes off and comes back as it was; textured looks as before. Cost (editor only, nothing in the game that ships):
the first switch to a plain mode compiles 18 programs, a 0.64 s frame (it was 4.6 s with the full fragment shaders,
about a hundred programs); every later switch between the three is 1 to 2 ms and compiles nothing. While plain the
frame is cheaper than textured (the short fragment shaders; 120 fps in the bar at the overview pose).
