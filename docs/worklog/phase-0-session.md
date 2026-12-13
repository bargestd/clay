# Phase 0 session (20 Nov 2026)

Adam, Phase 0 of `docs/adam/PROMPT.md`: the repo wired to Clay, the sandbox's street perf scene benched
against Clay, and the recon, asset evaluation, ADRs, UI spec, folder layout and face library plan. Clay is read only;
this session writes nothing into it.

## Setup

- Primary working directory `/Users/kobina/WebstormProjects/clay-human`; Clay attached read-only at
  `/Users/kobina/WebstormProjects/accra-above-1-files`.
- `.claude/settings.json`: Clay as an additional directory, Edit and Write denied on it.
- Clay's start state: `docs/adam/clay-start-state.txt` (HEAD `e31b3adc0a3fba4cfa05a500ad883d6803b080c0` on
  `main`, 151 files of uncommitted work that is Kobina's own, plus content hashes of the diff and the untracked files).
  The git commands ran with `--no-optional-locks`: a plain `git status` can refresh (write) Clay's `.git/index`. The
  output is the same.
- A timestamp marker was taken at the start (scratchpad). After every step that ran Clay's code or binaries,
  `find $CLAY_ROOT -newer marker` listed nothing.
- First commit `c63de15`: the two work orders, the guard, the start state.

## The repo wired to Clay (§2.1, §2.2)

What was made, and how each writes nothing into Clay:

| Piece | What | The trap it avoids |
|---|---|---|
| `clay.config.json` | `CLAY_ROOT: ../accra-above-1-files`, the one place the path is written | |
| `tools/clay.mjs` | reads it; `VITE_ARGS`, `UV_ARGS`, `pythonEnv`, `inClay` | |
| `npm run link-clay` | `node_modules -> $CLAY_ROOT/node_modules`, `clay -> $CLAY_ROOT`; refuses a real node_modules | |
| `tsconfig.json` | extends `./clay/tsconfig.json`; `@clay/*`, `@sculptor/*`; includes Clay's ambient `src/**/*.d.ts` | the path stays in clay.config.json (through the link) |
| `npm run typecheck` | Clay's `tsc` (7.0.2) over our program; fails only on errors in Adam files, or on Clay errors that Clay's own typecheck does not have | Clay's own typecheck fails today (below) |
| `vite.config.ts` | sandbox root `apps/sandbox`, aliases, `fs.allow [Adam, Clay]`, `dedupe` three/react/zustand, `preserveSymlinks: false`, `cacheDir .cache/vite`, `publicDir: false`, Clay's `__EDITOR__` define, the COOP/COEP headers | **Vite's default config loader writes a temporary bundle into the nearest `node_modules/.vite-temp`, which is Clay's.** Every Vite run here uses `--configLoader native` (Node 26 strips the types). Without `dedupe` and real paths, three would load twice. |
| `tools/sandbox-server.mjs` | serves Clay's `public/` read-only (with Range support); `/edits/*.json` from `data/edits/` once saved (Clay's until then); `/data/v1/npc/human/*` from here; POST `/__world` and `/__edits` saved into `data/edits/`; every other writing route (`/__bake`, `/__carpack`, `/__cars`, `/__model`, `/__asset`, `/__blender`, `/__graphs`, `/__hair`) refused with 403 | Clay's dev plugins write into `$root/public/edits`, `public/data`, `blender/` and `models/`; the hair tab's Bake writes Clay's `hair.bin` |
| `apps/sandbox/index.html` | Clay's `index.html` head and body, read when served, with our entry in place of `/src/main.ts` | no copy of Clay's markup |
| `tools/overrides.mjs` | `overrides/<Clay path>` + `.base` (commit, SHA-256); a resolve plugin that loads an override for every import of Clay's file, Clay's own included, with its relative imports resolved from Clay's folder; `node tools/overrides.mjs add <path>` | none exist yet |
| `wasm/accra-human` + `npm run wasm` | `wasm-bindgen =0.2.129` and Clay's release profile (accra-sim's); `Cargo.lock` seeded from Clay's `wasm/accra-sim/Cargo.lock` (13 packages, versions identical); built `--locked`; RUSTFLAGS, the wasm-bindgen target and the wasm-opt flags read from Clay's `tools/build-wasm.mjs` each run | Clay's script builds only its own crate list and writes into Clay's `src/wasm` |
| `tools/py.mjs` | `uv run --project $CLAY_ROOT/pipeline --frozen --no-sync python -B`, `PYTHONDONTWRITEBYTECODE=1` | `uv run` would sync Clay's `.venv` and could rewrite `uv.lock`; Python writes `__pycache__` |
| `npm run check-clay` | pins Clay in `docs/adam/clay-pin.json`: commit, uncommitted work (diff and untracked hashes), npm versions declared and installed, lockfile hashes, every Cargo version locked here against Clay's, the toolchain, the hashes of the Clay files this repo mirrors, and the people packs (git-ignored in Clay); checks the links and overrides; runs typecheck | |
| `tools/clay-state.mjs` | Clay's git state in the start-state file's format, `--against=` to compare | |
| `.claude/launch.json` | `adam-sandbox` (`npm run dev`, :5290) | |

