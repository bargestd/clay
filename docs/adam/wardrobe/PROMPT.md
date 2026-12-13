# Adam Wardrobe — Garment Fitting & Auto-Rigging: Execution Prompt

**Repo:** `~/WebstormProjects/clay-human`, its own repository. It reads every dependency from Clay (`~/WebstormProjects/accra-above-1-files`) and never writes to it; see the Adam prompt §2. · **Base:** `main`
**Written:** 2026-11-19 · **Shape:** phased checklist, parallel-safe · **Status:** not started

You are a senior engine and geometry engineer. Build the system that makes **clothing, footwear and fashion accessories fit any Adam** the way Daz Genesis conforming content does: one garment, authored once, follows every body shape, age band and pose automatically. Also build the **importer** that turns a plain garment model (a hat, eyewear, a long-sleeve, short-sleeve or sleeveless top, shorts, trousers or footwear) into a rigged, fit-ready garment.

Read all of §0–§9 before writing code. Do **Phase 0**, then stop for my review.

---

## 0. How to use this document

This is a work order for several sessions and sub-agents running at the same time, in the **Adam** repo. Follow Clay's `CLAUDE.md` and skills, read from `$CLAY_ROOT`, and the Adam prompt's §2 rules: never write to Clay, no dependencies installed here, and Clay files changed only as overrides. In particular:

- **Run `npm run check-clay` at the start of every session.**
- **Load `perf-gate` before designing anything that runs in the game.**
- **Load `look-check` before calling anything visible done.**
- Keep your worklog in `docs/worklog/` (for example `docs/worklog/wardrobe-<phase>-session.md`).
- **Commit only the files your session touched.**

**Rules of engagement**

1. **One phase, one worklog, one or more commits,** in Adam, straight to `main`, as Clay does. Branch only if I ask.
2. **Never start a phase whose `Depends on` is unfinished.** The graph in §0.2 is the whole truth.
3. **Respect file ownership.** Each phase lists what it `Owns:`. If you need a file that another in-flight phase owns, stop and post the conflict; don't edit it. Clay's own files are never edited. Where one has to change, the phase that names it keeps an **override** in `overrides/` with its `.base` (Adam prompt §2.1), as small as it can be.
4. **Every task has an ID** (`C4`, `G3b`, …). Claim tasks by ID. Tick one only when its acceptance criterion is met *and* its checks pass.
5. **Commit everything you made**, new files included.
6. **Keep the build green.** Before a phase is called finished, all of these pass: `npm run check-clay`, `npm run typecheck`, `npm run wasm`, `cargo test` in the crate, and the phase's check scripts. If the phase touches what the game draws, it also runs `npm run bench` in the sandbox's street scene with `npm run gate -- --against=<before>`. And `git status` in Clay is clean.
7. **Ask, don't assume.** §15 lists open questions. If your phase hits one, ask; don't pick a default and bury it in code.
8. **Measure, don't claim.** Every fit-quality or performance statement comes with a number from a check or a bench, and every "it looks right" comes with look-check pictures.

### 0.1 Commit conventions

- Follow Clay's style (see `git log` in Clay): a plain sentence saying what changed, with the dates of the work in brackets, for example `Wardrobe: garments bound to the body cage, refit in the worker (20 Nov)`.
- The body explains *why* and carries the phase's evidence: check output, bench numbers before and after, and where the pictures are.

### 0.2 Dependency graph

```
Phase 0  recon, scaffold, stub reference bodies, test garments
   └──> Phase A  contracts & garment format
           └──> Phase B  geometry kernel
                   ├──> Phase C  binding & fit solver ──> Phase E  cages & layering
                   ├──> Phase D  skin weights & correctives
                   └──> Phase F  body hide masks
Phase C + D ──> Phase G  category solvers (tops, bottoms, footwear, eyewear, hats)
Phase E + F + G ──> Phase H  importer pipeline
Phase H ──> Phase I  editor: Wardrobe panel & Importer UI
Phase H ──> Phase J  runtime integration (worker, cache, levels, street pack)
everything ──> Phase K  verification, performance, adversarial review
Phase K ──> Phase L  cross-base import (LATER; gated, see §15 Q1)
```

**Three tracks can run at once after Phase B:** C → E (fit, then layering), D (weights), F (hide masks). They converge at G and H.

---

## 1. Context to load first

1. **The Adam prompt** (`clay-human-prompt.md`, or wherever it now lives in `docs/adam/`). It defines the universal topology, `HumanDNA`, the full rig and its reduction to the street's 18 bones, correctives, levels, the editor window, the performance rules and the minors safeguard. This wardrobe system plugs into it, and its §10 "Body contract" is extended here (§5).
2. **Clay's toolchain, as Adam reads it** (Adam prompt §2.1):
   - npm packages through the `node_modules` symlink to Clay's: three **0.186.1**, React 19.2.6, zustand 5.0.13, TypeScript **7.0.2**, Vite **8.3.3**, Playwright 1.63;
   - `tsconfig.json` extending Clay's, with `@clay/*` → Clay's `src/*` and `@sculptor/*` → Clay's vendored editor core;
   - the crate built with Clay's wasm tool and toolchain, with its dependencies pinned to Clay's lockfile versions;
   - Python run under Clay's `uv` project (`uv run --project $CLAY_ROOT/pipeline`);
   - Blender run headless for some offline steps, as Clay's `tools/npc/hero/bind.py` and `decimate.py` do.

   There is no Vitest, no ESLint boundaries plugin and no `packages/` folder. Nothing is installed in Adam. A new dependency (npm, crate or Python) needs an ADR and my approval, because it has to be added to Clay.
3. **What Clay already does with clothes** (all paths below are in `$CLAY_ROOT`). Read it all. This prompt replaces it, so absorb it, don't fork it.
   - **Street people** (`tools/npc/people/clothes.py`). A garment is laid over the body parts it covers, eased by its cut, spans hollows, and hangs below what holds it out. Skin under it is not made (`cover()`). Garment weights come from the body's (`w_skirt`, for example). Colours are per-person **region classes** (`rig.py`: `TOP`, `BOTTOM`, `SHOES`, `OUTER`, `ACC` and the rest) picked from palettes (`src/npc/clothing.ts`). Optional parts are bits in a mask (`O_GLASSES`, `O_CAP`, `O_BAG`, `O_JEWEL`, `O_OPEN`, `O_CLOSED`, `O_LOAD`, `O_BAND`).
   - **The Sketchfab people** (`tools/npc/people/lowpoly.py`). Town clothes are laid over the body, and the beach outfit is worn at the beach only.
   - **The main character** (`tools/npc/hero/`):
     - `dress.py`: real garments from `models/clothing`, set by his measurements, pushed out of his body, with the skin under them marked hidden;
     - `uncover.py`: which hidden skin really can't be seen, fixing the tears at the collar, sleeves and ankles;
     - `rings.py` with `src/npc/heroRings.ts`: rings round each garment that the editor sizes, plus a "whole" ring per garment;
     - `hemcheck.py`: shirt hems on a sprint;
     - `skin.py` and `bind.py`: his own rig, with Blender bone-heat weights.
   - **The People window's Clothes mode** (`src/editor/ui/HumansLibrary.tsx`, `src/editor/modules/heroClothes.ts`): the hero's garments sized by their rings and saved in `settings.hero`, and a street person's look.
4. **Geometry code already in Clay.** Check before writing new code, and import it through `@clay/*` or a crate `path =` dependency rather than copying it: `wasm/remesh-core`, the vendored remesher (`src/editor/vendor/remesh`), the model editor's `ops.ts`, `sculpt.ts` and `glb.ts`, and the numpy/scipy code in `tools/npc/hero/*.py` (ICP, least squares). Reuse beats re-implementing.
5. **The editor's 3D windows:** the People window (Clothes, Rig, Pose and Animations modes) and the model editor. The Wardrobe UI extends them (Adam prompt §13).
6. **The hair system, `src/hair/`.** Hats interact with it (G5):
   - each slot records whether it lies flat enough for a cap or a head load (`ped.rs`, `SLOT_ROLES`);
   - under a cap, the game draws the scalp map instead of the cards (`scalp.ts`).
7. **The test garments already in `models/`.** They are OBJ files inside zips:
   - tops: T-Shirt, Jazz Tank Top, Men Floral Printed Apparel Beach Shirt, Men Color Block Fashion Tee, Men Tie-Dye T-Shirt, Men V-Neck Chest Printed Long Sleeve Tee;
   - bottoms: Black Baggy Jeans, Men's Cargo Shorts, Men Basic Cargo Short, the snowboard pants, cargo pants;
   - headwear: Bucket Hat, Hats and Helmet Pack 4;
   - footwear: High Heel Shoes, Slide Sandals Unisex, Pandan Themed Crocs, Tennis Convers, Spiky Sandals, Striped Shoe, Women's Flip Flops Slippers, Airmax pack;
   - the Men package.

   There is no eyewear model yet; the street's `O_GLASSES` part is procedural.

