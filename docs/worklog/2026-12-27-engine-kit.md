# The engine's kit (27 Dec 2026)

Kobina asked for eleven pieces from the engine gaps, in Kobina's own order, and "this is largely about the engine and how a user will wire that in".
Guide: [`docs/game/kit.md`](../game/kit.md). Windows: [`docs/editor/10-engine-windows.md`](../editor/10-engine-windows.md).

## Where it is

- Rust: `wasm/accra-phys/src/{shapes,areas,hearing}.rs`, `wasm/accra-audio/src/room.rs`.
- Worker: `src/workers/kit.ts`. Page: `src/game/kit/`, `src/ui/{screens,console}.ts`, `src/core/faults.ts`. Editor: `src/editor/engine/`.
- Files a game writes: `src/game/tables/*.table.json`, `src/game/screens/*.screen.json`, `world.json` `triggers`.

## Perf

```
Perf: the engine's kit
Scales with: areas drawn (looked at ten times a second); shapes within the chosen reach; rays a tick, Quality.hearing 1, 1, 2, 4
Game worker's step, hearing off -> on at 4 rays a tick, same page, six turns each, Low, M3 Pro, other sessions running:
  Supreme Court:  0.201 -> 0.201 ms
  UG Stadium:     0.211 -> 0.204 ms   (no difference beyond the noise)
Shapes: 0.08 to 0.23 ms a look for 877 lines; only while switched on
Main thread: no work a frame but for a panel that shows (texts ten times a second) and lines switched on
Per preset: low 1 ray, medium 1, high 2, ultra 4
Bench flight: not run. A page-against-page run on High gave 35 ms a frame, with other sessions building at the time: thrown away
Not measured: the whole frame before and after on a quiet machine; Medium, High and Ultra; the shipped build's size
```

## Checked

`tools/kitcheck.mjs`, `tools/playcheck.mjs`, `tools/editor/enginecheck.mjs`, `tools/hearcheck.mjs`. Every window looked at on screen.

- Found by the checks and put right: the mouse stayed the game's when the editor opened over play; the blank editor page fell over on another session's
  lights; a class name (`.gs`) shared with another stylesheet.
- Hearing in the city: 0.32 shut in at the most (under the Supreme Court and the stadium's stands), 0 in the open; engines 0, 0.6 or 1 kept back.

## Not done

- Nobody has listened to it. The numbers are right; the taste of the echo and the dulling is Kobina's.
- Saved games keep no dents, broken things or paint. Street people and cars set off no areas. Street engines are dulled only by how shut in the ear is.
- Shapes are not drawn anew while the game is held.

## TypeScript left, and why

Files, windows and browser calls; the graphs' runtime (compiled graphs are TypeScript already); `packAreas`, once on load, over a handful of points;
reading a CSV or a paste, once when pasted; laying out panels, which is the DOM's.