Measured:

- `npm run typecheck`: clean in Adam. The program holds 739 of Clay's files (Clay's own program has 914), in
  about 1.1 s.
- `npm run wasm`: `accra_human_bg.wasm` 1.0 KB, with Clay's flags (`-C target-feature=+simd128`;
  `wasm-opt -O3 --enable-simd --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext
  --enable-mutable-globals`). `cargo test --locked`: 1 passed (`hash32` against values from Clay's `src/core/hash.ts`).
- Python: Clay's `pipeline/.venv`, Python 3.12.15, with numpy 2.5.3, scipy 1.18.1, Pillow 12.3.0, shapely 2.2.0,
  pyproj 3.8.0 and rasterio 1.5.2. **It has no trimesh, pygltflib, networkx or scikit-learn**
  (`tools/human/env_check.py`).
- `npm run dev`: ready in 156 ms. Headless Chromium on `?harness=1&q=high` was ready in 15.6 s with no page errors.
  At the `kerb` pose: 549 draws, 4.32 M triangles, 575 MB GPU; life drew 238 people (282 drawn including drivers) in
  40 draws.
- Save check (§2.1): the sandbox editor (`?q=low`, editor open) set `settings.humans = {probe}` and called the
  editor's own `saveAll()`.
  - POST `/__edits` returned 200, and POST `/__world` returned 200.
  - Both files landed in `adam/data/edits/`. `world.json` equals Clay's apart from `settings.humans`,
    `savedAt` and one block's key order (the editor re-serialises), and `city-edits.json` is identical.
  - Clay's `git status` and content hashes were IDENTICAL to the start state afterwards.
  - The files were then removed, so the sandbox reads Clay's live edits again (see `.gitignore`).
  - The editor's own status line still says "Saved to public/edits": that is Clay's wording.

## Found in Clay that conflicts with the prompt (running list, carried into 00-recon.md)

- Clay's own `npm run typecheck` fails today: 74 errors in 10 files (72 × TS2339, for example
  `Property 'code' does not exist on type 'Event'` in `src/game/input.ts`, `src/ui/toolbox.ts` and `src/editor/draw.ts`).
  Our program, which holds 739 of Clay's files, has none of them. They come from something in Clay's `include: ["src"]`
  that the game does not import.
- Clay's Playwright 1.63 wants Chromium build 1243, and only build 1248 (Chrome for Testing 156.0.8078.4) is installed.
  So Clay's own `npm run bench` cannot launch a browser today. `tools/human/lib.mjs` uses the installed build with
  Clay's launch flags, for both sides of every comparison.
