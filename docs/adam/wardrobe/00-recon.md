# Wardrobe 00: recon of the code (Phase 0, tasks 0.1 and 0.2)

21 Nov 2026. This covers the code. The test garments, their licences and the fit probe are in `phase-0.md`. Paths
without a prefix are Adam's; `$CLAY_ROOT/` paths are Clay's (read only).

**Since this was written** (the same day, later in Phase 0): the crate's `wardrobe` module, the check runner, the
procedural test garments and the reference bodies as GLB now exist. `phase-0.md` §6 describes them; §4.4 and §6 below
are left as they were found.

**The five findings that matter most.**
1. Adam's core exists, so no stub is needed (task 0.4 drops out). `src/human/contract.ts` already has §5's
   region labels and all 37 landmarks, plus sockets, a one-anchor binding, hide masks, the shoe formula and the
   minors' base layer. Missing: the body cage, the reference bodies as data, a `bakeBody` that returns cage, landmarks
   and skeleton, per-level hide bitsets, and stored corrective sets.
2. Clay's clothes are procedural: tubes and skin shells, coloured per pixel by a shader. The Wardrobe replaces that
   geometry. It must keep the region classes, the option bits, the simulation's outfit table and the hero's rings.
3. **African prints are part of the default street look.** About 1 woman in 5 and 1 man in 25 wear wax, kente or
   adinkra by default, and 70% of those picks are wax. The shares are set in Clay's `clothing.ts` and `ped.rs`; §2.4
   lists every line that would have to change.
4. Clay's `remesh-core` BVH returns the triangle id and barycentrics for the closest point and the first ray hit, but
   has no k-nearest or radius query. Using it as a `path =` dependency adds no crate Clay lacks, but it pulls quadrs
   and glam into our lockfile and likely the remesher's wasm exports too (§3.1).
5. A Node importer can read OBJ with three's OBJLoader and zips with fflate, and can run the wasm through
   `node_worker.mjs`. three's GLTFLoader parses geometry under Node only with a `self` shim, and loads no textures.
   No hair code in Adam handles hats yet.

---

## 1. The toolchain as Adam reads it

- **TypeScript.** `tsconfig.json:3` extends `./clay/tsconfig.json`. Override paths (`:7-9`) come before `@clay/*` →
  `clay/src/*` (`:10`) and `@sculptor/*` (`:11`). Vite has the same aliases at `vite.config.ts:29-31`, with
  `overrides/` laid on top.
- **`tools/clay.mjs`:**
  - `:16-19` reads `CLAY_ROOT` from `clay.config.json`.
  - `:23-25` forces Vite's `configLoader: 'native'`; otherwise Vite writes into Clay's `node_modules`.
  - `:28` defines `UV_ARGS` = `uv run --project $CLAY_ROOT/pipeline --frozen --no-sync`.
  - `:32` `inClay()` guards against writing into Clay.
- **`tools/py.mjs:13`** runs `python -I -B -u` in Clay's environment. That environment has numpy, scipy and pillow
  (`$CLAY_ROOT/pipeline/pyproject.toml:6-20`), but no matplotlib or trimesh.
- **`tools/build-wasm.mjs`:**
  - `:12` builds the one crate, `wasm/accra-human` → `src/wasm/human`.
  - `:15-18` copy RUSTFLAGS (simd128), the wasm-bindgen target and the wasm-opt flags from Clay's script on every run.
  - `:29` refuses to build into Clay.
  - `:30` runs `cargo build --release --lib --locked --target wasm32-unknown-unknown`, then `:35` wasm-bindgen and
    `:37` wasm-opt.
  - Clay's own build list (`$CLAY_ROOT/tools/build-wasm.mjs:18-21`) does not include `remesh-core`.
- **The crate's dependencies.** `wasm/accra-human/Cargo.toml:16` has only `wasm-bindgen = "=0.2.129"`; `:19-23` is
  Clay's release profile. The `Cargo.lock` was seeded from accra-sim's (13 packages). `tools/check-clay.mjs:58-78`
  fails if any locked version is absent from every Clay `wasm/*/Cargo.lock`.
