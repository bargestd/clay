# Asset evaluation: the base mesh, targets and expression sources

Researched 20 Nov 2026 from public pages only. Nothing was downloaded, bought or signed up for. Some vendor sites
refused automated reads; facts taken from search snippets of those pages are marked *(snippet)* and must be
re-checked in a browser. **UNCONFIRMED** means not found. The sources are at the end.

Clay has no MakeHuman asset in it today (no `.target`, `.mhclo`, `hm08` or `.mhskel`; 00-recon §2).

## 1. MakeHuman base mesh and targets

### Licence
- In 2020 the base mesh, targets and proxies became "graphical assets" under **CC0**, regardless of how they were
  obtained [S1].
- MakeHuman's code is AGPL and MPFB's is GPL [S2, S13]. **We use the assets and reimplement the logic; we copy no
  code** (§2.3).
- **Licence by asset pack** [S3] (each pack checked in Phase 1 against `ATTRIBUTION.md`):
  - **CC0 (usable):**
    - the system assets (`makehuman_system_assets`: base mesh, targets, eyes, eyebrows 001–012, eyelashes 01–04,
      teeth, tongue01, proxies);
    - system poses;
    - target packs Arms / Cheek / Ears / Hands / Nose 01;
    - **Faceunits 01**; **Visemes 01–02**;
    - Skins 01–03; Eyebrows 01; Eyelashes 01; eye materials 01–02.
  - **CC-BY (usable with credit):** eye materials 03 and several mesh packs (body parts, hair, clothing).
  - **No licence stated (don't use):** `clothes_materials01`.
- Download size: the system assets are 267 MB (CC0) [S4]. MPFB 2.0.18 needs Blender 4.2+ [S13]. *Not downloaded;
  asking first (§18).*

### The hm08 base mesh
- **Size:** 13,380 body vertices (indices 0–13379), then helper geometry up to 19,157 [S5]. The helpers are the
  tongue, joint cubes, eyes, lashes, teeth, genitals, tights, skirt, hair and ground. They come out of the runtime
  mesh (§4.1) and stay in the tooling for clothing fit.
- **Topology:**
  - Documented as about 14,766 faces, quads only, poles ≤ 5 edges, made for subdivision, sex/age neutral [S6].
    Whether that count is the body only: UNCONFIRMED.
  - Unchanged in over 10 years [S7].
  - At about 29.5k triangles once split, the body fits the 35–50k editor budget with room for eyes, teeth and
    lashes.
- **Quality for the hero bar: probably not enough round the face.**
  - No authoritative critique was found (UNCONFIRMED).
  - For scale: ICT's face-only mesh has 26,719 vertices, twice the whole hm08 body [S17]. Google's GNM head has
    17,821 [S27].
  - MakeHuman's own expressions are bone-driven, not shapes [S5]. MPFB says its ARKit shapes "may need polish" [S14].
  - Expected weak spots at close range: eyelid, lip-corner, nostril and finger density.

### Macro targets (how §4.2's multilinear macros map)
- **Variables** [S11]:
  - gender: female / male
  - age: baby / child / young / old
  - muscle and weight: min / average / max each
  - height and proportions
  - breast size and firmness
  - and the "race" variables (below)
- **Files** [S10]:
  - `universal-{gender}-{age}-{muscle}-{weight}` (72 files);
  - `{race}-{gender}-{age}` (24 files);
  - height and proportions in their own folders.
- **How they combine:** a target's weight is the **product** of its factors [S9]. This is the multilinear rule
  §4.2 asks for, so it is reimplemented from the description, not from the code.
- **Age mapping** [S8]:
  - Slider 0 / 0.1875 / 0.5 / 1 maps to 1 / 11 / 25 / 90 years.
  - From the published formula, an 18-year-old is about 47% "child" target and an 80-year-old about 85% "old".
  - **The adult range 18–80 needs its own calibration,** and §4.2's extra anchors (0, 1, 2–3, 6, 11, 15, 25, 50, 90)
    must be added for babies, toddlers and middle age.
- **"Race" targets:**
  - The three race values (african, asian, caucasian) are normalised to sum to 1, **defaulting to ⅓ each** [S8, S9,
    S12], so MakeHuman's default human already contains a third of each.
  - Their origin is undocumented [S30].
  - **Under §2.3 (no ethnicity sliders) they are frozen at ⅓ and baked into the neutral base, never exposed.**
    Variation of features comes from the face reference library's space instead.

## 2. Expression and viseme sources (§6)

| Source | What | Licence | Use |
|---|---|---|---|
| MakeHuman **Faceunits 01** | 52–54 ARKit-named shape keys on hm08 [S14, S16] | CC0 [S3] | **Yes**, as the starting set. Needs polish [S14] |
| MakeHuman **Visemes 02** | 15 Meta-style visemes [S16] | CC0 [S3] | **Yes**, the viseme set |
| MakeHuman 1.x expressions | 60 face pose units + 32 expressions, bone-driven (BVH) [S31] | CC0 | reference only (bones, not shapes) |
| **ICT-FaceKit Light** | 53 ARKit-named expressions, 100 identity PCA modes from light-stage scans; 26,719-vertex face [S17] | **MIT** [S18] | **Yes**, transferred onto our topology by a wrap. Higher quality than Faceunits. The "Full" model is a separate USC licence: don't use it |
| FACSHuman | about 60 FACS AU targets for MakeHuman | LGPLv3 [S19] | avoid: LGPL is awkward for game assets |
| NVIDIA Audio2Face-3D | SDK MIT, models under the NVIDIA Open Model License; no character shapes [S20, S21] | mixed | later, as a lip-sync driver only |
| Realistic CC0 ARKit-52 heads | none found (UNCONFIRMED) | — | — |

**Forbidden, confirmed:**
- SMPL [S24] and SMPL-X [S23]: no commercial use.
- FLAME 2017–2023: academic only.
- *Note:* "FLAME 2023 Open" is CC BY 4.0 [S22], but §2.3 forbids FLAME by name, so it stays out unless Kobina changes
  the rule.

**Plan:**
- ARKit 52 from ICT-FaceKit Light, wrapped onto our head topology once; Faceunits 01 fills any gaps.
- Visemes from Visemes 02.
- Per-character deformation transfer at bake time (§6).
- Where shapes fall short in the look-check, an artist authors them. Phase 6 lists those shapes and provides the
  import tooling.

## 3. A better head than hm08: Google GNM Head (released July 2026)

- **Licence:** Apache-2.0, "suitable for … commercial applications" [S25, S26].
- **Geometry:** 17,821 vertices covering skin, cranium, face, neck, eyeballs, teeth and tongue; quad UVs [S26].
- **Components** [S27]:
  - 253 identity: head 170, eye 33, teeth 80.
  - 382 expression: per eye 100, lower face 150, tongue 31, pupil 1.
  - Trained on about 5,000 people (about 150,000 samples). The demographic breakdown is published only as a figure
    (UNCONFIRMED).
- **Not ARKit:** the expressions are grouped by region. An ARKit mapping would be needed.
- It has "ethnicity" samplers [S26, S28]. The same rule as MakeHuman's race targets applies: never exposed.
- **Strongest candidate for the head:** an hm08-derived body with a GNM-topology head, joined by a neck blend, or the
  hm08 head retopologised to match. It is also a ready identity prior while the face library is being built.

## 4. Recommendation (asks Kobina before committing to a source, §18)

1. **Body:** MakeHuman hm08 (CC0), helpers stripped, the macro and regional targets reimplemented from their
   description, "race" frozen at ⅓.
2. **Head:** decided by a Phase 1 test, both topologies measured on the same five scans and the same expression set:
   - **(a)** hm08's head retopologised for denser eyelids and lips, with correspondence kept by a wrap;
   - **(b)** GNM Head's topology (Apache-2.0) stitched to the hm08 body at the neck.

   Measures: triangles, the eyelid seal check (§9), expression quality in shots. **The default is (b)**, because it
   is a modern, dense, permissive head made for this.
3. **Expressions:** ICT-FaceKit Light (MIT) for ARKit 52, Faceunits 01 for gaps, Visemes 02 for visemes.
4. **Downloads needed for Phase 1** (about 270 MB, none installed into Clay):
   - MakeHuman system assets (CC0);
   - the GNM Head release (Apache-2.0);
   - ICT-FaceKit Light (MIT).

   They live in `adam/.cache/sources/` (git-ignored), with each licence copied beside it and a line in
   `ATTRIBUTION.md`. **Waiting for approval.**
5. **New Python packages** the importers would use (`trimesh`, `pygltflib`, `scikit-learn` for PCA, `networkx`) are
   **not** in Clay's `pipeline/.venv`. Adding them is Clay's decision (§2.1). The default is to do without:
   numpy/scipy readers for `.obj`/`.target`, and PCA by numpy SVD. Blender (already present) covers glTF.

## Sources (read 20 Nov 2026)

MakeHuman / MPFB:
- S1 static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html
- S2 …/about/license.html
- S3 …/assets/assetpacks/index.html
- S4 …/assets/assetpacks/makehuman_system_assets.html
- S5 …/about/concepts/basemesh.html
- S6 …/makehuman/docs/professional_mesh_topology.html
- S7 …/mpfb/docs/assets/concept_basemesh_and_helpers.html
- S8 github.com/makehumancommunity/makehuman `apps/human.py`
- S9 `apps/humanmodifier.py`
- S10 `data/targets/macrodetails`
- S11 …/oldsite/uncategorized/technical_notes_on_makehuman.html
- S12 …/makehuman/docs/modeling_the_body.html
- S13 extensions.blender.org/add-ons/mpfb/
- S14 …/mpfb/releases/release_2016.html
- S16 …/mpfb/docs/lipsync.html *(snippet)*
- S30 visionsciences.org/presentation/?id=788 *(snippet)*
- S31 awesome.ecosyste.ms makehuman.js *(snippet)*

Expressions and statistical models:
- S17 github.com/ICT-VGL/ICT-FaceKit
- S18 its LICENSE
- S19 github.com/uni-bremen-agst/FACSHuman LICENSE
- S20 github.com/NVIDIA/Audio2Face-3D
- S21 huggingface.co/nvidia/Audio2Face-3D-v2.3-Mark
- S22 flame.is.tue.mpg.de/modellicense.html
- S23 smpl-x.is.tue.mpg.de/modellicense.html
- S24 smpl.is.tue.mpg.de/modellicense.html
- S25 github.com/google/GNM
- S26 huggingface.co/google/gnm-v3
- S27 arxiv.org/html/2607.23687v3
- S28 80.lv (GNM Head article)

(The S numbers are the research report's; S15 was not cited.)