- Clay's `npm run bench` writes into Clay: its build goes to `dist/` (or `OUT_DIR`) and its result to `docs/perf/`, and
  `ROOT` is fixed to Clay. It cannot be run as is without writing into Clay (see the bench section).
- There is no `$CLAY_ROOT/Cargo.lock`, only one per crate (`wasm/*/Cargo.lock`). There is no `rust-toolchain` file:
  the toolchain is the machine's (rustc 1.95.0, wasm-bindgen 0.2.129, wasm-opt 133).
- There is no root `ARCHITECTURE.md`, only `docs/ARCHITECTURE.md`.
- Clay's `tsconfig.json` has `noEmit`, so the `outDir` override in §2.1 has nothing to override.
- `budgets.json`: the triangle gates are 6.0 M on High and 1.3 M on Low, summed over all passes, not "main pass 4 M /
  1 M". Medium and Ultra have no draw or triangle gate.

## Bench: Adam's own work only

- `npm run bench` (`tools/human/bench.mjs`) measures the sandbox only, following Clay's perf-measure protocol:
  Clay's flight, then the street poses with life on and off, 240 uncapped frames each.
  `npm run gate` runs Clay's `gate.mjs`, read in place, on the sandbox's result files.
  `npm run shots` takes pictures of the sandbox at Clay's people poses.
- **Kobina's direction (20 Nov):** Clay is not built, run or benchmarked by this work. "Only benchmark your work."
  - A sandbox-vs-Clay comparison (PROMPT §11/§16, "agree within 10%") was started and stopped on his word.
  - The Clay target, its Vite config and its results were deleted.
  - Clay was IDENTICAL to the start state before and after; `find -newer` found nothing.
  - The 10% check is not done and will not be. That part of §11/§16 is withdrawn.
- **What was measured before the stop:**
  - A one-round smoke at High, kerb pose: sandbox street life on 10.5 ms, off 9.23 ms, 465 draws.
    This is in `docs/perf/2026-11-20-smoke-sandbox-high.json` and has nothing of Adam in it yet.
  - Low, sandbox flight: p50 2.26 ms, p99 3.74 ms, 59 draws, 0.53 M triangles, flyable 4.1 s.
  - Low, sandbox street (life on / off): makola 2.40 / 2.28 ms; junction-eye 2.04 / 1.58 ms.
  - The machine was under load the whole time (load average about 21: Spotlight indexing, other apps' GPU work), so
    these are not baselines.
- The "before" baselines for Adam are taken when Adam first draws something (Phase 10), as before/after
  runs of the sandbox on a quiet machine.

The full conflicts list (48 items, each with an adaptation) is in `docs/adam/00-recon.md` §9.

## Documents

- `docs/adam/00-recon.md`: Clay's people, hair, editor windows and render, the files imported, the overrides
  needed, today's people as measured in the sandbox (Low and High only), and the conflicts.
- ADRs (`docs/adam/adr/`):
  - 0001: morph texture path, a baked base plus ≤ 64 live layers;
  - 0002: identity row, k = 4 (2 body + 2 face);
  - 0003: skinning, LBS with twist bones and correctives;
  - 0004: reduction to the 18 bones, following `lowpoly.py`;
  - 0005: sibling window vs People-window modes. Kobina decides.
- `asset-evaluation.md`: MakeHuman hm08 (CC0) for the body; GNM Head (Apache-2.0) proposed for the head;
  ICT-FaceKit Light (MIT) for ARKit 52; Visemes 02. Nothing downloaded.
- `face-library-plan.md` and `face-library/release-form-draft.md`: plan only. Retail licences forbid statistical
  use, so written licences are needed first. The 112 African regional identities must be commissioned. Likely cost
  about £185k (range £49k–£542k).
- `ui-spec.md` (wireframes, MetaHuman pattern → Clay piece, NEW pieces marked) and `folder-layout.md` (with the
  edits-overlay proposal).
