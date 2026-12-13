# Final folder layout (§2.2)

The layout mirrors Clay's, so Phase 12 is a move of folders. ✓ = exists after Phase 0; the rest are made by the
phase named.

```
Adam/
├── clay.config.json            ✓ CLAY_ROOT, the only place Clay's path is written
├── package.json                ✓ scripts only: link-clay check-clay dev typecheck wasm shots bench bench:bake gate
├── tsconfig.json               ✓ extends ./clay/tsconfig.json; @clay/*, @sculptor/*
├── vite.config.ts              ✓ the sandbox: aliases, dedupe, fs.allow, overrides plugin, sandbox server
├── ATTRIBUTION.md                Phase 1: every third-party file, Clay's format
├── clay -> $CLAY_ROOT          ✓ link (git-ignored)
├── node_modules -> $CLAY_ROOT/node_modules   ✓ link (git-ignored)
│
├── wasm/accra-human/           ✓ Rust crate (Cargo.lock pinned to Clay's accra-sim versions)
│   └── src/
│       ├── lib.rs, api.rs      ✓ bindings; api.rs: the worker's Human (Phase 2)
│       ├── schema.rs, dna.rs     ✓ Phase 2: the HumanDNA schema table, validator, binary form (TS types generated
│       │                           from here: examples/dna_ts.rs); json.rs, a small JSON reader (no new crate)
│       ├── htgt.rs, pack.rs      ✓ Phase 2: the target bundles and the pack (base, manifest, calibration)
│       ├── morph.rs, bake.rs     ✓ Phase 2: multilinear macros, age, stature, affected sets; the render bake
│       ├── measure.rs            ✓ Phase 2: girths and lengths on the bake, or from weights alone
│       ├── space.rs              ✓ Phase 2: plausibility (PCA, Mahalanobis); Phase 4b: face-space projection, d_min
│       ├── rig.rs, pose.rs       ✓ Phase 3: joints, the fold to 18 + 30 bones (ADR-0004), the street rest
│       │                           (ADR-0008); the full rig posed: twist bones, correctives (ADR-0003); sockets later
│       ├── solve.rs              ✓ Phase 2: measurement solve; Phase 5: landmark solve
│       ├── lod/                  Phase 10: level transfer, identity bases (ADR-0002)
│       ├── population/           Phase 11: generateHuman, dress() tables, HUMAN_GEN_VERSION
│       └── fit/                  Wardrobe work: garment binding
│
├── src/
│   ├── wasm/human/             ✓ built output of the crate (accra_human.js, .d.ts, _bg.wasm)
│   ├── human/                    Phase 2+: TS glue, no React
│   │   ├── dna.gen.ts, migrate.ts  ✓ generated types (cargo test fails on drift) + migrate()
│   │   ├── worker.ts, protocol.ts  ✓ the accra-human worker and its messages (Phase 2; street bake, pose: Phase 3;
│   │   │                         the live set: Phase 4)
│   │   ├── client.ts             ✓ Phase 4: the worker from the page's side (ids, latest-wins lanes)
│   │   ├── pack.ts               ✓ the pack loader (Phase 2)
│   │   ├── glsl/                 people-program additions (identity row, skin model), Clay's materials.ts style
│   │   ├── quality.ts            Quality reads
│   │   └── contract.ts           body contract types (§10), imported by the Wardrobe work
│   └── editor/
│       ├── human/                ✓ Phase 4: the Adam window in the model editor's frame (ADR-0005): HumanWindow.tsx, human.css, icons.ts;
│       │                         model.ts (its state, the characters' row, the worker); stage.ts (HumanStage: the
│       │                         viewport, its framings, lights and live drag); clay.tsx + register.ts (Clay's
│       │                         editor: the humans row, Assets, the window's root)
│       └── ui/                   NEW reusable pieces at Clay's paths: ✓ panel/paramField.tsx (+ .css); later
│                                 toolPalette.tsx, abCompare.tsx, hotkeyHint.tsx
│
├── apps/sandbox/               ✓ index.html (Clay's, with our entry), street.ts (Clay's game imported)
│                                 ✓ Phase 3: rig.html, rig.ts (the clips beside today's person, the skin picker)
│                                 ✓ Phase 4: street.ts registers Adam in Clay's editor; human.html, human.ts
│                                 (the window on a page of its own, for checks and shots)
├── overrides/                  ✓ README; <Clay path> + .base per override (none yet; each asked for first)
│
├── tools/
│   ├── clay.mjs, link-clay.mjs, check-clay.mjs, clay-state.mjs, typecheck.mjs,
│   │   build-wasm.mjs, py.mjs, overrides.mjs, sandbox-server.mjs, gate.mjs   ✓
│   └── human/
│       ├── lib.mjs, bench.mjs, shots.mjs, env_check.py   ✓
│       ├── bake_bench.mjs, node_worker.mjs   ✓ Phase 2: the worker bake timed and checked against native
│       ├── calibrate_age.py, measures.py, bake_sheet.py   ✓ Phase 2: age anchors, measurement definitions, the sheet
│       ├── rig.py, rig_sheet.py, rom_sheet.py, rig_shots.mjs   ✓ Phase 3: the rig's data, its sheet, range of motion,
│       │                         the clip shots (npm run shots:rig)
│       ├── editor_shots.mjs      ✓ Phase 4: the window's acceptance and shots (npm run shots:editor)
│       ├── import_makehuman.py   Phase 1: .obj/.target readers (numpy), helper strip
│       ├── targets.py            Phase 1: sparse quantised format, region bundles
│       ├── lod.py                Phase 10: level topologies
│       ├── register.py           Phase 4b: wrap onto scans (landmarks + non-rigid ICP)
│       ├── turnaround.mjs        Phase 4b: 5-view studio renders, contact sheets
│       ├── pack.py               Phase 10: Adam's variants into the people pack's format
│       └── contactsheet.mjs      Phase 11: 1,000-DNA batch sheets
│
├── public/data/v1/npc/human/     Phase 1+: packed runtime data (git-ignored, as Clay's public/data)
├── data/edits/                   ✓ world.overlay.json: the sandbox's Save, settings.humans alone (kept in git);
│                                 see "Edits overlay" below
├── docs/
│   ├── Adam/             ✓ PROMPT.md, 00-recon.md, asset-evaluation.md, face-library-plan.md,
│   │                             face-library/release-form-draft.md, ui-spec.md, folder-layout.md, adr/,
│   │                             clay-pin.json, clay-start-state.txt; PLAN.md (after approval)
│   ├── perf/                   ✓ sandbox bench results (Clay's result format)
│   └── worklog/                ✓ one file per session
└── .cache/                       git-ignored: Vite cache, sandbox builds, downloaded sources (after approval)
```

Not in this repository: the face library's raw scans and releases go in a private encrypted store
(`face-library-plan.md` §7).

## Edits overlay (built in Phase 4)

- **Before Phase 4:** the sandbox saved the editor's **whole** `world.json` into `data/edits/` the first time, and
  read it from there after that. From then on, Kobina's later edits in Clay (roads, sky, faces) no longer reached the
  sandbox.
- **Now:** only the key Adam owns, `settings.humans`, is saved, into `data/edits/world.overlay.json`
  (`tools/sandbox-server.mjs OWNED`; a copy of `settings.faces` joins it during the face migration, Phase 5). The city
  edits' POST is answered and not kept. The overlay is kept in git, as Clay keeps its `public/edits/world.json`.
  - When `/edits/world.json` is served, Clay's live file is read and the overlay is laid over it.
  - Every other key is always Clay's live value.
  - The same applies to `city-edits.json`, which Adam doesn't change, so it is always Clay's.
- **Cost:** a merge on each GET in the sandbox server; there is no Clay override.
- **At integration:** the overlay's keys are what Adam adds to Clay's `world.json`.
