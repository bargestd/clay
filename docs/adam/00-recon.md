# 00 — Recon: Clay as Adam finds it

Read on 20 Nov 2026, from `$CLAY_ROOT` = `../accra-above-1-files` at HEAD `e31b3ad` (`main`), with 151 files of
uncommitted work in the tree (`clay-start-state.txt`). Nothing in Clay was written; Clay's code was run only inside
Adam's sandbox (§6). Line references are to Clay's working tree on that date, which is partly uncommitted
work in progress, and will move.

Where this prompt and Clay disagree, **Clay wins**: §9 lists each conflict and the adaptation.

---

## 1. Clay, as Adam reads it

- **One npm package**, `accra-flight`:
  - three 0.186.1, React 19.2.6, zustand 5.0.13, postprocessing 6.39.5;
  - TypeScript 7.0.2 (native `tsc`), Vite 8.3.3 (rolldown), Playwright 1.63;
  - Node v26.5.0 on this machine.
- **Toolchain**, the machine's (there is no `rust-toolchain` file):
  - rustc 1.95.0, wasm-bindgen 0.2.129, wasm-opt 133;
  - uv 0.12.23 with `pipeline/.venv` on Python 3.12.15;
  - Blender at `/Applications/Blender.app/Contents/MacOS/Blender`, not on PATH;
  - bun (for the hair bake only).
- **Checks:**
  - `npm run typecheck`: **Clay's own fails today**, with 74 errors in 10 files outside the game's import graph (see §9);
  - `cargo test` in the crates;
  - Python check scripts under uv;
  - `npm run shots`, `npm run bench`, and the perf-gate's `gate.mjs`.
- **Rules that bind Adam**, from `CLAUDE.md` and the skills:
  - **Frame rate:** 120 fps on 120 Hz and 60 fps on 60 Hz at every preset.
  - **Budgets** (`perf-gate/budgets.json`, M3 Pro, uncapped), p50 / p99:
    - Low 3.0 / 5.0 ms, Medium 6.5 / 8.3, High 7.0 / 8.3, Ultra 14 / 16.7.
    - Draws ≤ 350 on Low and ≤ 1,200 on High.
    - Triangles ≤ 1.3 M on Low and ≤ 6.0 M on High, summed over all passes.
  - **Code placement:** CPU loops over vertices or entities go in Rust/wasm in workers. Shaders are GLSL on WebGL2.
  - Every feature gets a `Quality` field with a cost note.
  - No allocation, shader compile or readback in the frame.
  - Worklogs in `docs/worklog/`, and commit only your own files.

## 2. The street people today (what Adam replaces)

### 2.1 Pack, levels and vertices (`src/npc/assets.ts`, `tools/npc/pack_models.py`)

- **Files** in `public/data/v1/npc/`:
  - `people.json`: v7, 3 skeletons, 32-byte vertex, `nb` 18;
  - `people.bin`, 2.29 MB: the middle and far levels, the dog, and the clip texture at offset 619,016;
  - `people0.bin`, 2.06 MB: the near level, loaded at `lifeDetail ≥ 2`;
  - `people00.bin`, 1.91 MB: the close level, loaded at `lifeClose > 0`.
- **Levels per variant:** `[near, mid, far, close]`.
  - Variants are the first `peopleBuilt` built ones, then the first `peopleOwn` Sketchfab ones.
  - `MAX_VARIANT` is 16.
- **Vertex (32 B):**
  - position f32×3;
  - normal i8×3 plus a region byte;
  - 4 bone indices u8 and 4 weights u8;
  - occlusion and optional-part bits;
  - `aHair` u16, `aChild` i8×3, and a spare byte.
  - **There is no colour attribute.** Colour comes from the region byte and the person's record at every level.
  - Indices are u16.
