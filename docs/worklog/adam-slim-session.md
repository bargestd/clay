# Adam slimmed: the triangle budget, game levels in the window, one-time fitting (20 Dec 2026)

Kobina: Adam does not hold a crowd of 19; too much is drawn; at most 60,000 triangles for a whole person at L1; see and
remesh the game levels in the Adam window; putting clothes on is broken; no draping, no tears, a fit that can be
adjusted once by hand or from code. He tunes by hand next. Nothing is committed. Budgets: `docs/adam/budget.md`.

## Done

- Body cut per part (`cut.rs`, `levels.json`), hair cards merged and body hair thinned (`slim.rs`), shoes lightened.
- Levels tool in the window (V; Shift+0 to 4; numbers a part; Save writes the levels through `/__levels`).
- Live cloth off by default. Fit tab: Drape all, As fitted, and Fall, Room and Softness a garment; from code, an outfit
  item's `drape`. Worked out once with the fit and kept with the character.
- Clothes were two layers, the inner one unseen: cut out of L1 (`unline.mjs`, 1,495,156 -> 935,374 triangles over 264
  garments), not drawn at L0 (`lining` in `settle.rs`). A face counts as lining only against its own piece of cloth: a
  first try took the shirt front away under its button strip.
- Skin under clothes hidden farther (`rehide.mjs`), at L0 too, with closed-in patches such as the armpit (`islands` in
  `hide/mod.rs`). A tucked or covered garment is sunk under the one over it (`sink`).

## Measured (M3 Pro, street-life playground, 1280x720, uncapped, p50, 3 rounds x 240 frames, before/after/after/before)

Before is HEAD with the old data. farbatch=0 and pictures=0, another session's work, in both.

| | before | after |
|---|---|---|
| 19 at close, frame | 14.42, 13.09 ms | 10.99, 11.23 ms |
| 19 at close, p99 | 35.8, 33.5 ms | 35.0, 35.1 ms |
| 19 at close, triangles (all passes) | 3.3 to 3.7 M | 1.6 to 1.9 M |
| 19 at close, workers | 49 to 50 | 14 |
| 100 at near, frame | 60.9, 48.2 ms | 50.7, 52.4 ms |

100 at near is inside the noise: the same build gave 26 ms in a later run while the machine's load moved. Its profile has
65% of the main thread in `bufferSubData`: sending, or waiting for the GPU inside that call; not told apart yet.
Not measured: 200 people, the game itself, the presets one by one, other hardware.

## Open

- The bomber's underarm shows the tee with the arm up; its white hem is jagged in a crouch and dark at L2.
- Dark stripes by the shirt's pocket at L0 in a run; pale streaks at the trousers' hip; a thin line of skin at the
  shirt's shoulder by the collar.
- Afro tufts through the neck, coarse long beards and thin moustaches at L2, straight-edged painted beards.
- Not looked at: sitting, fuller women, every child's garment, the hair cap slider.
- `preview_start adam-sandbox` and `shoes/lookcheck.mjs` fail: `tools/vite.world.ts` imports `../src/roads/cityLook`
  without its extension, which Vite's native config loader refuses (another session's edit).
- `node tools/build-wasm.mjs accra-human` rebuilds every module (the key is `human`); it did once, from the working tree.

## TypeScript left

The tools' file reading and writing, the window, the worker's messages, and in `fitter.ts` the joining of two bit masks
(a few hundred words once a fit; not benched against Rust).

## Undo

`rehide.mjs --undo`, `unline.mjs --undo`; older copies in `.cache/human-levels` (about 900 MB; can go once he is happy).
