# Build "Adam" — a parametric digital-human system for the Clay engine

You are a senior engine/graphics engineer and technical artist. Build **Adam**: a parametric human character system for my game engine **Clay**. It plays the role MetaHuman plays for Unreal. Game teams use it to author game characters and NPCs, and games spawn them at runtime. It must cover the full human range: babies, children, teens, adults and elderly people. It must be fully rigged for posing and animation, and fast enough for crowds.

Read this entire prompt before writing any code. Then do **Phase 0** and stop for my review before Phase 1.

---

## 1. Context you must load first

Clay is the editor and engine of my game **Accra Flight**. It lives in **`~/WebstormProjects/accra-above-1-files`** (package `accra-flight`). **Adam is built in its own repository, `~/WebstormProjects/clay-human`, which reads all of its dependencies from Clay's paths and never writes to Clay (§2).** Everything below describes Clay as you will read it from there. It is one npm package, not a monorepo. Its versions, which you must use exactly: three **0.186.1**, React **19.2.6**, zustand **5.0.13**, postprocessing 6.39.5, TypeScript **7.0.2**, Vite **8.3.3**, Playwright 1.63, Node ≥ 22.12. There is one `tsconfig.json`, and the editor's vendored core is imported as `@sculptor/*` (`src/editor/vendor/sculptor`). There is no unit-test runner in the main package. Checks are `npm run typecheck`, `cargo test` in the wasm crates, the Python tools under `uv`, `npm run shots`, `npm run bench` and the perf-gate script.

Read all of these before you design anything:

1. **`CLAUDE.md`, `ARCHITECTURE.md`, `docs/PLAN.md` (milestone M9, traffic and pedestrians) and the `.claude/skills/` folder.** Load the **perf-gate** skill first, before designing anything that runs in the game, and follow its loop (cost stated before building, measured before and after, budget per preset). The other skills are perf-measure, perf-rust-wasm, perf-gpu, perf-world and **look-check**. The house rules that bind this project:
   - **120 fps on 120 Hz screens and 60 fps on 60 Hz screens, at every preset** (Low, Medium, High, Ultra). The gates are in `.claude/skills/perf-gate/budgets.json`. Draw calls (all passes) ≤ 1,200 on High and ≤ 350 on Low. Main-pass triangles ≤ 4 M on High and ≤ 1 M on Low.
   - **CPU loops over vertices or entities run in Rust compiled to wasm (`wasm/`), in workers, with transferable buffers. TypeScript is glue.**
   - **Shaders are GLSL on a WebGL2 baseline.** WebGPU is used only for what WebGL2 can't do, and only when feature-detected. There is no TSL.
   - Every feature has a field in `Quality` (`src/core/quality.ts`) with a value per preset.
   - The frame loop has no allocation, no shader compile and no GPU readback.
   - Generation is deterministic and seeded, and bumps `GEN_VERSION` when its output changes.
   - Editor input: Ctrl/⌘-click toggles an item in the selection, and Shift-click selects a range only (it never adds).
   - Each session keeps a worklog in `docs/worklog/` and commits only the files it touched. Adam keeps the same habit in its own repo.
2. **The street-life people system as it is today.** Adam replaces and extends it, so it must start from it:
   - **`src/npc/`**:
     - `assets.ts`: the people pack, its levels of detail and 40 baked clips.
     - `materials.ts`: the people's GLSL program. It is skinned on the GPU from a texture of baked clips and instanced from the simulation's snapshot texture by `gl_InstanceID`.
     - `bodyShape.ts`: per-person build and girth in the shader.
     - `faces.ts` and `headMorph.ts`: 16 face slots (men 0–7, women 8–15). Each is a row of numbers in a small float texture, laid over the head as smooth fields from its landmarks.
     - `faceHair.ts`, `fingers.ts`, `clothing.ts` (palettes, outfit kinds and their Accra shares, body variants such as `m_tee` and `lp_f_dress`), `clothLook.ts`, `pose.ts`.
     - `hero.ts`, `heroRig.ts` and `heroRings.ts`: the main character, his ring-sized clothes and his painted skin weights.
   - **`wasm/accra-sim/src/ped.rs`**: the people simulation. `dress()` chooses each person's variant, face, hair slot, colours, `build` and `scale`, and the clips.
   - **`tools/npc/people/*.py`**: the street people's offline build. It produces 8 built variants on **spiderbench's 18-bone rig** (`rig.py`: hips, spine, chest, neck, head, arms, legs, feet and a prop bone). It also produces Kobina's two Sketchfab people (`lowpoly.py`, CC BY 4.0, credited in `ATTRIBUTION.md`), which are rigged onto the same 18 bones and retargeted.
   - **The packing and baking tools:** `tools/npc/pack_models.py`, `mixamo_bake.mjs`, `gait_bake.mjs`, `peopleshots.mjs`, `facesheet.mjs`, `outfitsheet.mjs` and `lifeprof.mjs`.
   - **`tools/npc/hero/*.py`** (the main character from the Men package): `skin.py` (his own rig), `bind.py` (Blender bone-heat weights, run headless), `dress.py`, `uncover.py` and `rings.py`.
   - **`tools/npc/fit/`**: reference-picture overlays.
   - **The Quality fields:** `people`, `peopleRadius`, `lifeDetail`, `peopleBuilt`, `peopleOwn`, `lifeClose`, `playerModel`, `faceShapes`, `hairCards` and `lifeShadows`.
3. **The editor's 3D windows. Adam's editor must be built from the same pieces, so that it feels like a sibling tool, not a separate app.** There are two windows to learn:
   - **The model editor, `src/editor/model/ModelEditor.tsx`.** It works as a studio window and in-game round the model. Its supporting files are `session.ts`, `stage.ts`, `doc.ts`, `glb.ts`, `sculpt.ts`, `remesh.ts` and `looks.ts`.
   - **The People window, `src/editor/ui/HumansLibrary.tsx`.** Its modes are defined in `peopleModes.tsx`: Clothes, Rig, Pose and Animations, with Tab moving to the next mode. Its rig tools are in `src/editor/rig/`: `skeleton.ts`, `paint.ts`, `skeletonView.ts` and `poseRow.ts`.

   Shared by both:
   - the car editor's look (`src/editor/ui/carsLibrary.css`);
   - `Panel` and the panel item builders (`ui/panel/items`);
   - `ViewGizmo`;
   - `CAMERA_TOOLS` / `TRANSFORM_TOOLS` (`src/editor/gizmo`);
   - `UndoRedo` and `saveAll`;
   - `LookPanel` and `ScrubField`;
   - the `@sculptor` context menu, icons and store;
   - `useHoldGame`.

   Document each window's layout, toolbox, mode bar, panels, viewport controls, selection rules, undo and Save path, and how it opens and closes. Also read the face library window (`src/editor/ui/PeopleLibrary.tsx`, `src/editor/modules/faces.tsx`), the hair tab, and how editor modules save into the world edits' `settings` (`src/data/worldEdits.ts`).
4. **My hair system, `src/hair/`.** It is my hair project's card hair (`src/hair/vendor`), placed in the simulation's 16 slots:
   - `slots.ts`, `library.ts` and `street.ts`: the slots, the library and the drawn cards;
   - `scalp.ts`: the scalp maps, the four colours, and `BUILT_FIT`, which fits each head at its crown;
   - `tools/hair/bake.ts`, which bakes the cards onto the street heads (`public/data/v1/npc/hair.bin`).

   Adam must consume this system. Do not rebuild it.
5. **The clothes, shoes and accessories.** These are covered by the separate Wardrobe prompt (`ADAM_WARDROBE_PROMPT.md`). The test garments are in `models/` (zips). Adam defines the **body contract** they fit against (§10).
6. **The render conventions:** where GLSL lives (`src/render/materials`, `src/render/post`, and `src/npc/materials.ts` for the people), the shared uniforms, the shadow passes, and `src/stream/memory`.

Write what you learn to `docs/adam/00-recon.md` in the Adam repo. List every Clay file Adam will import and every Clay file it will need to override (§2.1). If anything in this prompt conflicts with how Clay actually works, **Clay wins**. Flag the conflict in the recon doc and propose an adaptation.

---

## 2. Project setup and ground rules