- **Clips:** 39 baked (`C_WALK` to `C_COWER`, ped.rs:246-283) in slots sized `N_CLIP` = 40.
  - Format: RGBA half float, 3 texels per bone per frame (a 3×4 matrix), plus 1 per bone for each extra skeleton.
  - Size: 2325 frames × 90 texels, 180×2048 (`ANIM_BAND`), about 2.95 MB of GPU.
  - Sources: Mixamo walks (Remy FBX through `mixamo_bake.mjs`), spiderbench's gait-baked walks (`gait_bake.mjs`,
    reads Kobina's external spiderbench checkout) and its idles (`stand.bin`).
- **Triangles per person** (people.json):

  | Person | Near | Middle | Far | Close |
  |---|---|---|---|---|
  | Built | 7.04–7.62k (with parts not worn) | 1.23–1.36k | 244–285 | — |
  | Sketchfab | 4.6–7.0k | 0.97–1.62k | 228–450 | 16.7–26.1k |

### 2.2 The program (`src/npc/materials.ts`)

- **Base:** a `MeshStandardMaterial` with chunks injected via `onBeforeCompile`, one material per level, shared by
  every variant.
- **Instancing:** each person comes from the simulation's snapshot texture by `gl_InstanceID`.
  - **6 record texels per vertex** (`lA`..`lF`). The header comment's "three to five" is stale.
- **Skinning by level** (`skinGlsl`):
  - near: 4 bones, two frames blended;
  - middle: 2 bones, blended;
  - far: 1 bone, nearest frame.
  - So near is about 6 + 4×3×2 = **30 texel fetches per vertex** before any look.
  - Sketchfab skeletons read 4 texels per bone.
  - The 30 finger bones (18–47) are the hand's matrix times `fingerShape` (`fingers.ts`, 5 hand shapes), at the near
    level only.
- **Per-pixel look** (`art`): only where `!cast && level < 2`. The painted face sheet (`faces.webp`, 4×5 cells of
  320 px) is fetched only at `faceLevel`. The far level colours per vertex.
- **`headMorph`** (`headMorph.ts`, `faces.ts`):
  - 16 face rows of 13 vec4s, in a float texture of about 3.3 kB;
  - laid over the head as smooth fields from 8 landmark vec4s per sex;
  - applies **only to Sketchfab heads** (`lOwn`, :772);
  - built heads get jaw and chin bits from `look2`.
- **`bodyShape.ts`:** spiderbench's girth GLSL, verbatim. `build` is 0 for Sketchfab variants (ped.rs:822).
- **Children:** reshaped from `aChild` and head growth. Built bodies only.

### 2.3 The simulation (`wasm/accra-sim/src/ped.rs dress()`, `out.rs`)

- **`dress()` picks, per person and seeded:**
  - variant, outfit, palette colours, head load, school uniform;
  - face id (men {0,1,2,3,4,6} or the older 5/7; women 8+k or the older 13; children 16–19);
  - skin;
  - hair style (8 per sex) and colour (**2 bits**, 4 colours);
  - mask, shoes, `look` / `look2`, `build`, `scale`, traits.
- **Not in `dress()`:**
  - Clips are chosen by `walk_clip` / `set_clip`.
  - `SLOT_ROLES` is in `src/hair/slots.ts`.
- **Skin** is a continuous position on a 5-stop table (ped.rs:442) plus warmth, packed to RGB. It is not an index.
- **Level distances** (out.rs:204), near / middle:

  | `lifeDetail` | Near / middle split |
  |---|---|
  | 0 | 0 / 12 m |
  | 1 | 0 / 30 m |
  | 2 | 13 / 46 m |
  | 3 | 20 / 70 m |

  - The close level applies within `ped_close`, for `VK_CLOSE` variants only.

### 2.4 Presets (`src/core/quality.ts`, :981–1035)

| Field | Low | Medium | High | Ultra |
|---|---|---|---|---|
| people / peopleRadius (m) | 60 / 140 | 150 / 200 | 320 / 280 | 500 / 340 |
| lifeDetail | 0 | 1 | 2 | 3 |
| peopleBuilt / peopleOwn | 2 / 2 | 4 / 3 | 0 / 4 | 0 / 4 |
| **variants drawn** | **4** | **7** | **4** (Sketchfab only) | **4** (Sketchfab only) |
| lifeClose (m) | 0 | 0 | 5 | 7 |
| playerModel | 1 | 1 | 2 | 2 |
| faceShapes | 1 | 2 | 2 | 2 |
| hairCards (m) | 8 | 15 | 25 | 35 |
| lifeShadows | 0 | 1 | 2 | 2 |