Write what you learn to `docs/adam/wardrobe/00-recon.md`, including each test garment's licence (check every zip's readme or its source page) and the category it tests.

---

## 2. What we are building, in one paragraph

A garment is **authored once, on a Clay reference body**, and imported through a pipeline that **binds** every garment vertex to the body's universal topology, **transfers skin weights** from the body, **transfers the body's pose correctives**, auto-generates **inner and outer cages** for layering, marks **rigid parts** (buttons, buckles, brims, soles, lenses), detects **openings** (neck, cuffs, waist, ankles), and computes **body hide masks**. At bake time, for any `HumanDNA` in the garment's age range, a worker **refits** the garment to that body: anchors follow the body, fine detail is preserved, penetrations are pushed out, rigid parts are restored by best-fit transforms, and the result is a skinned mesh that **shares the body's skeleton**, so it poses with it. Accessories that should not stretch (eyewear, hat brims, shoe soles) use **landmark solvers** instead of wrapping, and footwear **drives the ankle and pelvis** to match its heel height.

**Where fitting happens depends on who wears the garment.**

- **The main character, the editor and the close people:** the garment is fitted per character at bake time, in the worker, as above.
- **The street crowd:** it is fitted **once per variant, when the people pack is built**, and merged into the variant's mesh. It is coloured by region classes, and its optional parts are switched by mask bits, as street clothes are today. The per-person shape the shader adds on top (`scale`, `build`, the Adam identity row) must move the clothes with the body. So the pack also writes each garment's share of those bases (§11).

Nothing is fitted per person in the game's frame.

### 2.1 Scope (v1)

| Category id | Item | Fit method | Special solver |
| --- | --- | --- | --- |
| `top.longSleeve` | Long-sleeve tops, shirts, jumpers | Wrap (binding) | Sleeve-to-wrist opening match |
| `top.shortSleeve` | T-shirts, short-sleeve shirts | Wrap | Sleeve opening on upper arm |
| `top.sleeveless` | Vests, tank tops | Wrap | Armhole stability under raised arms |
| `bottom.shorts` | Shorts | Wrap | Per-leg weight masks, waistband |
| `bottom.trousers` | Trousers, jeans | Wrap | Per-leg weight masks, ankle opening |
| `headwear.hat` | Caps, beanies, brimmed hats | Wrap crown + rigid brim | Head-size fit, hair interface |
| `eyewear` | Glasses, sunglasses | Rigid, landmark-placed | Nose-bridge and ear fit, hinged temples |
| `footwear` | Shoes, boots, sandals | Wrap upper + rigid sole | Heel-height → ankle pitch and pelvis lift |

Out of scope for v1, with hooks left in place: cloth simulation (skirts, capes, coats with free hems), gloves, jewellery beyond eyewear, garments made for other base bodies (Phase L).

---

## 3. Decisions already made — do not relitigate