- **Adam is its own repository: `~/WebstormProjects/clay-human`.** It has its own git history, plan, worklogs and sandbox app. **Every dependency is read from Clay's paths. Adam installs nothing of its own and never writes to Clay.** Clay's path is set in one place: `CLAY_ROOT` in `clay.config.json`, default `../accra-above-1-files`. Every tool reads it from there; no path is hard-coded anywhere else.

### 2.1 How Clay is read

| What | How Adam reads it from Clay |
|---|---|
| **npm packages** (three, React, zustand, postprocessing, Vite, TypeScript, Playwright…) | `node_modules` is a **symlink to `$CLAY_ROOT/node_modules`**, made by `npm run link-clay`. There is no lockfile, and `npm install` is never run in this repo. Binaries (`vite`, `tsc`) come through the symlink, so the versions are Clay's exactly. |
| **Clay's own source** (`@sculptor/*`, `src/editor/ui/*`, `src/editor/rig/*`, `src/npc/*`, `src/hair/*`, `src/core/quality.ts`, `src/render/*`) | Path aliases in `tsconfig.json` and `vite.config.ts`: `@clay/*` → `$CLAY_ROOT/src/*`, and `@sculptor/*` → `$CLAY_ROOT/src/editor/vendor/sculptor/*`, the same alias Clay uses. Vite's `server.fs.allow` includes `$CLAY_ROOT`. **These are imports, never copies.** |
| **TypeScript settings** | `tsconfig.json` `extends` `$CLAY_ROOT/tsconfig.json` and overrides only `include`, `paths` and `outDir`. |
| **Rust** | The `Adam` crate builds with the same toolchain and the same `wasm-bindgen` and `wasm-opt` as Clay. It runs Clay's `tools/build-wasm.mjs` with its own crate list, or a thin wrapper of it. Each crate dependency is pinned to the version in **`$CLAY_ROOT/Cargo.lock`** (or the crate lockfiles under `$CLAY_ROOT/wasm/`). A shared Clay crate, if one is needed, is a `path =` dependency into `$CLAY_ROOT/wasm/`. |
| **Python** | Run under Clay's environment: `uv run --project $CLAY_ROOT/pipeline …`. Adam has no `pyproject.toml` of its own. |
| **Blender** | The same headless invocation as `tools/npc/hero/bind.py`. |
| **Data** | Clay's packs (`$CLAY_ROOT/public/data/v1/npc/*`: the people pack, clips, faces, `hair.bin`) and the test garments (`$CLAY_ROOT/models/`) are read in place. Adam's own outputs go to `adam/public/data/v1/npc/human/`, never into Clay. |
| **Skills and rules** | `$CLAY_ROOT/CLAUDE.md` and `$CLAY_ROOT/.claude/skills/` (perf-gate, look-check and the rest) apply here as written. Load them from Clay's path. Don't copy them. |

**Rules that follow from this:**

