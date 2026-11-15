# The game's cars on Low (side session, 15 Nov 2026)

Found while look-checking the crash fracture on every preset (`editing-fixes-session.md`, "The fracture's open items"):
on Low the car the player drives was not drawn. The driver sat in the air in a driving pose, and the car was there in
the physics (it knocked a pedestrian down).

## Why

`GameDraw.vehicleMesh` (`src/game/draw.ts`) draws a game vehicle with the kit's near level of its model, else the
middle one. Low has `lifeDetail: 0`, and `loadVehicles` (`src/npc/assets.ts`) then makes neither: the near level needs
`detail >= 2` (vehicles0.bin) and the middle one `detail >= 1`. So every game vehicle on Low got no mesh and was
skipped each frame: the player's car, the bicycle the game spawns at Play, and any street car the game takes over.
Medium (middle level) and High and Ultra (near level) drew them.

Street traffic on Low is drawn, all of it at the far level (one draw, `life_vehfar`: 36 cars at the test spot), as the
preset is designed (`lifeDetail` 0 = far models only), including cars a few metres from the camera.

## The fix

- `loadVehicles(..., game)`: where `detail` is 0 and the game is on the page, each model's middle level is copied out
  of vehicles.bin (which Low fetches anyway: it holds the far levels too) into a small buffer of its own as packed
  bytes, and `VehicleModels.game(m)` gives the game its level: the near one, else the middle one, else on Low the
  middle one made from those bytes on the first call (once a model; the bytes then go). `kept()` reports the bytes not
  made yet. The made geometry is registered with `memory.add('life', ...)`.
- `LifeOptions.game` (`src/npc/life.ts`): main.ts passes whether the game exists on the page (the editor build, or
  `Quality.game`); the playground (kitOnly) counts as one. A page without the game keeps nothing.
- `src/game/draw.ts`: every `near ?? mid` lookup (the body, the okada's riderless index, a rider's and a helmet's look,
  the dent base) goes through `kit.veh.game(model)`.

On Low the game's 39 models now give a mesh, the same 39 Medium's middle levels cover (the built SUV, pickup, trotro
and truck give none on every preset: the converted cars take their roles).

## Perf

```
Perf: the game's vehicles drawn on Low (their middle level, made on demand)
Scales with: game vehicles in view (the game's slots), one draw each (Low has no separate windows); the model's middle
  level (the C63 coupe 3,748 triangles)
Frame (Browser pane, Low, 1920x1200 canvas, M3 Pro; synchronous renders + 1-pixel read, the car's draw amplified x31):
  car at 6 m, about 15% of the frame: +0.011 ms GPU (five runs: 0.022, 0.026, 0.008, 0.010, 0.011)
Draws / triangles: +1 / +3,748 a car (111 -> 112, 1.158 M -> 1.161 M at that pose)
GPU memory: +80 to 250 KB a model the first time the game draws it (life 3.65 -> 3.82 MB with the coupe and the bike);
  a dented car's own copy as on the other presets (game +121 KB)
JS heap: 4.58 MB of packed middle levels kept on Low while the game exists, falling as models are made; 0 on Medium,
  High, Ultra and on a Low page without the game
Main thread: GameDraw.update p50 0.015 -> 0.025 ms, p99 0.040 -> 0.075 ms (375 frames each, the coupe and the bike);
  once per model per session, its middle level built: 0.5 to 2.1 ms (BMW M3 2.1 first call, Golf 0.76, rubbish truck 0.52)
Download: none (vehicles.bin was already fetched on Low)
Programs: the game's car program is made the first frame a game vehicle shows (at Play, the bike beside the player):
  that frame was 55 ms and made the player character's program too. Same build with the car level off: Play gave
  frames of 73 and 49 ms (the second the character's program alone). One run each, inside the noise.
Per preset: low middle level made on demand (new), medium middle level, high and ultra near level (both unchanged).
  No Quality field added: the level follows lifeDetail, and the bytes are kept only where the game exists.
Bench flight: not run (Playwright tools are out); no uncapped frame interval measured
Not measured: phones (Low's hardware), other browsers, Medium and Ultra
```

## Look check (`docs/screens/look`, git-ignored)

- `lowcar1` (56 views): the coupe after the driven crash into the Al-Waleed wall on Low (`drive` scene, 50 km/h): the
  standard ring (air, far, mid, eye) plus `lowcar-views.js` (orbits at 6 m and 3.2 m, above, top, grazing at each
  wheel line, the driver's window, over the bonnet). Drawn from every side; dented front; through the breach.
- `lowcar2` (52 views): the same car standing undamaged (`kmh: 0`) with close views of each wheel.
- `lowcar3`: the game's chase camera while driving (two runs that started on a roof by my placing: the car rolled,
  lay upside down and came back onto its wheels; drawn in every pose, underside included).
- `highcar1` (32 views, High) and `medcar2` (16 views, Medium): the references. `lowcar2/pair-low-med.jpg`: Low and
  Medium side by side. `lowcar1/low-car-sheet.jpg`: the summary.

Still wrong, none of it caused by this fix:
- **The player's hat through the roof**, on every preset (High too): the top of the bucket hat shows as a purple patch
  on the C63 coupe's roof (seat height against a low roof, or the hat).
- **The middle level up close** (Low and Medium alike, where the game draws its cars at that level): the rims are
  spiky stars and the headlamps have black teeth within about 3 m. Fine from 6 m out.
- **Low's street cars are far-level boxes** right next to the player's car (the preset's design).
- The cars fall through the ground when a scene is put where the camera was not: the collision is built round the
  player, so the first `drive` at a new place drops the car; run it again once the player is there.
- Not shot: a street car taken over by the game on Low (same code path as the player's car, all 39 models checked to
  give a mesh); night.

## Open, for Kobina

- Low fetches all of vehicles.bin (4.75 MB, nearly all middle levels) for its eight far models (about 25 KB). Putting
  the far levels in a file of their own would save phones 4.7 MB of download; the game's middle levels would then be
  fetched when the game starts.
- The game's programs (the character, the car, shards, blood, tyre marks and smoke) are made when Play starts, on every
  preset: 50 to 73 ms frames on Low. They could be warmed while the city loads (src/render/warm.ts).
