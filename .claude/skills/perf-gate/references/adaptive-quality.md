# Presets, graceful reduction and frame pacing

How a feature sits on the four presets, the order in which quality is given up when a machine cannot hold its rate,
and the design of the runtime controller that would do it. Built on §12 and §13 of
[kobina-perf-notes.md](kobina-perf-notes.md).

When this was written (11 Oct 2026) the game had fixed presets only: `getQuality()` in `src/core/quality.ts` picks
one at load (Low on touch devices, High otherwise) and URL parameters override fields. Nothing changes quality at
runtime, nothing measures the screen's refresh rate, and the pixel ratio is set once. Check that file before assuming
this is still so.

## What a preset is

A preset is a promise about a class of hardware, not a level of effort. Every preset must look finished: the
difference between them is how far detail reaches, how much of it there is and how it is lit, never whether the
picture is whole.

| Preset | Hardware | What carries the picture |
|---|---|---|
| Low | phones | silhouettes, roof and road colour, terrain shape, the painted water, the gradient sky |
| Medium | integrated graphics | the same with longer ranges, AO at half resolution, bloom |
| High | desktop-class GPUs | the authored buildings, sun shadows, the volumetric sky, gpuocean, road wear |
| Ultra | discrete GPUs | High with longer detail ranges, full-resolution AO, reflections on glass |

Designing a feature for the presets:

- **Start from Low.** Ask what the cheapest form is that still tells the truth about the place: a colour in an
  existing texture, a term in an existing shader, a few vertices in an existing draw. Then add to it going up. A
  feature designed on Ultra and cut down arrives on Low as a hole.
- **Put the difference in knobs**, each a number in `Quality`: range (m), density (per km or per m²), resolution
  (scale of the drawing buffer), samples or steps, update interval (frames), a detail level (0, 1, 2).
- **Same content, same gameplay.** A building that exists on Ultra exists on Low. Collision, traffic rules and flight
  are identical.
- **One shader per preset at most**, compiled at load. A knob that needs a different program is a preset-level choice
  made once, never something turned in flight.

## The order to give things up

When a preset cannot hold its rate, lower the least noticeable cost first. This game's fields, in order; within a
step, go one notch at a time:

| Step | What | Fields |
|---|---|---|
| 1 | Resolution of soft things | `skyScale`, `oceanScale` |
| 2 | Render scale of the 3D scene (the HUD and labels stay at native resolution) | `pixelRatioCap`, a render scale when one exists |
| 3 | Costly post effects | `ssr` off, `ao` 2 → 1 → 0, `bloom` |
| 4 | Shadows | `shadowProps` off, `shadowFar`, `shadowRes`, `shadowCascades` |
| 5 | How far close detail reaches | `heroDetailR`, `lod0Radius`, `splatFar`, `roadRadius` |
| 6 | Reflections | `probeRes` |
| 7 | Material detail | `roadWear` 2 → 1, sky march quality (`sky`) |
| 8 | Simulation rate of far, unimportant things (traffic and pedestrians, when they exist) | their own fields |
| 9 | How much city is loaded | `maxLoadRadius`, then `m5` / `hero` |

Do not follow it blindly. It is ordered for a GPU that is short of pixel throughput, which is this game's usual
state. If the main thread is the limit (draw submission, streaming), steps 1 to 4 do nothing: go to 5 and 9. If the
frame only spikes while streaming, lower `uploadMB` and `maxNewMeshesPerFrame`. Find out which it is first
(`perf-measure`).

Never given up: the silhouette of the city, the player's own aircraft, text sharpness, anything gameplay reads.

## Resolution

Four different numbers; keep them apart:

- **CSS size** of the canvas: the window.
- **Device pixel ratio**: the screen's. A phone reports 2.6 to 3.5, a Retina Mac 2.
- **Pixel ratio cap** (`pixelRatioCap`): what we allow. Shading cost goes with the square: ratio 2 is four times the
  pixels of ratio 1, for an image that at flight distances looks nearly the same.
- **Render scale** of individual effects: the sky at 0.75, the ocean at 0.5 to 1.

Rules:

- A 4K or 5K screen at ratio 2 is 8 to 15 million pixels. No preset shades that at 120 fps; the cap is what makes
  the game playable there, so new effects are costed at the capped size.
- Soft, low-frequency things (sky, clouds, water far away, AO, bloom, fog) are drawn below full resolution and
  upsampled, with the city's edges against them kept sharp by depth.
- The HUD, labels and menus are DOM over the canvas and stay native. A change to the 3D scale must not touch them.
- Resize render targets only when the size really changes, and never in steps smaller than about 10%: each resize
  reallocates every target in the chain.
- Handle a window moved to another screen: the pixel ratio and the refresh rate both change.

## Frame pacing

Even frames at a lower rate look better than uneven frames at a higher one. A game swinging between 75 and 115 fps
on a 120 Hz screen shows each frame for one or two refreshes at random, which reads as stutter; the same game locked
to 60 is smooth.

- Measure the screen's rate at start and whenever the window moves or becomes visible: the median of about 30
  `requestAnimationFrame` intervals (8.3 ms is 120 Hz, 16.7 ms is 60 Hz). Do not read it from the user agent.
- Choose the highest rate out of the screen's rate and half of it that the frame holds at p95 with headroom. On a
  120 Hz screen that is 120, else 60, by rendering every second callback.
- Simulation runs on a fixed step, separate from rendering, with a capped catch-up (at most a few steps after a
  stall), and the picture interpolates between the last two states. A slow frame must never slow or speed up the
  world.
- On a 60 Hz screen there is nothing to gain from rendering faster. Do not.
- A hidden tab gets no frames: on return, discard the long interval (the loop already clamps `dt` to 0.1 s) and do
  not let it into the statistics.

## The runtime controller

To build when Kobina asks for it; until then presets are fixed and this is the design to follow so features fit it.

**Signal.** A rolling window of frame intervals, two seconds long: the median and p95. One slow frame is not a
signal. Keep the main thread's own time for the frame callback next to it (`frameCpuMs` in `main.ts`): callback time
near the interval means CPU-bound, a short callback with a long interval means GPU-bound, and the two need different
steps from the table.

**Not a signal.** The first two seconds, the loading screen, a hidden or just-revealed tab, frames in which a shader
compiled, a debugger pause, the benchmark and screenshot harness (`?harness=1` holds quality fixed).

**Down fast, up slowly.** Step down after half a second over budget. Step up only after ten seconds comfortably
under it (p95 below 80% of the budget), one notch at a time, with a cooldown, and remember which notch caused the
last step down so the controller does not walk back into it. Without this hysteresis the picture pulses.

**What it may turn.** Only knobs that are uniforms, counts, radii or target sizes: nothing that compiles a shader,
rebuilds geometry on the main thread or reloads data. That is the reason the contract in `SKILL.md` asks for knobs:
a feature whose only setting is a shader `#define` cannot be adapted in flight.

**Visible changes.** One notch at a time. Ranges move with the dithered crossfade the streaming already uses, so
nothing pops. Shadows fade out before a cascade is dropped.

**The user wins.** A preset picked in the menu or by `?q=` and any `?qset=` field is fixed, and the HUD says what the
controller is doing when it is on.

## Checks when a preset value changes

- All four presets still pass their gates (`scripts/gate.mjs`), and the one changed was measured on and off.
- Screenshots at the same poses on each preset (`npm run shots`), side by side: the lower preset reads as the same
  place.
- No new shader program appears in flight: `programs` in the bench samples stays flat after the start.