- **Never write to `$CLAY_ROOT`.** No edits, no commits, no `npm install`, no `cargo update`, no `uv sync`, no files generated into it. If a step seems to need any of these, stop and ask me.
- **Imported Clay code must not write to Clay either.** Clay's editor saves through `saveAll` and its dev-server routes into Clay's own files (the world edits, packs). In the sandbox, every save path is pointed at Adam's `data/` folder: its own world edits file, with the same format and the same `settings` keys (`humans`, `faces`, `hair`, `hero`). Check this in Phase 0 with a save followed by `git status` in Clay.
- **New dependencies are a decision for Clay, not for Adam.** Because there is nothing of its own to install into, a new npm package, crate or Python package has to be added to Clay. Write the ADR (why it's needed, alternatives, size, licence, runtime or tooling), then ask me. I add it to Clay, or tell you to.
- **Where a Clay file has to change** (the people GLSL program, the pack loader, `ped.rs dress()`, `quality.ts`, the People window's mode list, the world edits settings), Adam does not touch the original:
  - it keeps an **override** in `overrides/<same path as in Clay>`, plus a `.base` file holding the Clay commit and hash of the original it was made from;
  - the sandbox's aliases load the override in place of Clay's file;
  - `npm run check-clay` fails when Clay's original has moved on from the `.base`, so the override is rebased on purpose, never silently;
  - at integration (Phase 12) each override becomes one reviewed diff applied to Clay.
- **Clay will keep moving** (there is already a three r187 upgrade worklog in Clay). `npm run check-clay` runs at the start of every session and in every phase's checks. It records Clay's commit, its `package.json` versions and its lockfile hashes in `docs/adam/clay-pin.json`. It reports any change since the last run and runs `typecheck` against the new Clay. A change is noted in the worklog and handled before other work.

### 2.2 The repo's layout

The layout **mirrors Clay's**, so that integration is a move of folders, not a rewrite. Plain folders, no `@clay/*` packages:

- **`wasm/accra-human/`** (a Rust crate, built as described in §2.1): everything that loops over vertices or entities:
  - morph evaluation and the bake;
  - joint regression and the measurement solver;
  - quantised target decoding;
  - LOD transfer;
  - the face-space projection and identity-safety distance;
  - the population generator;
  - the Wardrobe's fit.

  It runs in a worker with transferable buffers. It must be deterministic across runs and machines (no `HashMap` iteration order, fixed-order float sums). **The `HumanDNA` schema is defined here**, and its TypeScript types are generated from it, with a check that fails when they differ.
- **`src/human/`**: TypeScript glue with no React:
  - the generated DNA types and migrations;
  - the worker protocol;
  - the pack loader;
  - the people-program additions (GLSL strings, following Clay's `src/npc/materials.ts`);
  - the `Quality` reads;
  - the contract types (§10), which the Wardrobe work also imports.
- **`src/editor/human/`**: the editor window (§13), built from Clay's People window and model editor pieces, imported through `@clay/*` and `@sculptor/*`.
- **`apps/sandbox/`**: the dev app (Vite, `npm run dev`). It hosts:
  - the editor window, mounted in the same editor shell Clay mounts it in, imported from Clay;
  - **a street perf scene** built from Clay's own street-life code (`@clay/npc/*`, `@clay/hair/*`), drawing Clay's people pack beside Adam's at each preset's `Quality` values. Performance measured here means something because the street code is Clay's own, not a mock.
- **`overrides/`**: the patched copies of Clay files (§2.1).
- **`tools/human/`**: offline tooling that never ships, run under Clay's `uv` environment:
  - MakeHuman target import;
  - quantising and packing;
  - LOD topologies;
  - face library registration;
  - turnarounds;
  - contact sheets.

  Shot and bench scripts (`.mjs`) go beside it. They follow Clay's `tools/npc/peopleshots.mjs` and `tools/bench.mjs`, and import them where they can.
- **`public/data/v1/npc/human/`**: the packed runtime data, versioned like Clay's `public/data/v1`.
- **`docs/adam/`**: the recon, ADRs, plan, UI spec, perf notes and `clay-pin.json`. **`docs/worklog/`**: session worklogs, as in Clay.
- **Scripts in `package.json`** (scripts only, no dependencies): `link-clay`, `check-clay`, `dev`, `typecheck`, `wasm`, `shots`, `bench` and `gate`. `gate` runs Clay's `.claude/skills/perf-gate/scripts/gate.mjs` on the sandbox's results.

### 2.3 Ground rules

- **Licensing is a hard gate.** Every third-party mesh, target, texture and blendshape set must be listed in Adam's own `ATTRIBUTION.md` (in Clay's format, merged into Clay's at integration, and into the game's credits where its licence asks for that) with its source URL and licence. Rules:
  - CC0 or MIT/BSD-style permissive licences are allowed. CC BY is allowed with attribution, as Kobina's two Sketchfab people already are.
  - **SMPL, SMPL-X, FLAME and anything else with a non-commercial or research-only licence are forbidden.** Do not use them even as a reference for fitting.
  - **MakeHuman assets (base mesh, targets, proxies, skins) were relicensed CC0 in 2020, but MakeHuman's code is AGPL.** You may use the assets. **Never copy MakeHuman or MPFB code.** Reimplement the logic from first principles. Verify the CC0 status of every individual asset pack you pull, because some packs are CC-BY.
- **Determinism:** the same DNA plus the same asset bundle version must always produce bit-identical baked geometry.
- **Face and body data sources:** use only licensed 3D scans with game-use rights, or scans you commission with signed releases (§4.5).
  - **Forbidden:** photos scraped from the web, photos of public figures, and research-only face datasets such as FFHQ, CelebA, VGGFace2 and FaceScape. They are non-commercial, and some were collected without the subjects' consent.
- **No ethnicity sliders.** Skin colour, features and proportions are continuous parameters. Presets are named neutrally (for example "Preset 014"), with designer-editable tags. Population distributions are data, configured by game designers, never hardcoded.
  - The face reference library (§4.5) records each subject's self-described ancestry **as dataset metadata**, used only to audit coverage and to tag preset clusters for designer-made population distributions. It is never exposed as a slider.
- **Minors safeguard:** any character whose age parameter is under 18 always has a mandatory, non-removable base undergarment layer, in the editor and at runtime. The editor must not offer any toggle that removes it.

---

## 3. The data model: `HumanDNA`

One small, versioned, serializable document fully describes a character. Target size: **under 4 KB as JSON and under 1 KB as binary**.

```ts
interface HumanDNA {
  schemaVersion: number;
  assetBundleVersion: string;       // the targets/meshes this DNA was authored against
  seed?: number;                     // for procedurally generated NPCs
  body: {
    age: number;                     // years, 0–100, continuous
    sex: number;                     // 0..1 continuous blend (not a boolean)
    height: number;                  // normalized; editor shows cm
    weight: number;                  // body mass index-like normalized value
    muscle: number;                  // 0..1
    bodyFat: number;                 // 0..1 (independent from weight where plausible)
    proportions: Record<string, number>; // limb lengths, torso, shoulder width, hip width, neck, hands, feet...
    regionalShape: Record<string, number>; // chest, abdomen, glutes, calves, etc.
    measurementsLocked?: Partial<Measurements>; // pins from the measurement UI
  };
  face: {
    presetBlend: { presetId: string; weight: number }[]; // global blend
    regionBlends: Record<FaceRegion, { presetId: string; weight: number }[]>; // local blends
    sculpt: Record<LandmarkId, Vec3>;  // constrained landmark offsets
    asymmetry: number;
  };
  skin: { melanin: number; pheomelaninRatio: number; hemoglobin: number; roughness: number;
          ageDetail: number; freckles: number; moles: SeededLayer; blemishes: SeededLayer;
          makeup?: MakeupLayers; detailMapSet: string; };
  eyes: { irisColor: Color; irisPattern: string; scleraTint: number; pupil: number; limbalRing: number; };
  mouth: { teethSet: string; teethColor: number; teethAlignment: number; tongue: string; };
  nails: { length: number; color?: Color; };
  hair: HairLibraryRef;              // owned by the existing hair system
  facialHair?: HairLibraryRef;
  eyebrows: HairLibraryRef; eyelashes: HairLibraryRef;
  bodyHair: Record<BodyHairRegion, { density: number; length: number }>; colorFromHair: boolean;
  wardrobe?: WardrobeRef[];          // owned by the clothing library
  pins: string[];                    // parameter groups locked against randomize/blend
}
```

- Write a schema with migrations (`migrate(dna, fromVersion)`) and a fuzz-tested validator that clamps to the plausible ranges.
- **Identity must be separate from age.** Face and body identity coefficients are stored age-invariant. Moving the age slider shows the *same person* younger or older, with family resemblance kept, instead of switching to a different face.
- The DNA is the only thing saved. Authored characters are saved in the world edits' `settings`, the way faces (`settings.faces`) and hair (`settings.hair`) are, under a new key such as `settings.humans`, plus `.human.json` files for characters that ship with the game. Baked meshes are cache artifacts, keyed by `hash(DNA, assetBundleVersion, LOD, GEN_VERSION)`.
- **What a street person is today, and how the DNA reaches one.** On the street a person is not a unique mesh. They are drawn as one of a few **variant meshes per level, one draw per variant per level**, and the shader varies each person from a few numbers: build, scale, a face row, a hair slot and colours. Adam keeps that shape, because it is what lets 500 people fit in a frame:
  - A DNA bakes to a **variant**: a mesh at each street level, shipped in the people pack.
  - A DNA can also bake to a **per-person row**: a short vector of identity coefficients that the people program applies in the vertex stage (§11.2).
  - Only the main character, the editor, and people inside `lifeClose` get unique full bakes.

---

## 4. Shape system

### 4.1 Base mesh

- One universal base topology for every age and sex. It must be an all-quad, animation-friendly topology with good edge loops around the eyes, mouth and joints, symmetric, and with a single clean UV layout. Use separate meshes for the eyes, a lacrimal/meniscus layer, teeth (upper and lower), tongue, eyelash cards and nails if needed.
- Start from the **MakeHuman CC0 base mesh and target library**. Its targets already cover age anchors (baby, child, young, old), sex, weight, muscle, height and proportions, which matches this project's needs. During Phase 0, evaluate whether it is good enough for the hero quality bar. If it is not, propose either a retopology that keeps correspondence (transfer the targets through a wrap) or a different CC0 base.
- Strip all helper and proxy geometry from the runtime mesh. Keep it only in tooling, where it may be useful for clothing fitting.

### 4.2 Morph evaluation

- Convert every target offline into a **sparse binary format**: a uint16/uint32 vertex index plus an int16-quantized delta with a per-target scale. Pack them into region-grouped bundles that can be lazy-loaded. Budgets: **the editor target library is 25 MB or less compressed. The runtime needs only the baked meshes plus the expression and corrective targets, 3 MB or less.**
- Macro parameters (age, sex, weight, muscle, height) use **multilinear interpolation between anchor targets**, the way MakeHuman's macro system works. Age anchors are piecewise across about 0, 1, 2–3, 6, 11, 15, 25, 50 and 90 years, so infant proportions (a head about 1/4 of body height) and adult proportions (about 1/7.5) are both correct. Add anchors where the base library is too coarse, especially for babies and toddlers.
- **Two evaluation paths:**
  1. **Editor (interactive):** evaluate in the vertex stage from a **morph texture** in WebGL2 GLSL. The active targets' deltas are packed into a float texture, and their weights go in a uniform array or a small texture. This is how `headMorph.ts` already drives the faces. Sliders must update at the screen's rate with hundreds of active targets. Don't use a compute pass: WebGL2 has none, and WebGPU is optional here.
  2. **Bake (commit / spawn):** evaluate in **`wasm/accra-human` in a worker** into a static mesh, then recompute normals and tangents there. **At runtime, identity morphs are always baked. Only expression and corrective blendshapes stay live.** The one exception is the street crowd's small per-person identity row (§11.2).
- **Plausibility constraints:** the parameter space has soft bounds learned from presets (a Mahalanobis distance in PCA space). Randomize and blend stay inside it. The editor shows a subtle "outside typical range" indicator rather than refusing the edit.

### 4.3 Face authoring

- **Preset library:** head presets built from the **face reference library** (§4.5). Each preset is a set of coefficients in the face space, not a unique mesh, so it stays in the shared parameter space. Every preset is a blend of at least 3 identities and passes the identity-safety check.
- **Blend tool:** the user puts up to 3 presets in slots around the viewport, then drags a face region (brow, eyes, nose, cheeks, mouth, jaw, chin, ears) toward a slot to blend that region locally. A global mode blends the whole head. Region masks get feathered falloff so seams are invisible.
- **Transform tool:** broad moves, scales and rotations of features (eye spacing, nose position, mouth width, jaw angle) through on-face handles.
- **Sculpt tool:** fine edits through **landmark manipulators** shown on the face. Each landmark drives a solve back into target weights (least-squares with regularization toward the plausible space), never raw vertex pushing. This keeps every face inside the parameter space, so it stays riggable, expressible and compatible with clothing and hair.
- Symmetry on by default, with an asymmetry amount.

### 4.4 Body authoring

- **Semantic parameters:** height, weight, muscle, body fat and regional sliders.
- **Measurement inputs in real units:** height, chest/bust, waist, hips, inseam, arm length, shoulder width, neck, head circumference, hand and foot length. Solve the parameters to hit the requested measurements.
- **Pin/lock groups:** pin the measurements or parameter groups that must not change while editing others. Randomize respects pins.
- Measurements are always visible in a readout, and the same numbers are exported through the body contract (§10).

### 4.5 Face reference library: the source of human-ness and beauty

Faces that look human come from real human variation, not from sliders invented by hand. So build a **face reference library of 240 adult identities**: real people, captured in 3D, used only as statistical input. **No shipped face is ever a copy of one person.**

**Composition target** (self-described ancestry, recorded as metadata only):

| Group | Men | Women | Total |
| --- | --- | --- | --- |
| African (cover West, East, Central and Southern Africa, and the diaspora) | 70 | 70 | 140 |
| European | 40 | 40 | 80 |
| Asian (cover East, South-East and South Asia) | 10 | 10 | 20 |
| **Total** | **120** | **120** | **240** |

- Spread each cell across ages 18–80, and across body builds, skin tones and facial-hair states.
- **Children and infants are never scanned.** Young faces come from the age model (age targets applied to adult identity coefficients, §3), which also gives family resemblance across ages.

**Sources, in order of preference:**

1. **Licensed scan libraries** with game-use licences, for example:
   - [Triplegangers](https://80.lv/articles/create-realistic-3d-digital-humans-with-this-enormous-database) (over 1,340 face identities, with expressions).
   - Ten24's [3D Scan Store](https://www.3dscanstore.com/studios-and-commercial-customer-information), including its SP-6M dataset of [82,390 scans of 7,420 individuals, 501 of them retopologised on shared topology](https://80.lv/articles/3d-scan-store-creators-present-largest-database-of-high-resolution-human-head-scans).
   - Individual photogrammetry heads sold [per scan with standard and extended commercial licences](https://deep3dstudio.artstation.com/store/oBvv2/asian-male-20s-head-scan-042).

   Check every licence for real-time game use, derivative and statistical use, and sale volume.
2. **Commissioned scanning sessions** for any cell the libraries can't fill. Expect this for much of the African quota. Use a photogrammetry studio, or a rig you hire, in Ghana and/or the UK. Every subject:
   - signs a **model release** granting digitisation, statistical use and derivative faces in commercial games;
   - is paid;
   - is 18 or over, with ID checked.

   Store releases with the scan id; no release, no scan.
3. **Never:** scraped photos, social-media images, public figures, or research-only datasets (§2).

**Capture specification** (also the acceptance criteria for purchased scans):

- Neutral expression with the eyes open.
- Hair covered with a skull cap, or captured separately so the scalp shape is visible.
- Cross-polarised albedo, ≥ 8K in UV after transfer.
- ≥ 1 mm geometric accuracy; ears and back of head complete.
- Optional: 10–20 FACS expressions per subject to drive expression transfer (Triplegangers and SP-6M include expression sets).

**Reference images:** every identity gets a **standard turnaround rendered from its registered scan**, under one studio light rig and camera at fixed focal length and distance: front, ¾ left, left profile, right profile and back of head. Store them as contact sheets per cell. These are the artists' and QA's reference images; they're consistent because they come from the scans, not from photos.

**Pipeline (Phase 4b):**

1. **Ingest:** scan + metadata (sex, age, self-described ancestry, region, consent id, licence id) into a private, access-controlled store. Raw scans never ship and never enter the game build.
2. **Register:** wrap the universal topology onto each scan (landmarks + non-rigid ICP), giving full vertex correspondence. Transfer delit albedo, normal and displacement detail into the shared UV layout.
3. **Build the face space:** PCA over the 240 registered heads (shape), and separately over albedo (in melanin/hemoglobin terms) and micro-detail.
   - Keep the **asymmetry components**: real faces are asymmetric, and perfect symmetry reads as artificial.
   - Store the per-identity coefficients; they are the presets' raw material.
4. **Make presets:** blend **at least 3 identities** with weights (MetaHuman-style blending, §4.3), or sample within Mahalanobis distance D ≤ 2.5 of the population or of a designer's chosen cluster.
5. **Identity-safety check:** every preset, and every face generated at runtime, must sit at least d_min (in standardised face-space units, calibrated in Phase 4b) from every source identity.
   - Faces closer than d_min are rejected or pushed away along the direction from the nearest source.
   - A face that resembles a real subject only ships if that person's release includes likeness use.
6. **Mix and match:** in-between faces come from preset blending, region blending (nose from one blend, jaw from another) and PCA sampling. All of these stay inside the plausible space by construction.

**Beauty and human-ness: make them measurable, not guessed.**

- **Human-ness:**
  - statistical plausibility (D in range);
  - real skin micro-detail from the scans;
  - kept asymmetry;
  - eyes, eyelids, tear line, teeth and lip-corner quality (§7 and §9);
  - idle life (blinks, saccades);
  - expressions transferred from real scanned expressions where available.
- **Beauty:**
  - Faces built from averages of several people tend to be rated more attractive than individuals (the "averageness" finding in face-perception research), and symmetry and clear, even skin also raise ratings.
  - Provide a **refine** control that pulls a face part-way toward its local cluster mean and toward symmetry. It stays bounded so faces never collapse to one look.
  - Ship hero-quality presets **in every group**, so attractiveness isn't defined by one population's features.
- **Perceptual QA panel:** before release, a diverse panel of human raters (balanced across the library's groups) scores a random sample of generated faces from each group for "looks like a real person" and "attractive", on 1–7 scales.
  - Faces or presets below threshold are fixed or removed.
  - Track scores per group and fix any group that scores consistently lower.

---

## 5. Skeleton, skinning and rig

### 5.1 Skeleton

- **Two tiers, one skeleton definition.**
  - **The full rig**, specified below, is used for the editor, the main character and the `lifeClose` people.
  - **The street rig** is the existing **18 bones of `tools/npc/people/rig.py`**: spiderbench's rig plus the `prop` bone, with finger shapes from `src/npc/fingers.ts`. The 40 clips baked into the people's clip texture (`ped.rs C_*`, `ANIM_BAND`), Mixamo's walks, the gait-baked head-load walks and spiderbench's idles all play on this rig today, and they must keep working with no re-authoring.
  - Provide a **reduction map** from the full rig to the 18 bones: each full bone names the street bone it folds into, and its weights are summed onto that bone, the way `lowpoly.py` already sums the Mixamo skeleton.
  - An Adam street variant is skinned to the 18 bones and placed in the rig's rest pose (arms at the sides). Its own proportions get their own skeleton, retargeted the way `pack_models.py` retargets the Sketchfab people.
- Use a humanoid hierarchy whose bone names map 1:1 to the **VRM 1.0 humanoid / Mixamo conventions**, so retargeting existing animation libraries is trivial. The `models/` Mixamo characters (`Ch01`, `Ch06`, `Ch28`) and `tools/npc/mixamo_bake.mjs` already rely on this. Provide the mapping tables, including to the 18-bone rig.
- Core: pelvis/root, spine ×3–4, neck ×2, head, clavicles, upper and lower arms, hands, full fingers (3 phalanges plus metacarpals for the ring and pinky to allow hand cupping), thighs, calves, feet, toes (a ball joint plus an optional individual-toes set at the editor level).
- **Twist and helper bones:** upper arm, forearm, thigh and calf twist, plus helpers for the shoulder, elbow, wrist, hip, knee and glutes to preserve volume.
- Face: a jaw joint, eye joints, a tongue chain and eyelid helpers. Everything else on the face is blendshapes (§6).
- Budget: about 70 core body joints, about 40 helper/twist joints, and the face joints. **No more than 4 skin influences per vertex at the close level and below. 8 are allowed at the editor level only around the face and shoulders, if measurably needed.** The street levels use the 18-bone rig (above).

### 5.2 Fitting the skeleton to any body

- **Joint regressor:** each joint position is a fixed sparse weighted average of mesh vertices, computed offline once. When the body morphs, regress the joints from the baked vertices. This makes a newborn and a 2 m adult share one skeleton definition with correct proportions.
- Skin weights live on the universal topology, so they are authored once and valid for every character.
- Bone orientation (rest pose) is recomputed per character and stays consistent: the same axis conventions for every DNA.

### 5.3 Deformation quality

- Use **pose-space correctives** driven by pose readers (RBF or swing-twist readers) for the shoulders, elbows, wrists, hips, knees, glutes and neck, so there is no candy-wrapper twist and no collapsing elbows.
- Use dual-quaternion or blended linear/DQ skinning only if the people program can afford it, and measure first. It reads three texels per bone per frame from the clip texture now. Default to linear blend skinning plus correctives plus twist bones.
- Skin weights for the full rig are authored once on the universal topology. Blender bone heat, run headless the way `tools/npc/hero/bind.py` does, is an acceptable first pass before hand-painting. The People window's Rig mode (`src/editor/rig/paint.ts`) is the place to paint them, and its patch format (`heroRig.ts`) is the model for saving painted weights.
- Correctives are sparse and evaluated only at the editor and close levels.

### 5.4 Control rig and posing

- **IK:** two-bone IK for arms and legs with pole vectors, foot IK with ground alignment, hand IK for props, a spine solver (FABRIK or CCD with constraints), and head/eye look-at with natural saccades and blink coupling.
- **FK/IK switching** per limb, with matching.
- **Joint limits** per age band, so a baby's range of motion differs from an elderly person's.
- **Editor posing mode:** extend the People window's **Pose** mode; do not build a second one. It already turns a bone by gizmo or by its numbers, drags a hand, a foot or the hips, mirrors and copies sides, and saves poses by name (`src/editor/rig/skeleton.ts`, `poseRow.ts`, `poseItems`). Add what the full rig needs: fingers, twist, face joints, FK/IK switching and joint limits by age.
- **Retargeting** across proportions: scale root motion and translation by leg-length ratio, and preserve foot contacts. Animations authored on an adult must work on a child.
- **IK runs where its loop is.** Per-person IK for the crowd (foot planting on kerbs, for example) belongs in the simulation's Rust (`ped.rs` already handles kerbs). The main character's and the editor's IK may run in TypeScript when it is a handful of chains, but measure it.
- **Runtime API** (for the main character and the close people; the street crowd is driven by the simulation, not by calls per person):
  ```ts
  human.pose.setIK('handL', target, { weight, pole });
  human.pose.lookAt(worldPos, { eyesOnly?: boolean });
  human.anim.play(clip, { layer, blendIn });
  human.face.setExpression({ jawOpen: 0.4, mouthSmileLeft: 0.7 });
  human.face.playViseme(sequence);
  ```

---

## 6. Facial expressions

- The public expression API is the **ARKit 52 blendshape set** (so it works with phone and face capture) plus **visemes** for lip sync (map them to the standard ~15 viseme set).
- Internally, use **FACS action units** with combination correctives for common pairs (for example, smile plus jaw open, or brow raise plus eye wide), so combined expressions don't break.
- Expression targets must be authored or transferred **onto the universal topology once**, then adapted per character. Use a deformation-transfer step that runs at bake time, so a wide face and a narrow face both get correct expressions. Source shapes must be CC0 or permissively licensed. If none are good enough, document what has to be authored by an artist and provide the tooling to import it.
- **Wrinkle maps:** 2–3 wrinkle normal maps (for compression and stretch regions such as the forehead, crow's feet, nasolabial fold and neck) blended per region by the expression weights in the skin shader. Intensity scales with age.
- **Expression presets:** neutral, happy, sad, angry, fear, surprise, disgust, contempt, pain, effort, sleepy, plus an intensity slider. Also provide **idle face life**: blinks, micro-saccades and subtle breathing in the face and chest, all cheap and LOD-gated.
- Babies and children use the same rig with age-scaled intensity limits.
- **Expressions on the street.** The full ARKit set lives at the close level and on the main character only. At the near and middle levels, a street face shows what it does today (blinks and the talk clip's mouth), driven from a few channels in the person's record. At the far level, it shows nothing. Each of these channels is a `Quality` field, measured before it lands.

---

## 7. Skin and materials

- **Skin colour model:** a physically motivated melanin (eumelanin/pheomelanin) plus hemoglobin parameterization, mapped to albedo through a precomputed LUT. Every human skin tone is reachable continuously. The editor also has a 2D picker over that space, and a sampler for picking a colour from a reference image.
- **Layered shading:**
  - Base albedo comes from a shared low-frequency template texture tinted by the melanin and hemoglobin model. There are **no unique full-res textures per NPC**.
  - Tiling **micro-detail normal and roughness maps** by region, with age-driven blending (pores, fine lines).
  - **Regional variation masks:** redness around the nose, cheeks, ears and knuckles, under-eye darkening, lip colour, palms and soles lighter.
  - **Seeded procedural layers:** freckles, moles, blemishes, age spots, vitiligo and scars as decal or atlas layers, driven by DNA seeds.
  - **Makeup layers:** eyeshadow, liner, blush, lipstick and foundation, each with colour, opacity and roughness.
  - A **subsurface approximation** that fits the frame budget: a pre-integrated skin LUT or wrap lighting for most people, and an optional screen-space SSS for the main character only. Screen-space SSS is a pass, so it needs its own `Quality` field and a measured cost, and it belongs in `src/render/post`. Dual-lobe specular. A sheen or peach-fuzz rim term.
- **Age-driven skin:** baby skin is smooth with higher subsurface and pinkness. Elderly skin has more roughness variation, wrinkles, thinner-skin redness and age spots.
- **Eyes:** a refractive cornea (or a parallax iris for lower LODs), iris pattern textures plus colour, a limbal ring, sclera veins and tint, a tear meniscus and a wet specular term, and eyelid shadowing (ambient occlusion on the eye).
- **Teeth and mouth:** shade and alignment variation, gum colour, an occlusion term for the mouth interior. Babies have no teeth and children have mixed dentition: teeth sets are age-driven.
- **Write the materials as GLSL on WebGL2, extending the people program in `src/npc/materials.ts`.** It is a standard material with injected chunks, so the sun, received shadows, haze and the post chain treat people like everything else.
  - **Program count must stay bounded:** features are uniforms, branches or texture switches, never new programs. Programs compile at load, never in the frame.
  - **Follow the program's existing rules:**
    - instances come from the snapshot texture by `gl_InstanceID`;
    - nothing is written per instance on the main thread;
    - the painted face sheet is fetched only at the nearest level;
    - the far level carries colour per vertex.
  - **Each new texture fetch per pixel or per vertex goes in the perf-gate's cost note,** with what it scales with (people near, screen pixels).
- The existing per-person look (`clothing.ts` palettes, `clothLook.ts` wax prints, the skin index the simulation picks) is replaced, not duplicated. The melanin/hemoglobin model above takes over the skin index, and `ped.rs` picks melanin values from a distribution instead of a palette slot.

---

## 8. Hair (existing system) and body hair

- **Head hair** comes from my hair system in `src/hair/`. It is card hair in 16 slots, baked onto the heads by `tools/hair/bake.ts` into `hair.bin`, drawn by `src/hair/street.ts` within `hairCards`, with the scalp map under it and beyond it (`scalp.ts`). **Eyebrows, eyelashes and beards** are the face kit's (`src/npc/faceHair.ts`, `tools/npc/people/facehair.py`). Adam provides:
  - **A scalp and face binding surface** derived from the baked mesh: UV and barycentric anchors on the universal topology, so hair follows any head shape without refitting by hand.
    - Today a head is fitted to a style **at its crown**, with one scale per sex (`BUILT_FIT` in `scalp.ts`).
    - Adam must give the hair bake a per-head fit at least as good: its crown, its scale and, better, the anchors.
    - Phase 8 must also decide how the cards follow a head that the shader reshapes per person. A row's head fields would move the skin but not the cards unless the cards read the same fields.
  - **Shared colour:** hair, eyebrows, facial hair and body hair can all derive from one melanin-based hair colour (eumelanin, pheomelanin, and a grey fraction with age), each with optional overrides. This maps onto the hair system's four colours (`hairBaseColor`, `hairGreys`) without replacing them.
  - **An LOD handshake**, so the hair switches level in step with the body. The cards draw within their range; the scalp map draws beyond it and under a cap or a head load.
- **Body hair** (new, built here): define regions (forearms, upper arms, chest, abdomen, back, legs, and so on), each with density, length and direction maps on the universal UVs.
  - Editor and close levels: short strand cards or a shell-texture approach, chosen by benchmark. Cards can reuse the hair system's card baking and program.
  - Near level and beyond: baked into the skin as an albedo and normal overlay only, or nothing at all, as the gate decides.
  - Body hair defaults are age-aware (for example, vellus-only for children).

---

## 9. Eyes, mouth and other small parts

Eyes, teeth, tongue and nails are separate meshes with their own simple LODs. Eyes and teeth become part of the face texture or of vertex colour from the middle level on; the near level keeps simple eye shapes, as the Sketchfab people have now (their `SCLERA` and `EYE` regions). The eye socket, eyelids and caruncle must seal against the eyeball with no gaps at any face shape or expression; add an automated check for this.

---

## 10. Body contract for clothing, shoes and accessories

Define it in `src/human/contract.ts` (types) and in the packed body data under `public/data/v1/npc/human/`. The Wardrobe work (`ADAM_WARDROBE_PROMPT.md`) builds against it. The garment fitting done today in Python (`tools/npc/people/clothes.py` for the street people, `tools/npc/hero/dress.py`, `uncover.py` and `rings.py` for the main character) is what the contract replaces. Read them for the problems they already solved: hidden skin, opening tears, hems on a sprint.

- **Measurements** (§4.4), in real units, with a version.
- **Landmarks:** named surface points (for example, neck base, shoulder tips, bust points, waist line, hip line, knee, ankle, wrist, ear lobes, crown), each given as a barycentric location on the universal topology.
- **Sockets:** attachment transforms for the head, eyes (glasses), ears (earrings), neck, wrists, fingers (rings), hands (props), hips/belt, back and feet. Sockets are regressed like joints.
- **Garment binding:** a garment authored on the neutral body is bound per vertex to the body surface (closest triangle plus barycentrics plus normal offset). Body morphs propagate automatically, with a collision-push pass for tight fits. Provide this as a utility the clothing library calls.
- **Hide masks:** each garment declares which body regions it fully covers. Those body triangles are culled at runtime, which improves performance and removes poke-through.
- **Shoes:** shoes declare a heel height and a toe-box shape. The rig adjusts foot and ankle pose and pelvis height, and the body hide-mask removes the toes.
- **Mandatory base layer** for under-18 characters (§2).

---

## 11. LODs and runtime performance

**Load the perf-gate skill before designing anything in this section.** Every number below is a starting budget to be checked against what the gate leaves free at the measured poses, not a promise. Measure on the development machine (Apple M3 Pro, Chromium) in **the sandbox's street perf scene** (§2.2), which runs Clay's own street-life code at each preset's `Quality` values. Run `npm run bench` and gate the results with `npm run gate` (Clay's `gate.mjs`). Every "before" is the sandbox drawing Clay's current people; every "after" is the same scene with Adam's. **The numbers that count in the end are Clay's own `npm run bench` after integration (Phase 12).** If the sandbox and Clay differ by more than 10% on the same scene, stop and find out why: the sandbox is wrong somewhere. Low and Medium are scaled for slower hardware by the factors in the skill's `references/budgets.md`.

### 11.1 Levels and budgets

Adam fits the street's existing levels rather than inventing new ones. The levels, and the triangle counts a person shows on each today (from `quality.ts`, as packed on 19 Nov 2026), are:

| Level | Used for | Today's person | Adam budget | Bones | Live face | Material |
|---|---|---|---|---|---|---|
| Editor / main character | the editor window, `playerModel` | the main character's pack | 35–50k | full rig, ≤ 8 influences round the face and shoulders | ARKit 52 + correctives | full skin, optional SSS pass, wrinkle maps |
| Close (`lifeClose`, within 5–7 m on High/Ultra) | a handful of people at most | 16.7k–26.1k (Loop-subdivided Sketchfab) | 15–25k | full rig reduced to ≤ 4 influences | expression subset, visemes | skin without SSS, wrinkle maps |
| Near (`lifeDetail` ≥ 2, within 13–20 m) | 6–8 variants | 4.65k–7k | ≤ 7k | 18-bone street rig | blink, talk | skin, face sheet fetch |
| Middle (`lifeDetail` ≥ 1, within 30–70 m) | 4–8 variants | 0.97k–1.6k | ≤ 1.6k | 18-bone street rig | none | simplified skin |
| Far | 2 variants on Low | ~240–450 | ≤ 450 | 18 bones, one bone and frame read | none | colour per vertex |

**The preset caps stay as `quality.ts` has them:** at most 60, 150, 320 and 500 people (Low, Medium, High, Ultra), within `peopleRadius` 140, 200, 280 and 340 m. Draws are one per variant per level in view, plus the face-hair draw and the cast shadow where `lifeShadows` asks for them. **An Adam feature may not raise the people's draw count, triangle count or per-vertex texel fetches at a preset without the gate's numbers showing room for it.**

**Other targets:**

- **Editor:** one editor-level character with sliders live at the screen's rate, and slider to pixel in one frame or less on the morph-texture path.
- **Bake:** baking one DNA to every level in the `accra-human` worker takes ≤ 50 ms at the median on the development machine (≤ 110 ms with the ×2.2 M1 factor). It never runs on the main thread.
- **Main thread:** no per-person work in the frame. People enter the GPU through the simulation's snapshot texture, as now.
- **Memory:** report the pack's added bytes for each level, the way `quality.ts` reports today's: 1.8 MB for the near people, 1.9 MB for the close file. Unique near bakes cost ≤ 2 MB of GPU memory each, and there are few of them.

### 11.2 Strategies (implement and benchmark them; don't assume)

- **Precomputed level topologies** with stable vertex correspondence to the editor level, built offline in `tools/human/`. Morphs, skin weights and joint regressors are transferred to each level, so every level is baked from the same DNA. **No runtime decimation.**
- **Variants for the crowd.** Cluster the designer's population into N **archetype variants** per sex and age band. These are the people pack's variants: they replace the 8 built and 2 Sketchfab bodies, one draw each per level. Per-person variety on top of the variant comes from:
  - **What the shader already does:** `scale` (height), `build` (`bodyShape.ts` girth), the face row (`faces.ts` / `headMorph.ts`), the hair slot and colours.
  - **What Adam adds:** a small **identity row**, which is the person's first k body and face PCA coefficients. Its basis is k delta textures per variant, applied in the vertex stage at the near and middle levels only (the far level ignores it). Choose k by measurement, starting from 4–8.

  The face rows replace today's 16 hand-tuned face slots with N face-library faces (§4.5, §12). It stays a small float texture, written only on a change.
- **GPU skinning from the baked clip texture everywhere.** Animation LOD is already the simulation's job, so leave it there. Skip correctives beyond the close level.
- **The far level keeps one bone and one frame per vertex,** as now. Impostors are not needed unless the gate shows the far people costing too much.
- **Texture strategy:** texture arrays and atlases for the skin templates and detail maps, fetched only at the levels that use them. No unique textures per person, except for the main character.
- **Hide masks** from clothing (§10) cut the triangles a person shows. The mesh still carries what a person doesn't wear (footwear, for example), which costs vertices but no pixels, as `lifeDetail`'s note says.
- **Workers:** the bake, joint regression and measurement solve are in `wasm/accra-human`, with transferables. Follow the perf-rust-wasm skill.
- **Streaming:** the editor's target library lazy-loads by region, in the editor only. The game ships only the pack.

Add Adam's lines to the existing profilers (`tools/npc/lifeprof.mjs`, perf-measure) rather than building a new panel. Report people by level, the bake queue, triangles by level, the skinning share of the frame, and texture bytes.

---

## 12. Population generator (NPCs)

- `generateHuman(seed, distribution): HumanDNA` lives in `wasm/accra-human`, with a TypeScript wrapper. Distributions are designer-authored data:
  - an age histogram and a sex ratio;
  - a height/weight/muscle covariance;
  - a skin distribution over the melanin space;
  - preset pools;
  - body-hair and facial-hair probability by age and sex;
  - wardrobe pools.

  Sampling happens in the plausible PCA space, so generated people look natural, and it respects designer pins.
- **On the street, the simulation chooses.** `ped.rs dress()` already picks each person's variant, face slot, hair slot, colours, `build` and `scale` from seeded data, and the share of each outfit kind (`clothing.ts OUTFIT_KINDS`). Adam's generator feeds it:
  - the archetype variants and their weights;
  - the face rows and their weights;
  - the identity-row distribution;
  - the melanin distribution.

  `dress()` keeps doing the picking per person, deterministically from the seed, so street life stays reproducible. Bump `GEN_VERSION` when the output changes.
- **Faces** are sampled from the face reference library's space (§4.5). A distribution can weight the library's tagged clusters, for example an Accra street drawing mostly from the African cluster. Every sampled face passes the identity-safety check before use.
- **Children.** `ped.rs` already makes children of about 5 to 12 years old (1.05–1.4 m), drawn on a built body. Adam gives them bodies of their own age, and the minors safeguard (§2) holds for them too.
- **Batch mode:** generate 1,000 DNAs and render a contact sheet, following `tools/npc/facesheet.mjs` and `outfitsheet.mjs`, so designers can audit variety and spot repeated faces. Include a "minimum face distance" option so a crowd has no near-duplicates.
- **Close people:** when someone comes inside `lifeClose`, their unique close bake is requested from the worker. Until it arrives they show their variant, so nothing pops or waits.

---

## 13. Editor UI: the Adam window

**Shell.** Build it from the **People window's** pieces (`src/editor/ui/HumansLibrary.tsx`, `peopleModes.tsx`) and the **model editor's** (`src/editor/model/ModelEditor.tsx`). It should be a window over the editor, in the car editor's look (`carsLibrary.css`), with:

- the toolbox under the picture: `CAMERA_TOOLS`, plus `TRANSFORM_TOOLS` where a mode needs them;
- the mode bar at the top right, with undo, redo and Save (`UndoRedo`, `saveAll`);
- panels built with `Panel` and the `ui/panel/items` builders (`section`, `slider`, `select`, `toggle`, `button`, `custom`), `ScrubField` for numbers, and `LookPanel` for materials;
- `ViewGizmo` in the corner;
- the `@sculptor` context menu and icons.

Orbit, pan, zoom and F to frame behave as they do in the People window. Esc closes, and Tab goes to the next mode. Selection follows the house rule: Ctrl/⌘ toggles, Shift selects a range only.

Decide in the UI spec whether Adam is **new modes in the People window** (Body, Head, Skin, Eyes, Hair, Wardrobe, beside the existing Clothes, Rig, Pose and Animations) or **a sibling window** that shares those modes' components. Default to new modes in the People window if the left list of people can become the list of characters. Where the existing pieces lack a pattern described here, add it as a reusable piece in `src/editor/ui/`, not as a one-off.

**Layout:** follow the MetaHuman Creator pattern, adapted to those pieces.

- **Top bar:** Save · Bake · Preview level · Randomize (respects pins) · A/B snapshot compare · Export · Undo/Redo · Help.
- **Modes** (the mode bar). Each mode opens a **tool palette**, and the selected tool's **properties appear below it**. The modes:
  - **Presets:** a grid with tags and search, and "start from preset".
  - **Body:** Blend · Parameters · Measurements.
  - **Head:** Blend · Transform · Sculpt · Teeth & Eyelashes. This **supersedes the face library's modal** (`PeopleLibrary.tsx`). The existing face numbers migrate to the new face space; see §16, Phase 5.
  - **Skin:** Tone · Detail & Age · Marks (freckles, moles, scars) · Makeup.
  - **Eyes.**
  - **Hair:** hosts the existing hair tab and library (`src/editor/ui/hairTab.tsx`, `modules/hair.tsx`) for head hair, plus the face kit's brows, lashes and beards, with a shared colour.
  - **Body Hair.**
  - **Wardrobe:** the Wardrobe prompt's panel. It grows out of the existing Clothes mode.
  - **Rig · Pose · Animations:** the existing modes, extended (§5.4).
  - **Expression:** expression presets and the ARKit sliders.
  - **Levels & Performance:** triangles and bytes per level, and a budget warning against the `Quality` caps.
  - **Export:** the pack, glTF/VRM, and `.human.json`.
- **Center viewport:**
  - a **status overlay** (triangles, level, bake state, texture bytes);
  - a **context hotkey overlay** that changes with the active tool;
  - **tool-specific in-viewport controls:** the blend slots around the head, the landmark manipulators for sculpting, and the measurement guides for the body.
- **Viewport toolbar:**
  - **Preview material:** Skin · Clay (neutral grey for reading shape) · Topology (wireframe).
  - **Lighting:** Studio (default; the model editor's studio, `src/editor/model/studio.ts`), plus the game's own sun and sky at chosen times of day. **Hold L and drag to rotate the light.**
  - **Camera framing presets:** Face · Body · Far · Hands · Feet, with smooth transitions.
  - **Lens presets:** 35 / 50 / 85 / 100 mm, with a portrait-length default for face work.
  - **Level preview:** editor, close, near, middle, far, or "as the game would at this distance". The People window already draws people as the game does (`src/editor/peoplePreview.ts`); reuse that.
  - **Preset preview:** Low, Medium, High, Ultra, so I can see what each preset shows.
  - **Toggles:** skeleton, joint regressor, hide masks, hide hair, hide clothing.
- **Bottom bar:** the Animations mode's transport (`Transport` in `peopleModes.tsx`), with the game's 40 clips plus a ROM test and an expression cycle, so authors can check deformation while editing.
- **In-game editing:** like the model editor, the same panels can work round a person in the game world, with the game held (`useHoldGame`). This is optional for v1, but the UI spec should say what it would take.

**Interaction rules:**

- **Every slider** has numeric entry, a reset to default, a pin toggle and a keyboard step. Scrubbing previews live; release makes exactly one undo entry.
- **Age slider:** live preview, identity preserved (§3).
- **Pins** show as a lock icon on parameter groups and measurement fields.
- **A/B compare:** snapshot the current DNA, then toggle or split the screen against it.
- **Long operations** (bake, level generation, export) run in the worker, with progress in the status overlay. The window never freezes.
- **Saving** writes to the world edits' `settings` (§3) through `saveAll`, as the faces and hair do. In the sandbox that is Adam's own world edits file (§2.1); after integration it is Clay's.
- **Accessibility:** full keyboard navigation, focus states and readable contrast in the editor's theme.

Produce a **UI spec with wireframes** (`docs/adam/ui-spec.md`; ASCII or Mermaid is fine) mapping each MetaHuman pattern to the existing editor piece that implements it, with new pieces marked as new. Get my sign-off before building the window.

---

## 14. Game integration

Accra Flight has no entity-component system for people. Street people live in the simulation (`wasm/accra-sim`) and are drawn by `src/npc/life.ts` from its snapshot. Adam connects to the game at the places below. **During development each one is an override in Adam (§2.1), exercised in the sandbox. In Phase 12 each becomes one reviewed diff to Clay.**

- **The pack:** `tools/npc/pack_models.py` (or a `tools/human/pack.py` that it calls) writes Adam's variants, levels, identity bases and face rows into `public/data/v1/npc/`, and `src/npc/assets.ts` loads them. The old built and Sketchfab variants stay loadable behind a `Quality` switch until Adam's pass the look-check and the gate.
- **The simulation:** `ped.rs dress()` takes Adam's tables (§12).
- **The people program:** `src/npc/materials.ts` gains the identity row, the skin model and the new face rows (§7, §11.2).
- **The main character:** he can be an Adam DNA, baked at the editor level, with his clothes from the Wardrobe work, replacing the `tools/npc/hero` build only when the result is at least as good in the look-check.
- **Characters that ship:** `.human.json` files (the DNA plus optional default pose and expression). They are diffable, so they go in git.
- **Export:** glTF 2.0 with morph targets and skin, with VRM 1.0 as an option, for use outside the game.

---

## 15. Testing and QA

The repo has no unit-test runner in its main package. Test where the code is:

- **Rust (`cargo test` in `wasm/accra-human`):**
  - the DNA's maths, morph evaluation, quantisation error bounds, joint regression and the measurement solve;
  - determinism (a hash of the bake, equal across runs);
  - the reduction to the 18-bone rig.
- **Fuzz, in Rust:** 10,000 random DNAs across the whole age range. Check for:
  - no NaNs and no inverted or degenerate triangles;
  - bone lengths > 0 and correct joint order;
  - no eye/socket gaps;
  - sockets inside their body regions;
  - bake determinism.
- **TypeScript:** `npm run typecheck` is clean. Schema migrations get a small check script under `tools/human/` run with Node, or the hair vendor's test setup if an ADR justifies adding it.
- **Python tooling:** check scripts under `uv`, in the style of `tools/npc/hero/hemcheck.py`. Each writes a picture and numbers, never just "ok".
- **Deformation:** play the game's clips plus a ROM on presets at ages 1, 8, 15, 30 and 80, at three builds each. Shoot them with a `peopleshots.mjs`-style script and compare them with golden images.
- **Expressions:** all 52 shapes and the combination correctives on 10 diverse faces, with golden images.
- **Face library:**
  - **Coverage audit:** identities per cell against the §4.5 targets.
  - **Registration error:** the wrapped topology is within 1 mm of its scan over the face.
  - **Identity safety:** 10,000 generated faces, none within d_min of any source identity.
  - **Diversity:** the face-space spread per cluster, and a check that presets aren't collapsing to one look.
  - **Perceptual QA results** per group from the rater panel (§4.5), stored with the release.
- **Clay drift:** `npm run check-clay` passes at the start of every session and in every phase's checks (§2.1).
- **Performance:** `npm run bench` in the sandbox's street scene, before and after each phase that touches what the game draws, at every preset, gated by `npm run gate -- --against=<before>`. Stay inside the skill's allowed growth (+5% draw calls or triangles at the densest point on Low to High, +10% on Ultra). Every phase's report carries the before/after numbers.
- **Look:** the **look-check** skill before anything is called done. Shoot people in the game from every side, at every level and at every preset, beside the reference pictures (`tools/npc/fit/ingame.py`), then fix and shoot the ring again.
- **Licence check:** a script verifies that every file in the pack has a line in `ATTRIBUTION.md`.

---

## 16. Phased plan

Write the plan as `docs/adam/PLAN.md`: one checklist per phase. Mark which phases can run **in parallel** by separate sessions or sub-agents, and define each phase's inputs, outputs and acceptance criteria so it can be executed independently. Each session keeps its worklog in `docs/worklog/` and commits only its own files.

- **Phase 0. Repo, recon and design (stop for review):**
  - **the Adam repo:** `clay.config.json`, `link-clay`, `check-clay` and the first `clay-pin.json`; `tsconfig.json` extending Clay's; `vite.config.ts` with the `@clay/*` and `@sculptor/*` aliases and `fs.allow`; the crate building with Clay's toolchain and pinned to Clay's lockfile versions; Python running under Clay's `uv` project. Acceptance: `npm run typecheck`, `npm run wasm` and `npm run dev` work with nothing installed in Adam, and `git status` in Clay is clean afterwards;
  - **the sandbox's street perf scene**, drawing Clay's current people from Clay's own code, benched at every preset and compared with Clay's own `npm run bench` at the same scene (they must agree within 10%);
  - the recon doc (§1), including the list of Clay files imported and of the overrides needed and today's people numbers (draws, triangles, bytes and frame share at each preset, measured);
  - the asset evaluation: MakeHuman base quality, expression source options and licences;
  - ADRs for the morph texture path, the identity row's k, the skinning method, the reduction to 18 bones, and "new People-window modes vs sibling window";
  - the UI spec with wireframes, and the final folder layout;
  - the **face reference library sourcing plan** (§4.5): which library covers which cell, which cells need commissioned scanning, a cost estimate and a draft release form.

  **Wait for my approval.**
- **Phase 1. Asset tooling (`tools/human/`):** importers, the sparse quantised target format, region bundles, base mesh cleanup and the licence manifest. *(Can run in parallel with Phase 2.)*
- **Phase 2. Core maths (`wasm/accra-human`, `src/human/`):** the `HumanDNA` schema and migrations, macro multilinear interpolation, identity/age separation, the plausibility space, the measurement solver and the worker bake.
- **Phase 3. Skeleton and skinning:** the full rig plus the VRM/Mixamo/18-bone maps, the joint regressor, skin weights, twist bones and pose-space correctives. The game's 40 clips must play on an Adam body on the 18 bones, checked with shots.
- **Phase 4. Editor MVP:** the window shell from the People window and model editor pieces, Presets, Body Parameters, Measurements, the viewport toolbar, framing and lighting, undo, pins, the morph-texture preview and Save to `settings`. *(Can start once Phase 2's API is stubbed.)*
- **Phase 4b. Face reference library** *(start procurement in Phase 0, because scan purchases and commissioned sessions take the longest; it runs in parallel with Phases 1–4)*:
  - the licence review per source;
  - a release-form template, reviewed by a lawyer;
  - per-cell sourcing (library vs commissioned) to fill the 240-identity table;
  - ingest into the private store;
  - registration onto the universal topology;
  - turnaround renders and contact sheets;
  - the face-space build;
  - d_min calibration and the identity-safety check;
  - preset authoring (blends of 3 or more identities);
  - the refine control;
  - the perceptual QA panel.

  Report coverage gaps to me as soon as they're known.
- **Phase 5. Face:** the head preset library (from Phase 4b), Blend, Transform, Sculpt (landmark solve), teeth and eyelashes.
  - The face library modal's 16 saved faces (`settings.faces`) are migrated: each is projected into the new space, then kept or retired with my approval.
  - *(Depends on Phase 4b's face space. Until then, use MakeHuman-target presets as placeholders.)*
- **Phase 6. Expressions:** the ARKit 52 plus visemes, FACS correctives, per-character deformation transfer, wrinkle maps, idle face life, and the street channels (§6).
- **Phase 7. Materials:** the skin model in the people program, detail layers, marks, makeup, eyes, teeth, and age-driven appearance. *(Can run in parallel with Phases 5–6.)*
- **Phase 8. Hair, body hair and the contract:** the per-head hair fit and the card-following decision (§8), body hair, the body contract, sockets and shoes. This phase hands over to the Wardrobe work.
- **Phase 9. Rig and posing:** IK, FK/IK switching, joint limits by age, retargeting, and the Pose and Animations modes extended.
- **Phase 10. Levels and performance:** level topologies, archetype variants, the identity row, the `Quality` fields per preset, and the profiler lines. **The perf-gate's before/after at every preset is this phase's acceptance.**
- **Phase 11. Population and the street:** distributions, `dress()` tables, `GEN_VERSION`, batch contact sheets, the minimum-distance option and close bakes on demand. The old variants are retired behind their switch only after the look-check and the gate pass.
- **Phase 12. Integration into Clay** (only with my go-ahead; this is the first phase that writes to Clay):
  - move the folders of §2.2 into Clay at the same paths;
  - apply each override as its own reviewed diff, rebased on Clay as it is that day;
  - merge `ATTRIBUTION.md`;
  - the main character as a DNA (if the look-check agrees), `.human.json`, glTF/VRM export and docs;
  - Clay's own `npm run bench` and `gate.mjs` at every preset, and the look-check in Clay's game.

  The work follows Clay's rules: a worklog in Clay's `docs/worklog/`, and commits of only these files.

After each phase, give a short report covering what was built, the measured numbers against the budgets (before and after), known gaps, and shots from the game and the editor.

---

## 17. Definition of done

- I can open Adam from the editor. It looks and behaves like the People window and the model editor.
- I can create a newborn, a 6-year-old, a teenager, a muscular adult, a heavy-set adult and an 85-year-old, all in the same tool, and each looks plausible from every side in the look-check.
- Each character poses with IK and plays the game's 40 clips without deformation artefacts. The editor-level characters perform all 52 expressions plus visemes.
- Hair from `src/hair` and garments from the Wardrobe work fit any body automatically.
- The street, at each preset's people cap, passes the perf-gate at 120 fps on 120 Hz and 60 fps on 60 Hz, with Adam's people in place of the old ones.
- Every asset's licence is clean and listed in `ATTRIBUTION.md`.
- The face reference library holds 240 registered adult identities matching the §4.5 composition, each with a release or licence on file.
- Every shipped and generated face passes the identity-safety check.
- The perceptual panel rates generated faces as human and attractive, at a similar level across every group.
- Until Phase 12, Clay's `git status` has never shown a change made by this work. After Phase 12, it lives in Clay in the folders of §2.2 and has changed other Clay files only through the reviewed override diffs.

## 18. How to work with me

- Never write to Clay (`$CLAY_ROOT`) before Phase 12, and only with my go-ahead then. Ask before any new dependency (it has to go into Clay), any new override of a Clay file, or committing to an asset source.
- Never buy scans, book scanning sessions, or send release forms without my explicit approval: these spend money and involve real people.
- When a decision is a judgment call, write the trade-off in a short ADR and pick a default. Don't block on me for reversible choices.
- Show measurements, not claims. Every performance statement comes with a number from the bench. Nothing is "done" until the look-check pictures show it.
