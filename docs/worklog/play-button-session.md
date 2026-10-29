# Work log: Play starts the game; U for the overlays

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "play button" (Claude Desktop, the shared checkout), 25 Oct 2026. Kobina: "when I press play, I expect to be
taken to character that can take a car and drive", then "on foot but not necessarily by a car. I can walk to a car",
then "also remove and hide the status bar behind a `U` toggle" (with a picture of the HUD panel). Nothing committed.

## What was there

- The editor's green Play (`Toolbar.tsx`) only closed Clay (as T does): back to the free camera.
- The game (`src/game`) was made only with `?game=1` (`Quality.game` is 0 on all four presets) and started once the
  city was flyable; G stopped and started it. The camera drop-up offered "Reload with the game".

## The change

| Part | Where | What |
|---|---|---|
| The game made, unstarted | `src/main.ts` | `GameMode` is made on every page with the editor (`withEditor`: `__EDITOR__`, not `harness`, not `ui=0`) as well as with `?game=1`; it starts at load only with `?game=1`. Unstarted it has no worker and its `update` returns at once. The build that ships is unchanged (no game without `?game=1`) |
| `play` | `src/main.ts`, `EditorHost.play` (`src/editor/host.ts`) | starts the game if it is not running (the player on foot at the road nearest where the camera looks: `player.spawn.graph.json`), the game's camera, the pointer locked for looking; already running, back to the player. G uses it to start |
| Play | `src/editor/vendor/sculptor/ui/Toolbar.tsx` | closes Clay and calls `host().play()`. **T still only closes Clay**: a dozen check scripts press T and then pose the camera with `__accra.look` (tools/flags, poles, signs, fuel, roads, streetedit, editor) |
| Camera drop-up | `src/editor/ui/GameStatus.tsx`, `editor.css` | `gameCamera.get` is null while the game is not running (it was null only without `?game=1`); `GameMode.start/stop` tell its watchers; "Reload with the game" gone (Play does it), the game option's note says Play starts it |
| Spawn in the air | `wasm/accra-phys/src/lib.rs` `road_near` | the ground under the road point was found by rays from the point's height + 80 m, 400 m long. Play from an overview (camera 430 m up, looking at nothing near) asked from there; the rays stopped 110 m above the ground, nothing was found, and the player was put at the camera's own height and fell (free fall, measured: 6, 20, 53 m after 1, 2, 3.3 s) with the camera following. Rays now reach 100 m below the sea from wherever they start. Rebuilt with `node tools/build-wasm.mjs phys` (2061 KB, as before) |
| U: the overlays | `src/main.ts` `setHud`, `src/style.css`, `src/editor/editor.css` | `body.overlays`: without it the HUD panel (`#hud`) and, in play, the editor's status bar are `display: none`, and the HUD's twice-a-second text is not written. U toggles. Off at load, **on at load when `navigator.webdriver`** (Playwright): the editor checks click the bar in play (`toolscheck.mjs` mute/search, `check.mjs` debug) and the play profiles (`tools/editor/playprof.mjs`, `uiprof.mjs`) keep measuring the UI they measured. While editing the bar is the editor's and always shows. In the shipped build the HUD is hidden too until U |

## Checked

In the Browser pane (`accra-game`, :5199): the page loads with no panel and no bar; U shows both, U hides both;
T opens Clay with its status bar; Play closes Clay, the game starts, the player stands at street level in Ussher
Town; walked to a street car standing 5.6 m away (the check's own keys) and F took it (mode 2, "1 taken"); W drove it
0 to 48 km/h in 3.5 s; G stopped the game and the camera drop-up went back to the editor's. No console errors.
Headless (frames running): Play from the default overview (430 m up) puts the player on the ground in 0.76 s with the
camera 5 m up behind them (before the wasm fix: still at 345 m after 5 s, falling).

The pane is hidden while I work: it paints only now and then, so its first screenshot after a wait can be a stale
frame. Judge motion headless.

## Numbers

Apple M3 Pro, headless Chromium (`tools/lib.mjs`), 1920 x 1080, High, the :5199 dev server (editor on, not
`harness`), Makola low view, 240 frames a window; load average 6 to 7.5 (other sessions; Kobina's Chrome drawing).
Script: the scratchpad's `playprof.mjs` (not in the repository).

| | p50 | p99 | max | GameMode.update |
|---|---|---|---|---|
| flying, overlays off (3 rounds) | 11.33 / 11.95 / 12.15 | 16.20 / 16.90 / 16.63 | 17.45 / 18.00 / 17.89 | 0.001 to 0.002 ms (unstarted) |
| flying, overlays on (3 rounds) | 11.44 / 11.54 / 11.72 | 16.40 / 17.20 / 16.95 | 17.10 / 19.19 / 17.81 | same |
| playing on foot after Play (3 rounds; another pose) | 13.44 to 13.51 | 21.8 to 25.4 | 25.1 to 27.9 | 0.036 to 0.037 ms |

- Overlays on against off: no difference above the noise (the off rounds disagree by 0.8 ms). Not measured as a
  saving; the HUD's text writes are skipped while hidden.
- **Play's moment**: two long frames in its first second, 268 and 260 ms uncapped (79 and 84 ms capped, against at
  most 36 ms flying capped on the busy machine); the player stands at 0.99 s. They are three programs' first use
  (three waits on `getProgramInfoLog`): the tyres' marks and smoke (`src/game/tyres.ts` draws them at the game's start
  on purpose so the first skid does not compile them) and the player's person material. With `?game=1` the same frames
  came just after the city was flyable; Play moves them to the moment it is pressed. Not fixed here: the fix is to
  warm those programs with the city (`src/render/warm.ts`) on pages that can play.
- The game's own cost while running is unchanged by this (same code as `?game=1`): its on/off runs are in
  `docs/worklog/game-session.md` (update 0.04 ms a frame standing, 0.06 driving; a worker step 0.12 to 0.15 ms).
- The bench flight (`harness`): unchanged by construction (no game is made; Playwright turns the overlays on, which
  is the HUD as it was, hidden by `body.harness #top`). Not run.

## Open

- Warm the game's three programs at load on pages that can play (the Play hitch above).
- The player's spawn picks "the road nearest the camera" from high up: a narrow path is a road too (the first test put
  them at the edge of a footpath by a bank). A spawn that prefers a street with traffic would read better.