- **Node tools.** `tools/human/ts_hooks.mjs` lets a tool import TypeScript (through Clay's oxc transform).
  `tools/human/node_worker.mjs` runs `src/human/worker.ts` unchanged under `worker_threads`; `bake_bench.mjs` uses it.
  Together they are the base for W14's importer.
- **Versions on this machine:** Node 26.5.0 and three 0.186.1.

## 2. What Clay's clothes code does today

### 2.1 Street people (`$CLAY_ROOT/tools/npc/people/`)

- **`clothes.py`:**
  - `lay()` (`:31-54`) makes a garment as a `Tube`. Its radius is the envelope of the body parts it covers, plus an
    ease set by the cut. It spans hollows, and below `hang_below` it hangs, tapers or flares.
  - `outfit(kind)` (`:61-146`) builds 8 kinds (tee, shirt, shorts, office, dress, kaba, casual, skirt).
  - Garment weights come from the body's own functions (`w_skirt` blends hips into thighs: `:16-28`).
  - `cover()` (`:149-164`) is a point test: inside a garment by 3 mm, with 35 mm trimmed at each rim. `build.py:128-147`
    cuts the body's tubes there.
- **`build.py`** `VARIANTS` (`:17-26`): the 8 built bodies, **f_kaba** among them.
- **`rig.py`:**
  - 18 `BONES` (`:7-15`).
  - **Region classes** (`:22-27`): SKIN 0, TOP 1, BOTTOM 2, SHOES 3, HAIR 4, OUTER 5, ACC 6, DARK 7, WHITE 8 … SOLE
    14, GOLD 15, PALM 16, SCLERA 17.
  - **Option bits** (`:29`): O_GLASSES 1, O_BAG 2, O_CAP 4, O_JEWEL 8, O_OPEN 16, O_CLOSED 32, O_LOAD 64, O_BAND 128.
  - `pack_weights` (`:42-51`) keeps 4 influences as bytes that sum to 255.
- **`extremities.py`:** every person has two pairs of footwear, switched by O_OPEN and O_CLOSED (`:64`, `:99`).
- **What the Wardrobe does with it.** It keeps the region numbering and the option bits; these are what W15's tint
  slots map onto. It replaces the tubes and `cover()`: a hide mask made at import time takes over from the inside
  test.

### 2.2 The Sketchfab people (`$CLAY_ROOT/tools/npc/people/lowpoly.py`)

- `rest_pose` (`:195`) turns the CC-BY bodies' A-pose into the rig's rest, arms down: the pattern for W1's
  conversion.
- Their clothes are offset copies of the skin (`lifted` `:380`, `shell` `:419`, `_out` `:590`). Look2 bits
  G_SHORTS…G_LONG switch pieces (`:574`). The beach outfit is worn at the beach only (`outfit` `:772`).

### 2.3 Palettes and outfits

- **`$CLAY_ROOT/src/npc/clothing.ts`:**
  - `PALETTES` (`:13-27`): 13 palettes.
  - `OUTFIT_KINDS` (`:31-49`): 17 outfits, each with a share and a `print` flag.
  - `BODIES` (`:55-68`).
  - It saves to `settings.clothing` (`setClothes` `:113`). `clothingTo` (`:123-127`) sends the shares to the
    simulation at start (`accra-sim/src/lib.rs:457`).
- **`ped.rs`:**
  - `OUTFITS` (`:193-211`) repeats the shares as the fallback (`lib.rs:321`).
  - `pick_outfit` (`:859`) weights suits up near offices and changes the mix at the beach.
  - `wear()` (`:888-1010`) picks colours, pattern, garments and shoes.

### 2.4 `clothLook.ts`, and how prominent wax prints are by default

`$CLAY_ROOT/src/npc/clothLook.ts` draws every cloth pattern per pixel, with no texture (`:1-20`). It works from the
rest position, a seed and a pattern id (`PAT` `:23-26`):

- colour schemes `WAX` (`:47-51`, 8 schemes of 4 colours), `KENTE` (`:53-56`), `SMOCK` (`:58-61`) and `ADINKRA`
  (`:63`);
- the wax branch (`:341-402`), with the dye cracks (`:137-142`);
- the everyday patterns: graphic tee, stripes, checks, jersey, beach, tie, jacket, denim and chino.

`ped.rs` decides who wears what:

- `african()` (`:903`) returns **70% wax** (`PAT_WAX` `:162`), 15% kente and 15% adinkra.
- **Men:**
  - print_shirt (3%) is all African (`:960`).
  - smock (2%) is the smock pattern (`:966`).
  - kaftan (6%) is 10% African prints (`:937`).
  - beach_shirt (5%) is 12% wax (`:943`).
- **Women:** print_dress (8 of 97), kaba (7) and print_top (4) are all African (`:990`, `:998`, `:971`).
- Children get no pattern numbered 6 or above (`:1005`).

The shares below are worked out from these numbers before the office and beach weights and before the filter on which
bodies can wear an outfit (`:869`). In-game mixes differ by place (UNCONFIRMED in game).

| | Wax | Wax, kente or adinkra | Plus smock and plain kaftan |
|---|---|---|---|
| Men | 3.1% | 4.2% | 11.6% |
| Women | 13.7% | 19.6% | 19.6% |
| All adults (men share 0.5) | 8.4% | 11.9% | 15.6% |

So wax is not the majority look, but it is in the default: one woman in five wears African print, and one of the
eight built bodies is `f_kaba`. **To make casual wear the default and African wear opt-in, these would change:**

- `clothing.ts:40-41` and `:46-48`: the shares of print_shirt, smock, print_dress, kaba and print_top. These are the
  live defaults.
- `ped.rs:193-211`: the same shares in the fallback table.
- `ped.rs:937` and `:943`: the kaftan's 10% print and the beach shirt's 12% wax, which add prints to outfits that
  aren't print outfits.
- `build.py:22` and `clothing.ts:60`: the kaba body.
- PROMPT.md W15 (`:144`), which routes clothLook's wax prints into imported garments' tints (`phase-0.md` already
  says to amend this at Phase A).

All of these are Clay files, so each needs an override or a change by Kobina; `check-clay.mjs:33` already watches
`ped.rs`. There is also a no-code route: set the print shares to 0 in the editor's Clothing tab, which saves them to
`settings.clothing`.

### 2.5 The main character (`$CLAY_ROOT/tools/npc/hero/`)

- **`dress.py`:**
  - `GARMENTS` (`:29-45`): cargo pants, Air Max, bucket hat and 3 shirts, decimated in Blender (`decimate.py`).
  - Each garment has its own placement code: `tee` `:181`, `raises` `:195` (his arms raised into the sleeves),
    `pants` `:271`, `shoes` `:309`, `hat` `:334`.
  - `push` (`:411`) keeps gaps of 6 and 8 mm (`:57`).
  - **`keep_detail` (`:457-480`)** is a least-squares Laplacian solved with `spsolve`, the same idea as §7.3.
  - `under` (`:558`) marks skin as hidden where its normal ray meets cloth within 7 cm.
- **`uncover.py`** keeps skin hidden only if it can't be seen. It casts a cone of rays (`seen` `:122`), keeps a
  geodesic margin from each opening, and works only near openings (`by_opening` `:210`). It is the reference for
  §7.8.
- **Rings.**
  - `rings.py`: `define` (`:79`) plane-fits each garment's loops by SVD; `bind` (`:194`) gives each vertex shares of
    up to 4 rings.
  - `src/npc/heroRings.ts` applies them: `RingEdit` `:46`, `MAX_RINGS` 32 `:48`, `ringMatrix` `:153`. There are 26
    rings and 5 "wholes".
- **`hemcheck.py`** poses the thighs (`:27`), measures how far each hem point sits off its neighbours' line (`:42`),
  and draws the result.
- **Weights.** `skin.py` (`weights` `:179`) gets Blender bone-heat weights through `bind.py`. `rig.py` fits a template
  by ICP with scipy `least_squares` (`:84`).
- **What the Wardrobe does with it.** It keeps the rings (§11). `uncover.py`, `keep_detail` and `hemcheck.py` are the
  references for 7.8, 7.3 and D5. It replaces the per-garment placement code.

### 2.6 The People window's Clothes mode (Clay)

- `peopleModes.tsx:13` defines `Mode` as `'clothes' | 'rig' | 'pose' | 'anim'`.
- **`HumansLibrary.tsx`:**
  - `GARMENTS` (`:89-98`) lists the rings of the trousers, shirt, hat and shoes.
  - `writeRings` `:158`, `wear` `:166`, `stepShirt` `:178`.
  - Edit mode is on for the hero only (`:358`).
  - The panel (`:1036`) is `heroItems` for the hero, or `lookItems` for a street person's `PersonLook`
    (`peoplePreview.ts:40`).
- **`src/editor/modules/heroClothes.tsx`** keeps the row `heroClothes` (`:15`), applies it through `setRingEdits`
  (`:36`) and saves it to `settings.hero` (`:38-45`).
- **The weight brush.** The only one is Clay's `src/editor/rig/paint.ts` (`WeightBrush` `:47`), and it is tied to the
  hero (`heroRingUniform`, `heroWeightViews`, `:12-14`). Adam has none.

## 3. Reusable geometry code

### 3.1 `$CLAY_ROOT/wasm/remesh-core`

This is a copy of Kobina's remesher kept for the record; Clay does not build it (`src/editor/vendor/remesh/README.md`).

| API | Where | Notes |
|---|---|---|
| `Bvh::build(&[(u32, [V3; 3])])` | `bvh.rs:66` | Median split, 4 triangles a leaf, plain Rust, f32 |
| `Bvh::closest(p, max_d2) -> Option<Near>` | `bvh.rs:121` | **Returns the caller's triangle id, the barycentrics `b: [f32; 3]`, the point and the squared distance** |
| `Bvh::ray(o, d, tmax, accept)` | `bvh.rs:166` | First hit on either face, filtered per triangle; returns id and barycentrics |
| k nearest, or all within a radius | none | B1 and §7.2 need this |
| `closest_on_tri` | `math.rs:116` | Ericson's method, the same as `contract.ts`'s `closestBary` |

The traversal stacks are fixed at 96 entries and silently drop nodes beyond that (`bvh.rs:127`, `:173`).

**Dependencies:** wasm-bindgen =0.2.129 and quadrs =1.0.0. quadrs depends on glam 0.32.1, is used only by `quad.rs`,
and can't be switched off with a feature.

**Can `wasm/accra-human` take it as a `path =` dependency without adding crates to Clay's lockfile?**

- **Clay's lockfile: yes.** remesh-core 0.1.0, quadrs 1.0.0 and glam 0.32.1 are already in Clay's
  `wasm/remesh-core/Cargo.lock`, and `check-clay.mjs:67-78` accepts any version that any Clay lockfile holds.
- **Our lockfile: it changes.** It gains 3 packages, so the `--locked` build fails until the lockfile is regenerated.
  Both `.crate` files are in `~/.cargo/registry/cache`, so this should work offline (UNCONFIRMED, not run).
- **Build output.** The `Remesher` wasm-bindgen exports (`lib.rs:31`) would probably end up in `accra_human.wasm`, and
  quadrs would be compiled along with it (UNCONFIRMED, not built).
- **Coverage.** It still lacks the k-nearest query.

ADR 0.6 decides between this dependency and our own BVH of about 250 lines modelled on `bvh.rs`.

### 3.2 The vendored remesher and the model editor

- **`src/editor/vendor/remesh`:**
  - It holds the worker, the protocol and the built wasm.
  - `exporters.ts:17` writes a GLB through three's GLTFExporter; `:25` writes an OBJ.
  - Its texture bake makes new UVs, which garments can't take (`phase-0.md` §4).
- **`src/editor/model/ops.ts`** (topology edits such as slice `:276`) and **`sculpt.ts`** (`Stroke` `:47`, brushes on
  welded vertices) have no geometry queries the kernel can use.
- **`glb.ts`:**
  - `readModel` (`:189`) and `writeOverlay` (`:358`) are pure and run in Node (`tools/models/glbcheck.mjs`).
  - It reads float positions, normals, `TEXCOORD_0`, triangles and nodes.
  - It reads and writes **no skins, joints, weights or textures**: enough for a static garment's geometry, not for a
    skinned export.

### 3.3 numpy and scipy in `tools/npc/hero/*.py`

These are reference behaviours only; under W14 the Rust kernel is the product.

- ICP with `least_squares`: `rig.py:84-114`.
- Laplacian least squares with `spsolve`: `dress.py:471-474`.
- SVD axis and plane fits: `dress.py:318`, `rings.py:128` and `:145`.
- Cone rays and dijkstra margins: `uncover.py:122-230`.

### 3.4 three.js loaders under Node

Tested on Node 26.5 with Clay's three 0.186.1, reading files only:

- **`OBJLoader.parse` works.** It returns position, normal and uv.
- **`GLTFLoader.parse` fails** with "self is not defined". With `globalThis.self = globalThis` set, it parses the CC-BY
  tee's geometry (15,416 vertices), but every texture fails to load.
- **`MTLLoader` was not tested (UNCONFIRMED).** Its textures need a DOM.
- **fflate:** `unzipSync` is in Clay's `node_modules/fflate`.

## 4. Adam's pieces the Wardrobe builds on

### 4.1 `src/human/contract.ts` (CONTRACT_VERSION 1)

| Item | Where | What it gives |
|---|---|---|
| `BODY_REGIONS` (18) | `:28-31` | §5's list exactly. `contract.bin` labels all 13,380 base vertices from the rig's weights (`tools/human/contract.mjs`) |
| `LANDMARKS` (37) | `:35-40` | §5's list exactly, as `{tri, bary}` on base triangles; `landmarkAt` `:208` |
| `SOCKETS` (24) | `:44-48` | Regressed like the joints; `socketAt` `:215` |
| `readWeights`, `renderTopology`, `basePositions` | `:123-166` | Rig weights, and conversion between render order and base order |
| `TriIndex` | `:252-297` | A hashed 2 cm lattice for the closest triangle. **Not a BVH** |
| `bindToBody` / `placeOnBody` | `:304-352` | §7.1 with one anchor, plus §7.4's push. No multi-anchor, no detail, no relaxation |
| `HideMask`, `hiddenFaces` | `:357-371` | Regions or a triangle bitset, OR-ed; base topology only |
| `shoePose` | `:402-411` | §7.10's formula |
| `withBaseLayer`, `Outfit` | `:416-433` | W12: under 18 the base layer is always first |

The self-checks are in `tools/human/contract.mjs:335-369`. The DNA already has `wardrobe?: WardrobeRef[]`
(`dna.gen.ts:40`).

### 4.2 `src/human/baseLayer.ts`

The layer is the body's own triangles where `contract.bin`'s field is over `iso` (`baseLayerIndices` `:41`), lifted
at every bake (`BaseLayerShape` `:99`); `street.ts:1-14` lays its hem on each level's edges. Base-slot garments
replace its shape but must keep the lock.

### 4.3 The worker and wasm pattern

- **`client.ts`:**
  - `ask` (`:23`) posts a request with an id and a transfer list.
  - `latest(lane)` (`:32`) keeps only the newest request in a lane.
  - `expect` (`:62`) narrows a reply to the expected type.
- **`protocol.ts`:** requests at `:27-46`, replies at `:261-271`, the `Bake` type at `:210-230`.
- **`worker.ts`:**
  - One wasm instance (`:10`), and one `Human` made on `load`.
  - Requests run in order (`:195`).
  - `bake` (`:93-133`) reads the `*_ptr` views, copies them out (`:27`) and transfers the buffers (`:132`).

A `fitOutfit` request would be one more case here, with its garments kept in the `Human` the way the levels are
(`load_levels`, `api.rs:589`).

### 4.4 The crate's modules (`wasm/accra-human/src/`)

| Module | What it does |
|---|---|
| `api` | The worker's `Human`: a DNA goes in; bakes, levels, rig, pose and expressions come out through pointer views |
| `bake` | Morphed positions, normals and tangents on the render topology |
| `dna`, `schema`, `names` | HumanDNA's schema table, the validator, the binary form and its name dictionary |
| `morph`, `htgt`, `pack` | Target weights, the HTGT bundles, the pack loader |
| `measure`, `solve` | Girths and lengths; the Levenberg–Marquardt measurement solve |
| `rig`, `pose` | MakeHuman's 163-bone rig and its 18-bone reduction; posing, twist bones and correctives |
| `levels` | The close, near, middle and far levels, gathered from the editor bake |
| `face`, `expr` | Face landmarks, parts and the sculpt solve; ARKit expressions |
| `identity`, `space` | Identity safety and the plausibility Gaussian |
| `json`, `lib` | A JSON reader with no dependencies; the module list and `hash32` |

Task 0.3's `wardrobe` module was being added while this was written, in the same Phase 0 session: there is an
uncommitted `pub mod wardrobe;` in `lib.rs` and a `src/wardrobe/mod.rs`. This recon did not look at it.

### 4.5 Adding a "Wardrobe" mode to the window

ADR-0005 made the Adam window (`src/editor/human/HumanWindow.tsx`) a sibling of Clay's People window. The mode
is already reserved:

- `'wardrobe'` is in `Mode` (`model.ts:31`) and `MODES` (`:35`).
- The toolbox shows it switched off: `later(['wardrobe'])` (`HumanWindow.tsx:85`).
- The Presets Clothing tab is a placeholder (`:907`).

To add the mode:

1. Write a panel file in the shape of `BodyHairPanel.tsx`: a tool definition, the panel, the options and the hint.
2. Wire it in at `ToolId` `:64`, `MODE_TOOLS` `:66`, `:85`, `ON_TOOLS` `:87`, the tab tables `:160`, `:164`, `:173`
   and `:206`, a key `:372`, the panel `:410`, the hint `:543` and the options `:595`.
3. Fitted garments would be drawn beside the base layer's code in `stage.ts` (`:552-637`).

PROMPT §12 says the Wardrobe "grows out of the People window's Clothes mode", while the hero's rings stay in Clay's
window. Where the Wardrobe mode should live needs Kobina's word.

## 5. The hair API that hats touch

**In Clay:**

- **The prompt's location is out of date.** `SLOT_ROLES` is in `src/hair/slots.ts:20` (16 roles), not in `ped.rs`.
- **`ped.rs` holds the cap rule:**
  - **`FLAT_M = 0b0000_1111` and `FLAT_F = 0b0011_1110`** (`:446-448`) mark which styles a cap or a load can go
    over.
  - Under a cap only those styles are drawn (`:760-768`).
  - A cap goes to 13% of grown men who aren't old and 4% of boys, never to women (`:762`), and sets `O_CAP` (`:784`).
- **`src/hair/scalp.ts:1-7`:** under a cap or a load, and at the far level, the street head draws the style's scalp
  map instead of the cards, at the cost of one texture fetch (`scalpMaps` `:28`, `SCALP_GLSL` `:52`).

**In Adam (`src/human/hair/`):**

- `dna.ts:3-4` names Clay's slots `s0`–`s15`.
- `fit.ts` binds strands to hm08 triangles (`Binding` `:189`) and warps cards through anchors (`HeadWarp` `:48`).
- `Grown.scalp` (`protocol.ts:89-91`) is the scalp map; `runtime.ts:280` can draw a style as that map alone.
- **Nothing here handles a hat yet:** there is no `HatVolume`, and no culling or flattening under a crown.
- G5 can hook into the bound roots, the card warp, and a cover like `setBodyCover` (`stage.ts:637`).

## 6. Task 0.2: §5's contract, present and missing

`wasm/accra-human` and `src/human/contract.ts` both exist, so nothing needs a scaffold.

| §5 item | State | Detail |
|---|---|---|
| Reference bodies | **Missing** | Only DNAs in the untracked `examples/wardrobe_bodies.rs` (ages 1, 6, 14 and 30). No `AgeBand` type, nothing in the pack, no GLB (0.7) |
| Body cage | **Missing** | No cage code anywhere. Binding uses the full base mesh (13,380 vertices, 26,756 triangles) |
| Region labels, landmarks | **Present** | In `contract.ts` and `contract.bin`. The bake doesn't return contract landmarks: `landmark_positions` (`api.rs:445`) gives the face's |
| Skeleton, weights | **Present** | MakeHuman's 163 bones (`root`, `spine05`, `upperleg01.L` …), not VRM names. Up to 9 weights per vertex, cut to 8 in the editor and 4 at close (`pose.rs:11-14`, `levels.rs:10-11`) |
| Correctives | **Partial** | Made per body at bake time (dual-quaternion minus linear, `make_shapes` `pose.rs:542`). They aren't stored, and `pose_keys` (`api.rs:540`) gives only the key weights. §7.7 needs the shapes exported |
| Hide-mask channel | **Partial** | Base topology only; no per-level bitset |
| `bakeBody` | **Partial** | `bake` returns positions, normals, tangents, measures, street joints and levels. No cage, contract landmarks or `skeletonBind`; the full-rig joints (`joints_ptr`, `api.rs:548`) aren't posted |
| Identity bases | **Present** | Per variant in `identity.bin` (`archetypes.ts:45-73`). `build` is Clay's GLSL from rest position and bone weights (`bodyShape.ts:6-25`), so a garment with the body's weights follows it. Whether the cloth gap survives that is UNCONFIRMED |