**Draws** (`life.ts`):
- one per variant per level in view;
- **plus a `pedcut` draw per Sketchfab variant per level** (brows, lashes, cut-away);
- plus one hair-card draw per slot in use (up to 16);
- plus 2 for dogs and the leash;
- plus `pedcast_{v}` per variant and `pedshadow` at `lifeShadows` 2;
- drivers reuse the people meshes.

### 2.5 Today's people, measured

- **How:** in the sandbox (Clay's own street code, §6), `tools/human/bench.mjs`, 240 uncapped frames with street life
  on and off at Clay's people poses.
- **Load:** the machine was under load (load average about 21: Spotlight indexing, other apps' GPU work). These are
  indicative, not baselines. Baselines are re-taken on a quiet machine before Phase 10.

| Preset | Pose | People (drawn) | Life draws | Frame on / off (ms) | People's share | Draws off → on | Triangles off → on |
|---|---|---|---|---|---|---|---|
| Low | kerb | 60 (86) | 8 | 2.32 / 2.30 | 0.03 ms | 51 → 60 | 0.32 → 0.40 M |
| Low | makola | 60 (76) | 10 | 2.40 / 2.28 | 0.12 ms | 52 → 63 | 0.36 → 0.42 M |
| Low | junction-eye | 36 (32) | 9 | 2.04 / 1.58 | 0.46 ms | 49 → 59 | 0.27 → 0.31 M |
| High | kerb | 285 (318) | 47 | 10.50 / 9.23 | 1.27 ms | 417 → 465 | 3.04 → 3.75 M |
| Medium, Ultra | — | not measured | | | | | |

- **High, kerb:**
  - life's own GPU memory 70.9 MB;
  - downloads 53.7 MB (people, clips, hair, the 20.9 MB `hair.bin`);
  - simulation step 0.98 ms (worker) and snapshot 0.02 ms.
- **Low flight** (Clay's benchmark flight, in the sandbox): p50 2.26 ms, p99 3.74 ms, 59 draws, 0.53 M triangles,
  flyable 4.1 s, 0 errors.
- **Pack bytes:**
  - people 2.29 + 2.06 + 1.91 MB;
  - faces 0.28 MB;
  - hair 20.9 MB + 1.07 MB atlas;
  - main character 3.74 MB of mesh plus 1.8 MB of textures.

### 2.6 The main character (`src/npc/hero*.ts`, `tools/npc/hero/*.py`)

- **Geometry:** `hero0.bin` is 52k triangles (full) and `hero1.bin` 13.6k (light), on his own skeleton.
  - `skin.py`: 17 rig bones plus collars and pelvis.
  - `bind.py`: Blender bone heat, run headless; it **caches inside Clay's tree**.
- **Clothes:** ring-sized (`heroRings.ts`, up to 4 rings per garment vertex).
- **Weights:** painted weight patches in `settings.rig` (`w0`, `w1`).
- **Budget:** about 40 MB of GPU memory at full detail.

## 3. Hair and the face kit

- **`src/hair/` (all uncommitted):**
  - 16 slots, men 0–7 and women 8–15 (`slots.ts`).
  - `scalp.ts`:
    - 4 hair colours as melanin/redness/grey, through the vendor's `hairBaseColor`;
    - `BUILT_FIT`, which fits **built heads only** to the two Sketchfab style heads at the crown, one scale per sex;
    - `SCALP_GLSL`.
  - `street.ts`:
    - one instanced draw per slot;
    - cards rigid on head bone 4, skinned with the person's clip;
    - dither out over the last fifth of `hairCards`.
  - Cards follow the face row's head width, height and forehead height, but not slope, brow ridge or temples.
- **The bake** (`tools/hair/bake.ts`, bun):
  - grows cards per **sex** on the Sketchfab heads;
  - reads Clay's `world.json`;
  - **writes `hair.bin` / `hair.json` into Clay**.
  - The live pack is LOD 0 (20.9 MB, up to 63k triangles per head). `quality.ts` says LOD 3 / 1.3 MB, and the next
    Bake would put LOD 3 back.
- **Face kit:**
  - `faceHair.ts`: brows and lashes as per-pixel GLSL in the `pedcut` draw.
  - `facehair.py`: patches tied to the Sketchfab topology.
  - Beards are the Sketchfab model's own geometry.

## 4. The editor windows

### 4.1 The People window (`src/editor/ui/HumansLibrary.tsx` + `peopleModes.tsx`, both uncommitted)

- **Root and opening:**
  - Root `fmod veh-win ppl-win clay`, mounted as `<HumansModal/>`, holding the game (`useHoldGame('people')`).
  - Opened by `openPeople(body:number, mode?)` from the Assets cards and the Layers rows.
- **Layout:**
  - centred title;
  - top right `veh-topbar`: mode tabs, then [`UndoRedo` | Save];
  - full-bleed canvas (`PeopleStage`, its own renderer and fixed lights);
  - left list `veh-lib`, 260 px; right `veh-ctl`, 320 px, a `<Panel>`;
  - `ViewGizmo` at the bottom right;
  - bottom `veh-bars`: mode options | toolbox [mode tools | `CAMERA_TOOLS`] | toggles;
  - `veh-drawn` stats.
  - No Help, no status bar, no context menu.
- **Modes:** Clothes (main character), Rig, Pose, Animations; Tab and Shift+Tab cycle them.
  - Modes are a literal union plus ternaries inside one 1,178-line component.
  - Each mode's panel builder is defined **inside** `Window`.
- **List:** people are identified by **pack index**, with the main character as sentinel −2. ← → steps through it.
- **Mouse:** left-drag orbits; right- or middle-drag pans; the wheel zooms. **F / Home resets** the camera.
- **Selection:** single pick only (a bone or a ring). No Ctrl/⌘ toggle and no Shift range.
- **Undo and save:**
  - Undo is the main editor's `useEditor.pushHistory`.
  - Save is `saveAll()`: rows `heroClothes` → `settings.hero` and `characterRig` → `settings.rig`.

### 4.2 The model editor (`src/editor/model/`)

- **Opening:** `openModel(id, 'window'|'world')`, landmarks only.
  - Studio: its own renderer, RoomEnvironment and fixed lights (`studio.ts`, tied to landmark vertex attributes).
  - In the game: held with `useHoldGame('model')`.
- **Layout:**
  - top bar: Save, its own `History`, the tool options, camera tools, Frame, Home, Help, Close;
  - dockable tab rails;
  - a floating toolbox at the bottom centre with long-press flyouts;
  - a **status bar** with counts and a **context hint that changes with the tool**.
- **Keys and mouse:** F frames the selection and 0 goes home. Right-drag orbits; a right-click opens the `@sculptor`
  context menu.
- **Selection:**
  - In the Objects list: Ctrl/⌘ toggles and Shift selects a range.
  - In the view: Ctrl/⌘ adds and Alt subtracts.
- **Undo and save:** its **own** undo store (80 steps). It saves to `/__model`, **not `saveAll`**.

### 4.3 Shared pieces

- **Look and layout:**
  - `carsLibrary.css` (+ `humansLibrary.css`);
  - `Panel` + `panel/items.ts` (`section`, `slider`, `select`, `toggle`, `button`, `custom`… with no reset, default or
    pin fields).
- **Viewport:** `ViewGizmo` (with a driver); `gizmo.ts` (`CAMERA_TOOLS`, `TRANSFORM_TOOLS`).
- **Editing:**
  - `UndoRedo` and `saveAll` (`actions.ts` → `/__edits` and `/__world`);
  - `ScrubField` (typed entry and arrow-key steps);
  - `LookPanel` (surface materials, not skin);
  - `@sculptor` `openMenuAt`, `Icon` and `useEditor`;
  - `useHoldGame`; `props.tsx` `setData`.
- **Settings:** in `worldEdits.settings`, under the keys `faces`, `hair`, `clothing`, `cars`, `hero`, `rig`, `life`,
  `sky`, `sea`, `ground` and `inland`. There is **no `humans` key yet**, and the record is untyped, so adding one
  needs no override.

### 4.4 The face library window (`PeopleLibrary.tsx`, also titled "People")

- Tabs: Faces / Hair / Clothing.
- Face edits go to `settings.faces` `m0..m7`, `f0..f7`.
- The Hair tab (`hairTab.tsx`) is an iframe served by Clay's `/__hair` dev plugin, and **its Bake writes Clay's
  `hair.bin`**.

## 5. Render conventions

- **Where the GLSL lives:**
  - `src/render/materials.ts` is **one file** (`SharedUniforms`: night, haze, fade, grass time, wet).
  - **There is no `src/render/post`.** The post chain is `src/render/lighting/post.ts`, loaded only where `q.light`
    is on (High and Ultra).
  - People GLSL is in `src/npc/materials.ts`, which exports `LIFE_READ`, `lifeBase`, `lifeFragment`,
    `peopleSkinGlsl`, `PEOPLE_POSE_GLSL` and `PEOPLE_HEAD_JOINT`.
- **Uniforms and fog:** the sun is `LifeUniforms.uSun` plus three's `SunLight`. People get three's fog, not `uHaze`.
- **Shadows:**
  - People receive shadows.
  - **They don't cast into the cascades.** `lifeShadows` 2 draws each variant's far model flattened along the sun.
  - Low and Medium have no sun shadows.
- **Warm-up:** `compileAsync` in `main.ts` and `life.ts`, with stand-ins from `render/warm.ts`.
- **Memory:** `src/stream/memory.ts`. Each caller books its own bytes (life books under `'life'`).

## 6. How the sandbox draws Clay's street

- `apps/sandbox/street.ts` imports `@clay/main.ts`: Clay's game, imported, not copied.
- `vite.config.ts` builds it with Clay's settings: aliases, `dedupe`, `__EDITOR__`, COOP/COEP, the native config
  loader.
- `tools/sandbox-server.mjs` serves Clay's `public/` read-only and saves the editor's `saveAll` into
  `adam/data/edits/`. It refuses every other writing route (`/__bake`, `/__hair`, `/__model`…).
- The save check, typecheck, wasm and dev results are in `docs/worklog/phase-0-session.md`.
- **Clay itself is not built, run or benchmarked by this work** (Kobina, 20 Nov). Every bench is the sandbox, before
  and after an Adam change.

## 7. Clay files Adam imports (read in place, never copied)

| Area | Files | For |
|---|---|---|
| Game | `src/main.ts` (whole game, in the sandbox), `src/core/quality.ts`, `src/stream/memory.ts`, `src/debug/bench.ts` | the street scene, `Quality` reads, memory booking |
| People | `src/npc/{layout,assets,materials,life,bodyShape,headMorph,faces,faceHair,fingers,pose,clothing,clothLook,driver}.ts` | the program helpers, pack types, `BONES`/`PARENT`/`N_FINGER`, the street |
| Main character | `src/npc/{hero,heroRig,heroRings}.ts` | patch formats (weights, rings) |
| Hair | `src/hair/{slots,library,scalp,street}.ts`, `src/hair/vendor/hair/{color,style}.ts`, `src/hair/vendor/render/glsl.ts`, `src/hair/vendor/head/*` | the scalp binding, the shared colour, `hairBsdf` for body-hair cards |
| Render | `src/render/materials.ts`, `src/render/warm.ts`, `src/render/lighting/*` | shared uniforms, warm-up, sun and post |
| Data | `src/data/worldEdits.ts` | the `settings` record |
| Editor | `src/editor/{host,hold,actions,gizmo,accra,sync,seed}.ts`, `src/editor/ui/{panel/Panel.tsx,panel/items.ts,ViewGizmo.tsx,HistoryMenu.tsx,ScrubField.tsx,props.tsx,poseItems.ts,peopleModes.tsx,carsLibrary.css,humansLibrary.css}`, `src/editor/rig/*`, `src/editor/peoplePreview.ts`, `src/editor/facePreview.ts`, `src/editor/modules/{faces,hair,heroClothes,characterRig}.tsx`, `src/editor/model/studio.ts` (reference only) | the window's shell and the existing modes |
| Sculptor | `@sculptor/state/store`, `@sculptor/ui/icons`, `@sculptor/core/contextMenu`, `@sculptor/ui/ContextMenu` | store, icons, context menu |
| Tools | `tools/lib.mjs`, `tools/bench.mjs` (viewports), `tools/npc/poses.json`, `tools/npc/lifeprof.mjs` (protocol), `.claude/skills/perf-gate/scripts/gate.mjs`, `tools/build-wasm.mjs` (flags) | measurement and builds |
| Pipeline | `tools/npc/people/rig.py`, `lowpoly.py` (the weight-folding rule), `tools/npc/pack_models.py` (pack format), `tools/npc/hero/bind.py` (Blender invocation), `tools/hair/heads.py` | references for `tools/human/` |
| Data files | `public/data/v1/npc/*`, `src/{mixamo,gait,stand}.bin`, `models/*` (test garments, Mixamo FBX) | read in place |

## 8. Clay files that will need overrides (none made yet; each needs Kobina's OK first)

| Override | Why | Phase |
|---|---|---|
| `src/npc/assets.ts` (`loadPeople`, `personGeometry`) | load Adam's variants, levels and identity bases | 10 |
| `src/npc/materials.ts` (`peopleMaterial`, `skinGlsl`) | the identity row, the melanin/hemoglobin skin, the new face rows; `NB = 18` and `ANIM_BAND` are hard-coded | 7, 10 |
| `src/npc/life.ts` | the per-variant groups, new textures and uniforms | 10 |
| `src/core/quality.ts` | new fields with per-preset values and cost notes | 10 |
| `src/npc/faces.ts`, `headMorph.ts` | 16 hand-tuned slots → N library faces | 5, 10 |
| `src/hair/street.ts`, `scalp.ts` | a per-head fit and anchors; cards that read the same head fields; continuous hair colour | 8 |
| `wasm/accra-sim/src/{ped,out,lib}.rs` | `dress()` takes Adam's tables; melanin in place of the `SKIN` table; record packing | 11 |
| `src/npc/layout.ts` | only if the record grows past 6 texels | 10 (avoid) |
| `src/editor/peoplePreview.ts` | show a DNA mesh at a chosen level (today: pack variants, fixed level) | 4 |
| `src/editor/ui/peopleModes.tsx`, `HumansLibrary.tsx` | only if Adam becomes new modes in the People window (ADR-0005: the default is a sibling window, no override) | 4 (avoid) |
| `tools/hair/bake.ts` | it writes into Clay and grows per sex; Adam needs per-head anchors, written here | 8 |
| `tools/npc/pack_models.py` | call `tools/human/pack.py` for Adam's variants | 10 |

Files read by other code that must stay compatible with a changed pack: `src/workers/game.worker.ts`,
`src/game/draw.ts`, `wasm/accra-phys` (`anim.rs`), `src/npc/driver.ts`, `src/editor/vehiclePreview.ts`.

## 9. Where the prompt and Clay disagree (Clay wins)

### Setup and toolchain

| # | Prompt | Clay | Adaptation |
|---|---|---|---|
| 1 | `ARCHITECTURE.md` at the root | only `docs/ARCHITECTURE.md`; its M9 plan (`src/sim/`, VAT people) isn't what was built | read `docs/ARCHITECTURE.md`; trust the code |
| 2 | `$CLAY_ROOT/Cargo.lock` | one lock per crate, no root lock, no `rust-toolchain` | pin to `wasm/accra-sim/Cargo.lock` (done; 13 packages identical); record the machine's toolchain in `clay-pin.json` |
| 3 | tsconfig overrides `outDir` | Clay's has `noEmit` | override `include` and `paths` only |
| 4 | Clay's typecheck is a working check | fails today: 74 errors in 10 files outside the game's graph | Adam's typecheck fails only on its own errors, or on Clay errors Clay's own check doesn't have |
| 5 | Playwright 1.63 runs | its Chromium build 1243 isn't installed; 1248 is | `tools/human/lib.mjs` uses the installed build with Clay's flags; Kobina may install 1243 in Clay |
| 6 | the sandbox is compared with Clay's own bench within 10% | — | **withdrawn by Kobina (20 Nov):** only Adam's work is benchmarked |
| 7 | `GEN_VERSION` is bumped | it doesn't exist in code (perf-rust-wasm says "not yet"); the hair pack has `PACK_VERSION` | Adam defines `HUMAN_GEN_VERSION` in `wasm/accra-human` and keys its bakes on it; at Phase 12 it joins Clay's `GEN_VERSION` if Clay has one by then |
| 8 | "main-pass triangles ≤ 4 M High / 1 M Low" | `budgets.json`: 6.0 M / 1.3 M **over all passes**; Medium and Ultra have no draw or triangle gate | gate with `budgets.json` as written |

### The street people system

| # | Prompt | Clay | Adaptation |
|---|---|---|---|
| 9 | 40 baked clips | 39 baked; 40 is `N_CLIP` capacity | "the 39 clips"; one slot free |
| 10 | `dress()` chooses the clips; `SLOT_ROLES` in ped.rs | clips via `walk_clip`/`set_clip`; `SLOT_ROLES` in `src/hair/slots.ts` | feed `dress()` variants, faces, identity rows and melanin only |
| 11 | "the skin index the simulation picks" | a continuous position on a 5-stop table, packed to RGB | replace the table with melanin/hemoglobin samples; the record's RGB slot carries them |
| 12 | `build` and the face row vary every person | `build` = 0 for Sketchfab variants; `headMorph` only on Sketchfab heads; High/Ultra draw only Sketchfab people | Adam's variants get build, face rows and the identity row on every variant |
| 13 | one draw per variant per level | Sketchfab variants take two (body + `pedcut`) | count draws as measured; Adam aims for one per variant per level by putting brows and lashes in the body draw |
| 14 | §11.1 counts: near 6–8, middle 4–8, far 2 on Low | drawn: Low 4, Medium 7, High 4, Ultra 4 (stale comments) | budget from the presets as they are |
| 15 | middle level only at `lifeDetail ≥ 1` | Low also draws the middle level within 12 m | Low needs the middle level too |
| 16 | 16 face slots | 20 face ids (children 16–19), 20 sheet cells, row clamped to 15 | the new face rows cover children by the age model |
| 17 | street faces show blinks and the talk mouth | no blinks; no jaw bone; `talk` is a body clip | blinks and a mouth channel are new costs, each a `Quality` field, measured (Phase 6) |
| 18 | the street rig is 18 bones | Sketchfab near/close meshes also carry 30 finger bones; their skeletons read 4 texels per bone | keep the 30 finger bones at near and close (ADR-0004) |
| 19 | "8 built and 2 Sketchfab bodies" | 8 built + 4 Sketchfab variants | 12 variants today |
| 20 | memory "1.8 MB near" | `people0.bin` is 2.06 MB; close 1.91 MB matches | use measured bytes |
| 21 | main character budget 35–50k | today's full hero is 52k | the editor level stays ≤ 50k; the hero's replacement must fit it |
| 22 | `mixamo_bake.mjs` uses `models/Ch*` | it uses Remy FBX in `tools/npc/mixamo/fbx`; Ch01 is only mentioned | VRM/Mixamo maps still apply |
| 23 | the far level carries colour per vertex | no colour attribute; colour per vertex from the region byte and record | keep that scheme; a baked colour needs a format change, so avoid it |
| 24 | the pipeline is self-contained | `lowpoly.py` reads `../flight-sim/dist/assets`; `gait_bake.mjs` an external spiderbench; `bind.py` caches into Clay | Adam's tools never call these; they write only into Adam |

### Hair

| # | Prompt | Clay | Adaptation |
|---|---|---|---|
| 25 | `BUILT_FIT` fits each head | built heads only, one scale per sex; the bake is per sex | Phase 8 makes the per-head anchors |
| 26 | cards don't follow the reshape | they follow width, height and forehead height; not slope, brow or temples | Phase 8 extends what they follow |
| 27 | hair LOD 3, 1.3 MB | live pack LOD 0, 20.9 MB; the next Bake reverts it | measure against whichever pack is live; flag to Kobina |
| 28 | one melanin hair colour per person | cards index 4 colours by 2 bits | needs record + shader overrides (Phase 8) |
| 29 | "imported code never writes to Clay" | the hair tab's Bake writes Clay's `hair.bin` | the sandbox refuses `/__hair` (done) |
| 30 | hair tests run | the vendor's tests need vitest (not installed); the bake needs bun | no hair tests until Kobina decides on vitest |
| 31 | the hair system is committed | all of `src/hair`, `hairCards` and `hair.bin` are uncommitted or git-ignored | `check-clay` hashes the working-tree files and the packs (done) |

### Editor and render

| # | Prompt | Clay | Adaptation |
|---|---|---|---|
| 32 | "the People window" | two windows are titled People: `HumansLibrary` (modes) and `PeopleLibrary` (faces/hair/clothing) | "People window" = `HumansLibrary`; `PeopleLibrary` = "the face library window" |
| 33 | both windows share `UndoRedo` and `saveAll` | the model editor has its own History and `/__model` | Adam uses `UndoRedo` and `saveAll` (the People window's way) |
| 34 | the People window uses `LookPanel`, `ScrubField`, the context menu | it uses none; `LookPanel` is for surfaces, not skin | `ScrubField` and the context menu are used in Adam; skin gets its own panel |
| 35 | `src/editor/gizmo`, `heroClothes.ts`, `rig/poseItems` | `gizmo.ts`, `modules/heroClothes.tsx`, `ui/poseItems.ts` | correct paths in §7 |
| 36 | settings keys `humans`, `faces`, `hair`, `hero` | no `humans`; also `rig`, `clothing`, `cars`, `life`… | add `settings.humans` (untyped record, no override) |
| 37 | "F frames, as in the People window" | there F resets; in the model editor F frames | ui-spec: F frames, Home resets |
| 38 | one mouse convention | People: right-drag pans; model editor: right-drag orbits and right-click opens the menu | ui-spec follows the People window; the menu is on a right-click without a drag |
| 39 | selection house rule | the People window has single pick only | ui-spec applies the house rule in Adam's lists |
| 40 | reusable studio lighting; Hold L | not reusable; L is bound elsewhere | a new `HumanStage` lighting piece; L captured inside the window only |
| 41 | level and preset preview exist | `PeopleStage` hard-codes close-or-near | new; needs `peoplePreview.ts` level support |
| 42 | sliders with reset, pin and default | `items.ts` has none of these | a new reusable `paramField` piece |
| 43 | a context hotkey overlay, Help, a status bar | the People window has none; the model editor has a status bar hint | new, following the model editor's status bar |
| 44 | in-game editing of a person | the in-game path is landmarks only | ui-spec says what it would take; not v1 |
| 45 | `Transport`, the modes and the rig tools exist | they are **uncommitted** work in progress | import them, pinned by content hash in `clay-pin.json`; drift is reported |

### Render

| # | Prompt | Clay | Adaptation |
|---|---|---|---|
| 46 | `src/render/materials`, `src/render/post` folders | one file, and `src/render/lighting/post.ts` | screen-space SSS, if ever, goes in `lighting/post.ts` with its own `Quality` field |
| 47 | shared uniforms for sun, haze and time | sun in `LifeUniforms`; time `uLifeTime`; people use three's fog | read `LifeUniforms` |
| 48 | the sun and received shadows treat people like everything else | they receive but don't cast; no sun shadows on Low/Medium | keep the flattened cast draw |