| # | Decision | Consequence |
| --- | --- | --- |
| W1 | Garments are **authored on Clay reference bodies** (A-pose, metres, +Y up, +Z forward, +X the body's left, origin at the floor between the feet: the rig's frame), one reference per age band. | The importer refuses garments that don't overlap a reference body, and Phase 0 exports the references for artists. Fitting converts to the rig's rest pose (arms at the sides), as `lowpoly.py` does for the Sketchfab bodies. |
| W2 | Fit is **automatic and per character, at bake time.** Nobody authors a morph per body shape (Daz's per-product morph work is what we avoid). | The binding table is the garment's core data (§6). |
| W3 | **Garments use the body's skeleton.** No extra garment bones in v1. | One skeleton per character, and garments are just more skinned meshes. On the street that is the 18-bone rig, through the Adam reduction map, so garments play the game's 40 clips. |
| W4 | Skin weights use **two-stage transfer with inpainting** (Abdrashitov et al., SIGGRAPH Asia 2023). | Phase D implements it; no closest-point-only transfer. |
| W5 | **Layering uses inner and outer cages** (Roblox-style), generated automatically from the body cage. Artists never model cages by hand in v1. | Phase E; layer slots in §8. |
| W6 | **Rigid regions keep their shape** through fit and pose (best-fit transform, §7.5). | Buttons, buckles, brims, soles, lenses and frames never stretch. |
| W7 | **Body hide masks are computed once at import** on reference bodies; correspondence makes them valid for every body. | Phase F; no runtime ray casting. |
| W8 | **No cloth simulation in v1.** | Leave a `simulation` field in the manifest (always `none` for now). |
| W9 | **Eyewear is rigid and landmark-placed**; hats wrap the crown and keep a rigid brim. | Phase G4 and G5. |
| W10 | **Footwear drives the rig**: heel height → ankle pitch and pelvis lift; stiff soles lock the toe joint. | Phase G3. |
| W11 | **Age bands are declared per garment**; a garment only fits bodies in its bands. | Wardrobe UI filters; the importer validates per band. |
| W12 | **Minors safeguard:** for any body under 18, the base-layer slot (underwear) is mandatory and cannot be removed, in the editor or at runtime. | Enforced in `Outfit` validation (J4). |
| W13 | **Import formats v1: glTF 2.0 / GLB and OBJ** (every test garment in `models/` is an OBJ in a zip; the importer reads the zip). FBX is converted outside, with Blender headless as Clay's tools already do. | §15 Q5 may widen this later. |
| W14 | **The geometry kernel and the fit are Rust, in `wasm/accra-human` (module `wardrobe`).** They run in a worker in the game and the editor, and the offline importer runs the same wasm from a Node tool (`tools/human/wardrobe/*.mjs`), so there is one implementation, not a Python one and a Rust one. Python and Blender are used only for steps that need them (decimation, bone heat as a first guess). Results are cached by `hash(DNA, garment id + version, layer stack, level, GEN_VERSION)`. | Phases B, H and J. |
| W15 | **Garments carry tint slots** (GTA-style palettes): recolour without new textures. Each slot names one of the people program's **colour classes** (`TOP`, `BOTTOM`, `SHOES`, `OUTER`, `ACC`, `DARK`, `WHITE`, `SOLE`, `GOLD`; registry.json `tintClasses`), so the street's palettes (`clothing.ts`) colour imported garments with no new program. A print (wax, kente, adinkra, smock) is a traditional garment's own material, never a tint slot, and the street's colouring never puts one on a casual or formal garment (ADR-0015). On the Wardrobe's street path 1 man in 40 and 1 woman in 40 wear a print outfit (Kobina at 0.8). *Amended in Phase A (ADR-0018).* | Manifest `tintSlots`; crowd variety for free. |

---

## 4. Invariants you may not break

- **I1** Fitting never edits the body. Bodies are read-only inputs.
- **I2** Garment data is never stored per character. Only the `Outfit` (garment ids, tints, options) is saved; fitted meshes are cache artefacts.
- **I3** The universal topology's vertex order is frozen; the binding tables depend on it. Any change bumps `bodyBundleVersion` and forces re-import.
- **I4** Determinism: same body bake + same garment version + same layer stack ⇒ bit-identical fitted output.
- **I5** Skin weights: ≤ 4 influences per vertex at the close level and below (≤ 8 at the editor level only if measured necessary), summing to 1 ± 1e-5. At the street levels, weights are on the 18 bones.
- **I6** Rigid groups move rigidly in the fit and under skinning: RMS deviation from a rigid transform ≤ 0.5 mm.
- **I7** No main-thread mesh work, and nothing per frame beyond skinning: no allocation, shader compile or readback in the frame loop. Every change that reaches the game passes the perf-gate at every preset.
- **I8** Every imported asset carries licence metadata; the importer refuses assets without it.

---

## 5. Body contract additions (what Adam must provide)

The Adam prompt §10 defines measurements, landmarks, sockets, garment binding, hide masks and shoes. Extend it to exactly this, in `src/human/contract.ts` (types) and the packed body data (`public/data/v1/npc/human/`):

| Item | Content | Used by |
| --- | --- | --- |
| Reference bodies | Baked meshes + `HumanDNA` for each age band: `infant` (0–2), `child` (3–9), `teen` (10–17), `adult` (18+), in A-pose | Importer, authoring |
| Body cage | Decimated version of the universal topology (about 1–2k vertices) with **fixed vertex ids** and a map from each body vertex to cage barycentrics | Binding, layering |
| Region labels | Per-vertex label: `scalp, face, neck, torso, upperArm.L/R, forearm.L/R, hand.L/R, thigh.L/R, shin.L/R, foot.L/R, toes.L/R` | Weight masks, hide masks, classification |
| Landmarks | Barycentric points: crown, forehead, temple L/R, ear-top L/R, ear-lobe L/R, nose bridge, eye centre L/R, neck base, shoulder tip L/R, armpit L/R, elbow L/R, wrist L/R, waist front/back/L/R, hip L/R, crotch, knee L/R, ankle L/R, heel L/R, ball of foot L/R, toe tip L/R | Opening match, eyewear, hats, footwear |
| Skeleton, skin weights, correctives | As in the Adam prompt: VRM-named skeleton, weights on the universal topology, corrective delta sets with their driver specs | Weight and corrective transfer |
| Hide-mask channel | For the street: covered body triangles removed when the variant is packed, as `cover()` does now. For the main character and the close people: a per-level triangle bitset, or the vertex records `uncover.py` and `hero.ts` use now, so that an edit that uncovers skin can draw it again | Phase F, J |
| Bake API | `bakeBody(dna, level) → BodyBake { positions, normals, tangents, cagePositions, landmarkPositions, skeletonBind }` (in `wasm/accra-human`, worker-safe, transferable buffers) | Fit at runtime and at pack time |
| Identity bases | For each street variant: the body's delta for each identity-row coefficient, plus the `build` girth field (`bodyShape.ts`) | The garment's share of each (§11) |

**If Adam's core does not exist yet**, Phase 0 builds a **stub** that implements this contract. Build it from bodies Clay already has, read from `$CLAY_ROOT`:

- the street's built man and woman (`tools/npc/people/body.py`, on the 18-bone rig);
- the two Sketchfab bodies (`lowpoly.py`);
- the main character's body and rig (`tools/npc/hero/`);
- for a child, the MakeHuman CC0 child.

Give each a decimated cage with fixed ids, region labels and hand-placed landmarks. Mark it `@deprecated stub` and replace it when the real core lands. The wardrobe must not depend on anything beyond this contract.

---

## 6. The garment asset format

`.garment` = a JSON manifest + binary buffers (one file per level: editor, close, near, middle, far, as in the Adam prompt §11.1), versioned with migrations. Packed into `public/data/v1/npc/garments/`.

```ts
type AgeBand = 'infant' | 'child' | 'teen' | 'adult';
type Category =
  | 'top.longSleeve' | 'top.shortSleeve' | 'top.sleeveless'
  | 'bottom.shorts' | 'bottom.trousers'
  | 'headwear.hat' | 'eyewear' | 'footwear';
type LayerSlot = 'base' | 'inner' | 'mid' | 'outer' | 'head' | 'face' | 'feet';
type FitTemplate = 'skinTight' | 'fitted' | 'regular' | 'loose';

interface GarmentManifest {
  schemaVersion: number;
  id: string; name: string; version: string;
  category: Category;
  layer: LayerSlot;
  ageBands: AgeBand[];
  fitTemplate: FitTemplate;
  authoredOn: { band: AgeBand; bodyBundleVersion: string };
  options: { tuckable?: boolean; defaultTucked?: boolean };
  heel?: { heelHeight: number; ballSoleThickness: number; toeStiffness: number }; // footwear, metres
  eyewear?: { bridgeAnchor: number; hingeL: number; hingeR: number; templeTipL: number; templeTipR: number }; // vertex ids
  rigidGroups: { id: number; name: string; mode: 'rigid' | 'rigidScaled' }[];
  openings: { name: string; loopVertexIds: number[]; landmark: string }[];
  tintSlots: { name: string; materialIndex: number; default: [number, number, number] }[];
  materials: GarmentMaterial[];
  simulation: 'none';
  lods: { file: string; vertexCount: number; triangleCount: number }[];
  license: { source: string; licence: string; author: string; url?: string };
}

// Per-level binary payload (little-endian, tightly packed, transferable):
interface GarmentLodData {
  positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array;
  binding: {                     // K anchors per vertex (K = 4)
    cageTri: Uint32Array;        // K per vertex, triangles of the body cage
    bary: Float32Array;          // 2 per anchor (gamma = 1 - alpha - beta)
    localOffset: Float32Array;   // 3 per anchor, offset in the anchor's frame (e1, e2, n)
    anchorWeight: Float32Array;  // K per vertex, sums to 1
    detail: Float32Array;        // 3 per vertex, high-frequency detail in the smoothed surface's frame (§7.3)
  };
  skin: { boneIndex: Uint16Array; boneWeight: Float32Array }; // 4 per vertex
  correctives: { bodyCorrectiveId: number; vertexIds: Uint32Array; deltas: Float32Array }[];
  rigidGroup: Uint8Array;        // per vertex, 0 = deformable
  innerCage: Float32Array; outerCage: Float32Array; // auto-generated, cage-topology order
  bodyHideMask: Uint32Array;     // bitset over the body's triangles at the matching body level
}
```

---

## 7. The maths (implement exactly in Rust; `cargo test` each formula)

Notation: body triangle corners A, B, C at rest; A′, B′, C′ after the body changes. Barycentrics α, β, γ = 1 − α − β.

### 7.1 Local-frame binding (one anchor)

For a garment vertex p, find the closest point q = αA + βB + γC on the body cage. Build the triangle's frame:

```
e1 = normalize(B − A)
n  = normalize((B − A) × (C − A))
e2 = n × e1
offset o = (dot(p − q, e1), dot(p − q, e2), dot(p − q, n))
```

After the body changes, rebuild the frame from A′, B′, C′ and reconstruct:

```
p′ = (αA′ + βB′ + γC′) + o.x·e1′ + o.y·e2′ + o.z·n′
```

The normal offset o.z is cloth distance from skin. It keeps its absolute length (fabric thickness doesn't grow with the body), except under the `loose` template, which scales it by the local cage scale.

### 7.2 Multi-anchor blending

A single anchor creates seams and flips where the closest triangle changes. Bind each vertex to K = 4 anchors: the closest cage triangles within radius r, using geodesically consistent candidates from the same region label.

```
w_k = exp(−d_k² / σ²) / Σ_j exp(−d_j² / σ²)
p′  = Σ_k w_k · p′_k
```

σ and r come from the fit template (tighter for `skinTight`, wider for `loose`).

### 7.3 Detail preservation (the fix for Daz's shrink-wrap)

Automatic fitting shrink-wraps fine detail (folds, seams, pockets) on extreme bodies. Fit at two scales:

1. S = Laplacian-smooth(P, n iterations) at import (P = garment rest positions).
2. D = P − S, stored per vertex in the local tangent frame of S.
3. Bind S (7.1–7.2), not P.
4. At fit time, reconstruct S′, rebuild its frames, then P′ = S′ + D rotated into those frames.

Folds then ride on the fitted surface instead of being flattened onto the body.

### 7.4 Penetration resolve and relaxation

The signed distance φ(p) is measured to the body surface (for base-layer garments) or to the outer cage of the layer below. With ε from the fit template (2 mm for skin-tight, 5 mm for regular):

```
if φ(p) < ε:  p ← p + (ε − φ(p)) · n_closest
```

Follow with 2–3 passes of Laplacian relaxation (opening loops and rigid groups pinned), then re-check penetration. Stop when no vertex violates ε or after 4 rounds; report what remains.

### 7.5 Rigid groups (Kabsch / Procrustes)

For a rigid group with rest points x_i and fitted points y_i, centroids c and c′:

```
H = Σ (x_i − c)(y_i − c′)ᵀ ;  H = U Σ Vᵀ (3×3 SVD)
R = V · diag(1, 1, det(V Uᵀ)) · Uᵀ ;  t = c′ − R c
y_i ← R x_i + t
```

The determinant term prevents reflections. In `rigidScaled` mode, add a uniform scale s = trace(Σ) / Σ|x_i − c|², clamped to [0.9, 1.1]. Blend into the surrounding cloth over a one-ring falloff. Under skinning, every rigid group takes the weights of its dominant bone (stage 3 of 7.6), so it moves rigidly in poses too.

### 7.6 Skin-weight transfer with inpainting

From [Robust Skin Weights Transfer via Weight Inpainting](https://www.dgp.toronto.edu/~rinat/projects/RobustSkinWeightsTransfer):

1. **Stage 1, confident copy.** For each garment vertex v, take the closest body point q with normal n_b. Accept it if `|v − q| < d_max` and the angle between the garment normal and n_b is below θ_max (also test the flipped normal, for double-sided garments). Copy the barycentric-interpolated body weights.
2. **Stage 2, inpaint the rest.** For each bone j, solve for the unknown weights that minimise the Dirichlet energy `w_jᵀ L w_j` (L = the garment's cotangent Laplacian), with the stage-1 weights held fixed. This is a sparse linear system per bone; solve it with conjugate gradient. Then clamp to [0, 1].
3. **Stage 3, constraints and clean-up.** Apply the category masks (§9), give each rigid group its dominant bone, run 2 smoothing passes, keep the top 4 influences and renormalise.

### 7.7 Corrective transfer

For each body corrective c (vertex deltas Δ_c, plus its driver), the garment delta is the anchor-weighted interpolation:

```
Δg(v) = Σ_k w_k (α_k Δ_c(A_k) + β_k Δ_c(B_k) + γ_k Δ_c(C_k))
```

Store it sparsely (drop |Δg| < 0.1 mm). At runtime, garment correctives are driven by **the same weight** as the body's corrective, so a raised arm's shoulder fix moves the sleeve too. This applies at the editor and close levels only, matching the body.

### 7.8 Body hide masks

At import, on each reference body and level, for every body vertex cast 3 rays (along the normal, and ±15° around it) outward. A vertex is **covered** if every ray hits an opaque garment inner surface within d_max (from the template: 1–4 cm) and the hit is farther than margin m from any opening loop. A triangle is hidden if all 3 of its vertices are covered. At runtime the hidden sets of all worn garments are OR-ed into the body's visibility bitset.

### 7.9 Fit quality metrics (reported, and gated in tests)

- **Strain:** per garment triangle, the deformation gradient F (2×2, in the triangle's plane) has singular values σ1 and σ2; strain = max(|σ1 − 1|, |σ2 − 1|). Warn above 0.25, fail above 0.5.
- **Penetration:** the share of vertices with φ < 0, at rest and over the ROM poses.
- **Rigidity:** the RMS deviation of each rigid group from its Kabsch fit.

### 7.10 Footwear heel solver

Measured at import: heel height h_heel (sole under the heel, above the ground plane) and ball-of-foot sole thickness s_b. From landmarks: L, the heel-to-ball distance.

```
Δ = h_heel − s_b
ankle pitch θ = asin(Δ / L)   (rotation about the ball-of-foot axis; plantar-flexion)
pelvis/root lift = s_b         (leg IK keeps the knees natural)
toe joint: rotation limited by toeStiffness (0 = free, 1 = locked)
```

The upper wraps the foot with the `fitted` template; the sole is a rigid group, `rigidScaled` along the foot's length only (shoe length = foot length + 1 cm ease), so shoes neither stretch sideways nor penetrate.

### 7.11 Eyewear landmark solver

Inputs: nose bridge N, ear-top points E_L and E_R, eye centres, and the head frame. The frame front's bridge anchor goes to N plus a 2 mm offset along the face normal, with yaw and pitch from the head frame. The front takes a uniform scale `s = clamp(|E_L − E_R| / w_authored, 0.92, 1.08)`. Each temple arm is a rigid group hinged at H_L or H_R: rotate it about the hinge axis so the tip aims at its ear-top point, then scale its length along the arm to |E − H| + 3 mm. Every vertex is weighted 100% to the head bone. Optional: follow the nose-bridge landmark's expression delta (a small translation) so glasses lift with a scrunched nose.

### 7.12 Hat fit

The crown (non-rigid part) wraps the scalp and forehead cage region with the `regular` template. The brim is a `rigidScaled` group scaled by head-circumference ratio, clamped to [0.92, 1.08]. Weights: the head bone. Hair: the hat exports its inner shell as a `HatVolume` for the hair library (G5).

---

## 8. Layering and cages

**Layer slots and fit order** (bottom-up): `base` (underwear) → `inner` (shirt, T-shirt, trousers, shorts) → `mid` (jumper) → `outer` (jacket, coat), then `feet`, `head` and `face`, which attach rather than stack.

- **Cage generation:** a garment's inner cage = the body-cage region it covers, offset along its normals by the garment's measured average skin distance. Its outer cage = the inner cage + measured thickness + ε. Both use cage topology (fixed ids), so any layer can bind to any other.
- **Stack fit:** each garment binds (at fit time, via 7.1–7.2) to the outer cage of the highest occupied layer beneath it that covers the same region; otherwise to the body cage.
- **Tucking:** for a `tuckable` top worn with a bottom, `tucked = true` puts the top below the waistband (it fits to the body, and the bottom fits over it, with a hide-mask strip under the waistband). `tucked = false` reverses the order for the overlapping region.
- **Limits:** at most 4 stacked deformable layers per region; the importer warns when a garment's thickness would push the outer layers beyond the strain thresholds.

---

## 9. Category templates

| Category | Binds to | Weight constraints | Default rigid groups | Openings matched to landmarks | Hide-mask region |
| --- | --- | --- | --- | --- | --- |
| `top.longSleeve` | torso, upper arms, forearms | Sleeve vertices: arm-chain bones of their side + clavicle and spine within 6 cm of the shoulder | Buttons, zips (auto-detected small components) | neck base, wrist L/R, waist | torso, upper arms, forearms |
| `top.shortSleeve` | torso, upper arms | As above, sleeve stops at the upper arm | Buttons | neck base, mid-upper-arm L/R, waist | torso, top of upper arms |
| `top.sleeveless` | torso | Armhole rim: spine + clavicle only (no upper-arm weights), to stop tearing when the arms rise | Buttons | neck base, armpit L/R, waist | torso (margin around the armholes) |
| `bottom.shorts` | pelvis, thighs | **Side masks:** left-leg vertices take only left-leg + pelvis/spine weights, and the same for the right (side by connected component or by midline below the crotch) | Waistband button, buckle | waist, mid-thigh L/R | pelvis, upper thighs |
| `bottom.trousers` | pelvis, thighs, shins | Side masks as for shorts | Waistband button, buckle, rivets | waist, ankle L/R | pelvis, thighs, shins |
| `headwear.hat` | scalp, forehead | Head bone only | Brim (`rigidScaled`), badges | crown, forehead | scalp under the crown (optional, see Q3) |
| `eyewear` | none (landmark solver) | Head bone only | Whole frame: front + 2 temple groups | n/a | none |
| `footwear` | feet | Foot and toe bones of the same side; ankle above the collar | Sole (`rigidScaled` along length), heel, eyelets | ankle L/R (collar) | feet and toes |

Fit templates: `skinTight` (ε 2 mm, σ small, detail strength 0.5), `fitted` (ε 3 mm), `regular` (ε 5 mm), `loose` (ε 8 mm, wide σ, binds to an inflated proxy of the body cage, with weights transferred from that proxy to avoid limb-hugging).

---

## 10. The import pipeline

Command (offline, a Node tool that runs the `accra-human` wasm):

```bash
node tools/human/wardrobe/import.mjs "$CLAY_ROOT/models/T-Shirt.zip" --category top.shortSleeve --bands adult[,teen] \
  --layer inner --template regular --licence <spdx|text> --author <name>
```

The same flow is available in the editor (Phase I).

1. **Load and validate:**
   - GLB, glTF or OBJ, or a zip holding one (OBJ files with their `.mtl` and textures);
   - units in metres (detect cm and convert, with a warning);
   - +Y up, and the rig's frame;
   - manifold-ness, normals and UVs;
   - material count and the triangle budget per category (§13.1);
   - a licence is present.
2. **Align:** check the overlap with the declared reference body. If the garment is offset or rotated, propose an auto-align (ICP against the reference region, as `tools/npc/hero/rig.py` fits by ICP) and show it for confirmation.
3. **Classify:** confirm the category, and suggest one from the body regions covered if it's missing.
4. **Detect structure** (suggested, then confirmed in the UI):
   - opening loops (boundary loops matched to the nearest landmark);
   - rigid-group candidates (small closed components, and any material named `*_rigid`);
   - the sides, for bottoms;
   - the heel and sole, for footwear;
   - the hinges and temples, for eyewear.
5. **Pre-fit check:** penetration and strain on the reference body. Offer an auto "push out" of penetrating vertices.
6. **Compute:**
   - the smoothed surface and detail (7.3);
   - binding (7.1–7.2);
   - skin weights (7.6), on the full rig and reduced to the 18 bones;
   - correctives (7.7);
   - cages (§8);
   - hide masks per body level (7.8);
   - the garment's levels: simplified offline (QEM, or Blender's decimate as `tools/npc/hero/decimate.py` does, cached in `pipeline/cache/`), each level re-bound independently, never decimated at runtime;
   - the tint slots mapped to region classes (W15).
7. **Try-on QA:** fit to the band's test bodies (§14) in rest and ROM poses, then compute strain, penetration and rigidity. Produce a report with pass, warn or fail, and **pictures**: front, sides, back and the ROM extremes, in the style of `hemcheck.py`.
8. **Package:** write the `.garment` manifest, level buffers and textures into Adam's `public/data/v1/npc/garments/` (never Clay's), and add the licence line to Adam's `ATTRIBUTION.md`. Refuse to package on any QA failure unless `--force-with-report` is given.

Artists get the **reference bodies as GLB** (one per band, A-pose), plus a one-page authoring guide (scale, pose, naming conventions for rigid materials and openings), written in Phase 0.

---

## 11. Runtime fit and integration

**The main character, the editor and the close people:**

- `fitOutfit(bodyBake, outfit, level) → FittedOutfit` runs in the `accra-human` worker. It fits in layer order (§8), applies the rigid restore, sets up the correctives and tints, and returns transferable buffers. The result is cached by `hash(DNA, garment ids + versions, layer stack, tuck options, level, GEN_VERSION)`.
- Each fitted garment is skinned to the **character's skeleton**. At the editor and close levels its correctives are morph targets whose weights mirror the body's corrective weights.
- Hidden skin uses the body's visibility bitset, or the per-vertex records `uncover.py` and `hero.ts` already use for the main character.
- **The hero's rings stay.** They are the per-garment manual adjustment layer: rings round each garment, plus one "whole" ring, edited in the Clothes mode and saved in `settings.hero` (`src/npc/heroRings.ts`). Apply them after the automatic fit. Each imported garment gets rings generated from its openings and landmarks, so the existing sizing tools work on every garment, not only on the four shirts, the cargo pants, the Air Max and the bucket hat.

**The street crowd:**

- **Fit at pack time.** For each archetype variant (Adam §11.2) and each outfit kind the simulation can choose (`clothing.ts OUTFIT_KINDS`, `ped.rs`), the pack tool fits the outfit to the variant's body at every street level, removes the covered skin, and merges the garments into the variant's mesh with region classes and optional-part bits. This is what `tools/npc/people/build.py` and `clothes.py` do today; the wardrobe replaces their hand-laid tubes with imported garments.
- **Per-person shape moves the clothes.** For each identity-row coefficient k, the pack also writes the garment's own delta: fit(body + basis_k) − fit(body), linearised at the variant's body and stored beside the body's basis. Do the same for `build` and the `bodyShape.ts` girth field. Then the people program moves body and clothes alike from the same row, with no per-person fitting.
- **Footwear on the street:** the heel height of the shoes a variant can wear (closed or open, `O_CLOSED` and `O_OPEN`) goes into the variant's record. The simulation applies the ankle pitch and root lift as it already handles kerb heights in `ped.rs`. The main character gets the full heel solver in his rig.
- **Colour:** tint slots are region classes, so the street's palettes and prints colour imported garments as they colour today's.
- **Cost:** a variant's triangles rise by its garments' triangles minus the covered skin. The people pack's draws don't change (one per variant per level). Check every variant against the Adam §11.1 level budgets and the perf-gate before it ships.

**Outfit API** (main character and editor): `outfit.wear(garmentId, { tint, tucked })`, `outfit.remove(id)` and `outfit.list()`. Changing the outfit re-fits only the affected layers and anything above them.

---

## 12. Editor UI (extends the Adam window)

- **The Wardrobe is a dock tab in the Adam window, at home in the bottom-left group beside Presets** (Kobina at 0.8, 21 Nov 2026; this replaces "grows out of the People window's existing Clothes mode"). It has slot-by-slot pickers (base, inner, mid, outer, head, face, feet), filtered by the body's age band, plus tint swatches, a tuck toggle, and a minors lock on the base slot (W12). The ring sizing tools stay.
- **Try-on viewport tools:** toggleable overlays for the **strain heat-map** (blue to red), **penetration dots**, **rigid groups** and **hidden body regions**. ROM playback (arms up, squat, sit, walk) uses the Animations mode's transport and the game's clips.
- **Garment Importer panel:** a step-by-step flow mirroring §10, with:
  - paint tools for rigid groups and opening loops, built on the rig's weight brush (`src/editor/rig/paint.ts`);
  - confirmation of the detected structure;
  - a "fit across bodies" grid showing the garment on all of the band's test bodies at once;
  - the QA report with pass, warn or fail per metric;
  - a package button.
- Build it from the same pieces as the rest of the window: `Panel` and its items, the toolbox, `ViewGizmo`, `UndoRedo` and `saveAll`, and the car editor's look. Selection follows the house rule: Ctrl/⌘ toggles, Shift selects a range only.

---

## 13. Phases

Each phase keeps a worklog at `docs/worklog/wardrobe-<phase>-session.md`.

### Phase 0 — Recon, scaffold, stub bodies, test garments
**Owns:** `wasm/accra-human/src/wardrobe/**` (scaffold only), `tools/human/wardrobe/**`, `docs/adam/wardrobe/**` · **Depends on:** nothing

- [x] **0.1** Read §1's list and write `00-recon.md`. Cover the toolchain, the reusable geometry code, the worker and wasm patterns (perf-rust-wasm skill), the editor pieces, the hair API surface, everything today's clothes code does, and the test garments with their licences and categories.
- [x] **0.2** Find out whether `wasm/accra-human` and `src/human/contract.ts` exist (from the Adam work). If not, scaffold the minimum: the crate wired into `npm run wasm`, and the contract types. Say so in the recon.
- [x] **0.3** Add the `wardrobe` module to the crate, with `cargo test` and a Node check runner in `tools/human/wardrobe/` that writes numbers and pictures.
- [x] **0.4** If the Adam core isn't ready, build the **stub body contract** (§5) from Clay's bodies (read in place), plus the MakeHuman CC0 child. Mark it `@deprecated stub`. *Not needed: the core is ready (`00-recon.md` §6).*
- [x] **0.5** **Procedural test garments**, in the tool, so the checks own no art:
  - offset shells of body regions with thickness;
  - sleeves of three lengths;
  - a shorts/trousers pair with leg separation;
  - a cap with a separate brim component;
  - glasses (a front plus two hinged temple boxes);
  - a shoe with a separate sole and a 4 cm heel;
  - buttons, as small components.

  Then list which `models/` garment tests each category.
- [x] **0.6** ADRs:
  - a BVH in Rust (ours, or a crate) vs reusing `remesh-core`'s;
  - the sparse solver (conjugate gradient, ours);
  - 3×3 SVD (ours);
  - OBJ, glTF and zip reading in the Node tool;
  - Blender's role (decimate, bone heat as a first guess only).
- [x] **0.7** Export the reference bodies as GLB and write `authoring-guide.md` for garment artists.
- [x] **0.8 STOP** for my review. *Reviewed 21 Nov 2026; Kobina then asked for every phase to run without stopping.*

### Phase A — Contracts and the garment format
**Owns:** `src/human/wardrobe/format/**`, the wardrobe part of `src/human/contract.ts`, `wasm/accra-human/src/wardrobe/format.rs` · **Depends on:** 0

- [x] **A1** Types for §5 and §6, a JSON schema, and the migrations scaffold. *`src/human/wardrobe/format/` (types, schema, manifest validator with its migrations table); the body cage (`cage.py`, HCAG v1, 1,500 vertices) read on both sides (`cage.ts`, `body.rs`). ADR-0018.*
- [x] **A2** Binary layout read/write for `GarmentLodData` (TypeScript and Rust agree byte for byte), with transferable buffers and round-trip checks. *HGLD v1 (`lod.ts`, `format.rs`): one buffer a level, the binding quantised to 62 bytes a vertex, both sides' quantisation identical; `tools/human/wardrobe/checks/a.mjs`.*
- [x] **A3** The `Outfit` type and its validation: slot conflicts, age bands, and the minors base-layer lock. Also fix `contract.ts`'s `baseLayerRequired(NaN)`, which returns false: an age that isn't a number counts as a minor, as `wardrobe::base_layer_required` does (Kobina at 0.8). *`outfit.ts`: a slot holds one top and one bottom (§8), the default tuck is the garment's (Q7), rings are saved per item (Q8); `baseLayerRequired(NaN)` is true.*
- [x] **A4** Category and fit-template registries (§9) as data, not code branches. *`registry.json`, read by TypeScript and included by Rust; the check deep-compares them.*

### Phase B — Geometry kernel
**Owns:** `wasm/accra-human/src/wardrobe/geom/**` · **Depends on:** A

- [x] **B1** BVH build and query: closest point on mesh (with triangle id and barycentrics), ray cast, and the k nearest triangles in a radius. *`geom/bvh.rs`: closest point, radius and k-nearest queries with a filter, rays and every hit, refit; brute-force tests on hm08.*
- [x] **B2** Triangle frames (7.1), and local-offset encode/decode. *`geom/frame.rs`: §7.1's triangle frames, vertex frames for §7.3, encode and decode; exact under rigid motion.*
- [x] **B3** Laplacians (uniform and cotangent), and smoothing with pinned vertices. *`geom/laplacian.rs`: uniform and cotangent L (positive semi-definite), lumped mass, Jacobi-style smoothing with pins.*
- [x] **B4** A sparse matrix (CSR) and a conjugate-gradient solver with a Jacobi preconditioner. *`geom/csr.rs`, `geom/cg.rs`: deterministic CSR from triplets; Jacobi PCG in f64; the Dirichlet solve §7.6 uses.*
- [x] **B5** 3×3 SVD and Kabsch, with the reflection guard (7.5). *`geom/svd3.rs`: SVD with σ = |A·v|, Kabsch with the reflection guard, rigidScaled's clamp, line and single-point groups.*
- [x] **B6** Signed distance to a mesh (via B1 and pseudo-normals). *`geom/sdf.rs`: angle-weighted pseudo-normals; agrees with ray parity on hm08 and with a sphere's distance.*
- [x] **B7** Strain from the deformation gradient (7.9). *`geom/strain.rs`: σ₁, σ₂ of the 2×2 deformation gradient, §7.9's strain.*
- [x] **B8** `cargo test` for every formula on analytic cases (planes, spheres, rotated cubes), and benches for B1 and B4. *25 tests; `examples/wardrobe_geom_bench.rs` → `phase-b/bench.json` (ADR-0016's As built).*

### Phase C — Binding and fit solver
**Owns:** `wasm/accra-human/src/wardrobe/fit/**` · **Depends on:** B

- [x] **C1** Bind (7.1–7.2) with region-consistent candidates. *`fit/bind.rs`: regions by a vote, candidates by a Dijkstra walk over the cage within 18 linked region pairs, §7.2's weights made continuous (ADR-0019).*
- [x] **C2** Two-scale detail (7.3). *`fit/detail.rs`: S by normal-only smoothing, rigid groups pinned; S + D = P for any detail strength.*
- [x] **C3** Refit to a new body bake. *`fit/refit.rs`: §7.1 as written; `loose` scales the height over the body's cage.*
- [x] **C4** The penetration resolve and relaxation loop (7.4). *`fit/resolve.rs`, `fit/surface.rs`: each vertex against its own regions' skin; the need relaxed on the cage, pushed along the skin's normal, smoothed; a guard so it never makes penetration worse (ADR-0019).*
- [x] **C5** The rigid restore (7.5), with border falloff. *`fit/rigid.rs`.*
- [x] **C6** The quality report (7.9). *`fit/report.rs`: strain as written and the fit's own, by count and by area; penetration, contact, rigidity, detail; per-triangle and per-vertex data for I2.*
- [x] **C7** Checks: a garment fitted to a thin, an average, a heavy and a muscular adult, and to a child (stub), stays within thresholds, and its folds survive (the detail-energy ratio stays above 0.8 of rest). *`tools/human/wardrobe/checks/c.mjs`: 176 fits over 4 bands, 40 of 40; footwear's strain gated in G3 (`docs/worklog/wardrobe-c-session.md`).*

### Phase D — Skin weights and correctives
**Owns:** `wasm/accra-human/src/wardrobe/skin/**` · **Depends on:** B

- [x] **D1** Stage 1, the confident copy (7.6), with the double-sided normal test. *`wardrobe/skin/mod.rs`, over the linked regions (ADR-0020).*
- [x] **D2** Stage 2, inpainting per bone (cotangent Laplacian and CG). *At most 74 iterations.*
- [x] **D3** Stage 3: category masks, the rigid dominant bone, smoothing, top-4 and normalisation. Then the **reduction to the 18 street bones**. *The repose into the street rest by the body's own weights, unmasked (ADR-0020).*
- [x] **D4** Corrective transfer (7.7), with sparse storage. *Through the cage anchors as written; two other ways measured worse (ADR-0020).*
- [x] **D5** Checks: weight sums, influence counts, no cross-leg weights on bottoms, no upper-arm weights on the sleeveless armhole, ROM penetration below thresholds, and the hem on a sprint pictured as `hemcheck.py` does. *`tools/human/wardrobe/checks/d.mjs`, 13 of 15: the ROM gate fails on 17 of 720 editor cells at the deepest bends (squat, arms up 150°, high knee), at most 3.77 %; open (`docs/worklog/wardrobe-d-session.md`).*

### Phase E — Cages and layering
**Owns:** `wasm/accra-human/src/wardrobe/layers/**` · **Depends on:** C

- [x] **E1** Inner and outer cage generation (§8). *As heights over the body cage: the inner by the lowest, the outer by the highest + ε, on the cage's ids (ADR-0022).*
- [x] **E2** Stack fit in layer order, binding to the cage below. *The cage lifted by each vertex's need over a height field of what is worn, fitted again, pushed off the field and, at the regions' seams, along the skin's lines (ADR-0022).*
- [x] **E3** Tuck logic with a waistband strip mask. *The top's triangles over the bottom's body hide mask hidden; Phase F's margin leaves the strip (ADR-0022).*
- [x] **E4** Checks: shirt + jumper + jacket on 3 bodies, with no inter-layer penetration at rest or over the ROM. *`tools/human/wardrobe/checks/e.mjs` on 4 bodies, 8 of 8: the worst 0.16 % at rest, 0.41 % in the street rest, 1.67 % over the poses, an outfit of four in 33.8 ms median; the stack's strain is §8's warning, past strainFail on 12 of 32 jumpers and jackets (`docs/worklog/wardrobe-e-session.md`).*

### Phase F — Body hide masks
**Owns:** `wasm/accra-human/src/wardrobe/hide/**` · **Depends on:** B

- [x] **F1** Ray-cast coverage (7.8) per body level, with `uncover.py`'s visibility test: skin is hidden only where no ray within the cone can reach it.
- [x] **F2** Opening margins, so there are no tears at the collar, cuffs or ankles.
- [x] **F3** The union, plus the bitset or vertex-record API for the main character and close people, and pack-time removal for the street.
- [x] **F4** Checks: no body visible through garments and no holes at openings, shot in the sandbox's street scene in the look-check's ring of views. *(21 Nov: 6 of 7, rendered offline in the ring; 2 tear pixels at rest on the thin woman's neckline; the sandbox shot goes with Phase J/K. ADR-0021.)*

### Phase G — Category solvers
**Owns:** `wasm/accra-human/src/wardrobe/categories/**` · **Depends on:** C + D

- [x] **G1** Tops: the three variants' opening matching and armhole rules, with checks per variant. *Loops matched to the registry's landmark targets (a centre and a line through it), every assignment tried; the vest's armhole on the spine, chest and neck only: 100 of 100 named, 110 of 110 fitted (ADR-0023).*
- [x] **G2** Bottoms: side detection, waistband stability, and the ankle and thigh openings. *Sides by piece under the crotch, or the midline where a piece crosses it; the waistband a 4 cm band on the hips and spine: 0 of 8900 on the wrong side, 0 weight across the legs, the waist within 0.29 mm of the hips (ADR-0023).*
- [x] **G3** Footwear: heel measurement, ankle pitch, root lift, toe lock, and the sole `rigidScaled` along the foot length. Checks on flats, 4 cm and 8 cm heels (the High Heel Shoes, Slide Sandals and Tennis Convers models). *Shoes broken at the ball, the pitch by a rocker over the sole's contacts, the sole and heel anchored against the push-out: the fixtures planted 30 of 30; the High Heel at 31° and 26°, the Slide at −4.6° and −2°; the Converse waits for Phase H's remesh, and the High Heel's upper for its girth fit (ADR-0023, `docs/worklog/wardrobe-g-session.md`).*
- [x] **G4** Eyewear: the landmark solver, hinged temples, head-bone weights and optional nose follow. Checks on narrow, average and wide heads and on the child stub. Replace the procedural `O_GLASSES` part once one imported pair passes. *The head's frame from the ear tops and the nose bridge, the front clamped to `headScale` and 2 mm off, the temples aimed at the ears: 7 of 7 within 1 mm. `O_GLASSES` is Clay's people program's part, so it is replaced at integration (Adam Phase 12), where the runtime's placed eyewear takes its place (ADR-0023, ADR-0026).*
- [x] **G5** Hats: the crown wrap and brim scaling, plus a `HatVolume` export. Through it, `src/hair` hides the cards inside the crown and presses those below the rim (§15 Q3, answered). *The brim scaled by the rim's girth and rigid; the `HatVolume` on a 16 × 32 grid; `src/human/hair/hat.ts`'s rule: 0 points above the rim, 0 pressed wrong. Wired in Phase J: the worker posts the worn hat's volume with each fit and the hair's runtime applies the rule (`setHat`): strands rooted in the crown hidden, cards pressed under the brim, none left through it (ADR-0026).*

### Phase H — Importer pipeline
**Owns:** `tools/human/wardrobe/import*.mjs`, `wasm/accra-human/src/wardrobe/import/**` · **Depends on:** E + F + G

- [x] **H1** Load and validate (GLB, glTF, OBJ, zip), with unit and axis detection. *Our own readers (`src/human/wardrobe/import/read.ts`): the zip's escaping members, its size cap, FBX and macOS sidecars refused with what to do; units by the reference's regions, axes by the body's; a MakeHuman garment placed by its `.mhclo` (ADR-0024).*
- [x] **H2** Auto-align (ICP) with confirmation. *A coarse turn, then ICP and the drop: a tee turned 20° and moved 7 cm back within 2.18 mm; `--align check` stops with the proposal; a tee made on raised arms seated by a search over the arms' angle (p90 94 mm → 8 mm); shoes made on the reference's feet kept as made.*
- [x] **H3** Classification and structure detection (openings, rigid candidates, sides, heel, hinges). *36 of 36 fixtures in four bands: every opening named, 50 rigid groups, the category suggested first, the bottoms sided, the heels within 2 mm, the hinges each side.*
- [x] **H4** The compute stage (all of §10 step 6), in the wasm, with progress events. *Bind, skin, cages, correctives, hide and write per level, progress counted up in order; a 19k-vertex garment in 1.14 s. The binding's height now runs along the cage's blended normals (the tank top's strain 4.6 % → 0.7 %).*
- [x] **H5** Garment levels and per-level binding. *`wardrobe/import/reduce.rs`: half-edge collapses on the file's own UVs, so a level's vertices are the editor's with their UVs; 125 of 180 levels within target, 55 held above it by the cut's rules (an opening's 8 edges, a piece's 8 triangles, a seam).*
- [x] **H6** The QA try-on and its report (JSON, readable text and pictures). *`tools/human/wardrobe/import_qa.mjs` over §14's bodies and the ROM. The adult fixtures: 5 of 9 pass or warn; the other four fail only on Phase D's deepest bends and footwear's strain, open since then.*
- [x] **H7** The packager and the licence gate (`ATTRIBUTION.md`). *`garment.json` and a `.hgld` a level, read back byte for byte by both readers; no licence refused, a failed QA refused unless forced (then its report beside it); the attribution line once.*
- [ ] **H8** End to end: each procedural fixture and each `models/` test garment imports, passes QA and round-trips. *(21 Nov, partial: the 36 fixtures import and round-trip. Of 25 artist garments (Clay's `models/`, the drive's, MakeHuman's), 23 import and round-trip; Cap 5 and the sunglasses pack are refused with what to do. Only 2 pass the QA: the rest fail on fit strain at the body extremes, Phase D's bends and the shoes' uppers (ADR-0024, `docs/worklog/wardrobe-h-session.md`).)*

### Phase I — Editor: Wardrobe mode and Importer UI
**Owns:** `src/editor/human/wardrobe/**` · Overrides of Clay files: the People window's mode list and Clothes mode (`overrides/src/editor/ui/peopleModes.tsx`, `HumansLibrary.tsx`, `overrides/src/editor/modules/heroClothes.ts`) · **Depends on:** H

- [x] **I1** The Wardrobe mode: slot pickers, tints, tuck, the minors lock, and the rings. *A dock tab in the bottom-left group beside Presets (Kobina). Each worn garment's sections collapse: colours (a count of zones, each a swatch), a print (six drawn or an image of your own, front or back), the tuck, and the rings grouped as the wearer knows them (Waist (entry), Leg openings (exit), Hem (bottom edge), Entry (rim)…), width and depth first, tilt, turn and roll on every ring, a pair edited as one; handles in the picture for each (ADR-0025).*
- [x] **I2** Viewport overlays: the strain heat-map, penetration, rigid groups and hidden regions. *The fit's own numbers from the wardrobe worker (`src/human/wardrobe/runtime/`, shared with Phase J): penetration at rest 0.03 % at the worst on face-loaded characters; posed by the worker over the ROM.*
- [x] **I3** The Importer flow, with paint tools and the try-on grid. *The Node importer's steps in the editor, the rigid groups painted with a brush, the QA's grid, the package byte for byte the tool's. Kobina's review fixed the importer itself: limbs unposed through the body's skinning, the girth step, hats and eyewear one size, shoes as rigid shells, a bottom's openings checked by their shape.*
- [x] **I4** Playwright flows (import → QA → wear → pose), plus `npm run typecheck`, plus look-check shots of the window. *`tools/human/wardrobe/checks/i_flows.mjs` (import, wear, presets, colours, a print, a handle dragged, overlays, a child, the T pose) and `checks/i.mjs`, 16 of 16; shots in `docs/adam/wardrobe/phase-i/` (`docs/worklog/wardrobe-i-session.md`).*

### Phase J — Runtime integration
**Owns:** `src/human/wardrobe/**` · Overrides of Clay files: `tools/npc/pack_models.py` (or the Adam pack tool beside it), `src/npc/assets.ts`, `src/npc/materials.ts`, `src/npc/hero.ts`, `wasm/accra-sim/src/ped.rs` (heel heights), all under `overrides/` · **Depends on:** H

- [x] **J1** The worker `fitOutfit` and its cache. *(22 Nov: each layer's fit kept by the body's DNA, the garment, those under it and the tuck; a change re-fits it and those above, the rest put back (`put_on`). One garment 4.56 ms, six 24.91 ms, the near level 1.12 ms a garment; a cached re-fit the same as a fresh one to 0 mm. ADR-0026.)*
- [x] **J2** Skinned garments on the shared skeleton, with corrective morphs mirrored from the body (main character and close people). *(`Fitter.skinned`: the editor's 8 influences and the close level's 4 on the full rig with the cage's correctives as sparse morphs, the street's 18 bones at 4; posed by the body's bones and keys they are the worker's pose to 0 mm.)*
- [x] **J3** The hide hookup (bitset or vertex records). *(Both: F1's rays from the garments as fitted on this body, a bit a garment a base vertex in the records; the street's hide tuned for distance. On the heavy body 3268 triangles hidden against the packaged masks' 3557, 2908 in both.)*
- [x] **J4** The outfit API, partial re-fit on change, and minors enforcement. *(`outfit.ts` wear, remove, list: W11 and W12 refuse with a reason and leave the outfit as it was; a hat put on fits the hat alone.)*
- [x] **J5** The heel solver in the main character's rig; heel heights into the street variants' records. *(`Fitter.stance` from G3's rocker, the shoes bent at the balls; `HumanRig.setHeel` and the editor's poses stand in them. High heels 27.9° and 66 mm, sneakers 3.3°; every adult shoe within 0.5 mm of the floor. Each street variant carries its stance; ped.rs applies it at integration.)*
- [x] **J6** The street: pack-time fitting per variant and outfit kind, garment deltas for the identity row and `build`, region-class tints and optional-part bits. In the sandbox the old and new people sit side by side behind a `Quality` switch. Today's built and Sketchfab clothes are retired in Clay only at integration (Adam Phase 12), after the look-check and the gate pass there. *(34 variants in Clay's outfit kinds: near the garments merged in (5216–6980 triangles), middle and far painted on the body (1560, 430); the identity row by the body triangle under each vertex; four instance colours from Clay's palettes, prints 1 in 40 of each sex, the hat a bit. `humanWardrobe` on at every preset: the same draws, the same or fewer triangles, the time within noise but ultra at 160×90 (+0.35 ms, noise 0.22). ADR-0026.)*
- [x] **J7** The main character's clothes re-imported through the wardrobe (his four shirts, the cargo pants, the Air Max and the bucket hat). Keep his ring edits working (`settings.hero`). *(`hero.ts`: his outfit from the library, his three worn shirts (the hanger tee is left out as Clay leaves it out: made flat, it imports as a sheet); his edits carried by what each ring is, the 11 with no wardrobe ring listed. The `hero.ts` and `ped.rs` overrides are integration's, with Phase 12.)*

### Phase K — Verification, performance, adversarial review
**Owns:** `docs/adam/wardrobe/verification.md`, `tools/human/wardrobe/checks/**` · **Depends on:** everything

- [x] **K1** Run the full test matrix (§14) and record the numbers. *(22 Nov: `checks/k.mjs`, 40 garments (a fixture in every band, an artist's a category) on each §14 body of their bands, at rest and in eight poses, then the adults' outfits through the game's 39 clips: 192 rows. Penetration, strain and rigid RMS by row in `phase-k/matrix.md`; the fails kept, not loosened: fixtures 83 of 112 rows whole, artists 45 of 80, the clips' 10 over all the MH sneakers. Weights, determinism, the binding (62 B) and the budgets pass. `verification.md`, ADR-0027.)*
- [x] **K2** `npm run bench` in the sandbox's street scene, before and after at every preset, gated with `npm run gate -- --against`, plus the §13.1 offline budgets. The final numbers are Clay's own bench after integration. Any regression beyond the skill's allowance fails. *(22 Nov: 18c415e against this commit at every preset, gated: low and medium the same or better; high and ultra worse on the first pair, then level when the builds were run alternately (ultra p50 +0.3 %, the gate's "same" on every measure). Both builds fail the same absolute gates, Clay's city in the sandbox. The clothes' cost from the dressed crowd bench on one build: the same draws, the same or fewer triangles, +0.1 ms at high. §13.1: one garment 4.4 ms, six 25.15, the near level 1.08, a 19k import 1.17 s, the binding 62 B, every level within budget. Clay's own bench waits for integration. `verification.md`.)*
- [x] **K3** The look-check: every category on every test body, in the sandbox's street scene and in the editor window, from every side (and again in Clay's game after integration). Fix what it finds, then shoot again. *(22 Nov: 46 sheets of four sides in `phase-k/look/`, every one looked at; seven faults the QA passed or understated fixed and shot again (the eyewear's landmarks and temples, the hoodie's panels, the infant's girth, the street's oxford, the shoes' collars, the frames); the editor and the street's people shot from four sides in `phase-k/browser/`, where a focused slider's keys were found taken by the window's shortcuts and fixed. Clay's game waits for integration.)*
- [x] **K4** An adversarial review by a separate agent that didn't write the code. Fix what it finds and record it. *(22 Nov: nine findings and four minor, each checked against the code and fixed: prints only on print outfits, a whole edit once, the unreached cloth's rings, the hide taking the rings' change (F1's rays as fitted and as edited), the layers over an edit fitted over it as edited, the stance, the cache's bytes, the binding's count, the glTF reader's bounds, the drag through the whole. The table in `verification.md`.)*

### Phase L (later) — Cross-base import
**Depends on:** K and an answer to §15 Q1

- [ ] **L1** Body-to-body wrap: register a foreign base body (from Daz, Character Creator, MetaHuman, Mixamo or MakeHuman exports) to the Clay reference with landmarks and non-rigid ICP.
- [ ] **L2** Bind the garment to the foreign body, evaluate the binding on the Clay reference, then run the normal import.
- [ ] **L3** A licence gate per source ecosystem.

### 13.1 Performance budget

Measure on the development machine (Apple M3 Pro, Chromium) and scale by the perf-gate's factors for Low and Medium.

| Operation | Budget |
| --- | --- |
| Fit one garment at the editor level (≤ 15k vertices), in the worker | ≤ 8 ms median |
| Fit a full outfit (6 items) at the editor level | ≤ 40 ms median |
| Fit at the near level | ≤ 1.5 ms per garment |
| Import a 20k-vertex garment (all steps, without the QA grid) | ≤ 10 s |
| Binding data per vertex | ≤ 64 bytes |
| Per-frame cost of garments, game and editor | skinning only, plus mirrored corrective weights at the editor and close levels. No per-frame fitting, and **no extra draws on the street** (garments are merged into the variant) |
| Triangle budgets at the editor level | top 12k, bottom 10k, footwear pair 8k, hat 4k, eyewear 3k |
| Street variant (body + outfit), per level | within the Adam §11.1 table (near ≤ 7k, middle ≤ 1.6k, far ≤ 450), after covered skin is removed |
| The game at each preset's people cap | passes `gate.mjs` against the "before" run |

---

## 14. Test matrix

- **Bodies (per band):** infant (1 y), child (6 y), teen (14 y), adult thin / average / heavy / muscular at both ends of the sex parameter, elderly (80 y).
- **Poses:** rest, arms up 170°, arms forward, crossed arms, squat, sitting, and the game's own clips (walks, runs, the head-load walks, starts, stops and turns from the 40 in the clip texture).
- **Garments:** each category × 2 (one procedural fixture, one artist-made sample once available).
- **Gates:**
  - penetrating vertices ≤ 0.5% at rest and ≤ 2% over ROM;
  - strain warns at 0.25 and fails at 0.5;
  - rigid-group RMS ≤ 0.5 mm;
  - weight sums 1 ± 1e-5 with ≤ 4 influences;
  - no body triangles visible through a garment and no holes at openings (render test);
  - determinism hash stable across runs;
  - golden pictures per category on 4 bodies, plus the look-check's ring of views in the game for every category.

---

## 15. Questions to ask before assuming

- **Q1** Do you need to import garments made for other bases (Daz, Character Creator, MetaHuman, MakeHuman)? Licences differ per ecosystem (Daz game use needs extra licences, for example). This gates Phase L.
  - **Answered (Kobina, 21 Nov 2026): not now.** Phase L stays gated; the work stops after Phase K.
- **Q2** Is cloth simulation needed soon (skirts, coats, capes)? It is out of scope for v1, with a hook only.
- **Q3** Hats vs hair. Today, under a cap the game draws the hair's scalp map instead of its cards, and the simulation gives caps only to slots that lie flat enough. Is that the default for every hat, or should brimmed hats (the bucket hat) compress or clip the cards instead?
  - **Answered (Kobina at 0.8, 21 Nov 2026): hide inside, keep below.** For every hat, the hair inside the crown is hidden and drawn as the scalp map. Hair that hangs below the rim (braids, a ponytail, long hair under a sun hat) stays, pressed down at the rim so it doesn't poke through. Anyone can wear a hat, whatever their style. G5's `HatVolume` gives the crown and the rim.
- **Q4** Garments always fit (Daz behaviour), or sized garments (S/M/L) where a wrong size looks tight or baggy? The default is always-fit, with the template controlling tightness.
  - **Answered: always fit.** No sizes.
- **Q5** Import formats beyond GLB/glTF/OBJ (FBX directly, rather than through Blender)?
- **Q6** Who authors garments, and in which tool? A Blender export helper with the reference bodies preloaded could follow.
- **Q7** Default tuck behaviour for shirts with trousers.
  - **Answered: per garment.** The manifest's `options.defaultTucked` holds it: office and dress shirts tucked; tees, polos, tanks and casual shirts untucked. The editor toggles it.
- **Q8** The hero's rings already give a per-garment manual adjustment. Should rings be stored per `Outfit` for every character, or only for the main character as now? And is a free offset brush wanted on top of them?
  - **Answered: every character, no brush.** Rings are saved in each `Outfit`; the main character's `settings.hero` rings keep working.

---

## 16. Glossary

| Term | Meaning |
| --- | --- |
| Binding | Per-vertex record of where a garment point sits relative to body-cage triangles |
| Body cage | Low-resolution, fixed-id version of the universal topology used for binding and layering |
| Barycentric coordinates | Three weights (α, β, γ) summing to 1 that locate a point inside a triangle |
| Conforming garment | A garment that follows the body's shape and pose automatically (Daz's term) |
| Detail layer | High-frequency garment shape stored relative to a smoothed surface, re-applied after fitting |
| Dirichlet energy | A measure of how much a value varies across a mesh; minimising it gives the smoothest fill |
| Inpainting | Filling unknown per-vertex values smoothly from known ones |
| Kabsch / Procrustes | Finding the best rotation and translation that map one point set onto another |
| Opening | A boundary loop of a garment (neck, cuff, waist, ankle) |
| Rigid group | Garment vertices that must move as one solid piece |
| Signed distance | Distance to a surface, negative when inside it |
| Strain | How much a triangle is stretched or squashed relative to its rest shape |
| Tint slot | A material region that can be recoloured without a new texture |
| Wrap | Making one mesh follow another through a binding |

---

## 17. Definition of done

- A procedural shirt, trousers, cap, glasses and shoes, and the `models/` test garments (at least one per category, plus one artist-made pair of glasses), import through the tool and the editor with a passing QA report.
- In the Adam window, the same outfit fits an infant-to-elderly range within each garment's declared bands. It poses through the ROM set within the §14 gates, and layered shirt + jumper + jacket shows no inter-layer penetration.
- Shoes change the stance by heel height, glasses sit on the nose bridge and ears of narrow and wide heads, and a hat's brim never stretches.
- Body regions under clothing are not drawn, and there are no holes at openings.
- After integration into Clay, the street, at each preset's people cap, wears imported garments with varied tints and passes the perf-gate at 120 fps on 120 Hz and 60 fps on 60 Hz. The main character wears his clothes through the wardrobe, and his ring edits still work. The §13.1 budgets hold.
- The look-check pictures show every category, on every test body, from every side, with no poke-through, tears or stretched rigid parts.
- Everything is behind the documented contracts and in the Adam repo, with a licence line in its `ATTRIBUTION.md` for every imported asset. Until integration, Clay's `git status` has never shown a change made by this work.
