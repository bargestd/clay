# ADR-0017: The Wardrobe importer's readers (OBJ, glTF, zip) and Blender's role

Status: proposed (Wardrobe Phase 0, task 0.6), for Kobina's review at 0.8. 21 Nov 2026. It decides what Phase H's
`tools/human/wardrobe/import.mjs` uses to read files. Nothing is built yet. Reversible: each reader is a module of the
tool.

## Context

- **W13:** the importer reads glTF 2.0 / GLB and OBJ, or a zip holding one (OBJ with its `.mtl` and textures). FBX is
  converted outside, with headless Blender.
- **W14:** the importer is a Node tool running the crate's wasm.
- **I8:** licence metadata is required.
- Adam installs nothing (PROMPT §2). Node tools use Node's own modules and what Clay's `node_modules` already
  has.
- **The recon** (`wardrobe/00-recon.md` §3.2, §3.4):
  - Clay has three 0.186.1, whose OBJLoader parses under Node.
  - GLTFLoader needs a `self` shim and loads no textures under Node.
  - fflate's `unzipSync` is in Clay's `node_modules`.
  - Clay's `src/editor/model/glb.ts` has a pure `readModel` that runs in Node. It reads positions, normals,
    `TEXCOORD_0`, triangles and nodes, and no skins, weights or textures.
- **What the importer needs from a file:**
  - **Shared vertices.** Boundary loops (openings), connected components (rigid groups), welding and manifold checks
    all need the real topology.
  - Material names (`*_rigid`, tint slots), UVs, and the textures' bytes.
  - Node transforms, applied.
  - Units: the drive's models come in inches, centimetres, millimetres and odd scales (`phase-0.md` §1).
- Blender 5.2.2 LTS is installed (`/Applications/Blender.app`). Clay's tools already call it headless, for example
  `tools/models/convert.mjs` and `tools/npc/hero/skin.py`.

## Decision

### Readers

- **zip: fflate's `unzipSync`**, from Clay's `node_modules`. Every member is checked as `tools/human/safe_unzip.py`
  checks: no absolute paths, no `..`, no links, and a size cap. The zip is read into memory and never extracted into
  the repo.
- **OBJ: our own small parser** in the tool, about 150 lines. It reads `v`, `vt`, `vn` and `f` (polygons fanned), `o`,
  `g` and `usemtl` as parts and materials, and `mtllib` for the `.mtl`'s texture names.
  - **Not three's OBJLoader:** it un-indexes every face corner, which throws away the topology the importer needs.
- **glTF and GLB: Clay's `readModel`** (`src/editor/model/glb.ts`), imported read-only, for geometry and nodes.
  - A thin addition in our tool reads what it skips: material names, base colour factors, the image bytes (embedded,
    or by URI inside the zip), and `KHR_texture_transform` on UVs. Skins are ignored: weights are always transferred
    from the body (W4).
  - **Not GLTFLoader:** it needs a DOM shim and has no texture path in Node.
- **Units and frame:** the garment's height is compared with the declared band's reference body. Inches, centimetres
  and millimetres are recognised by the ratio and converted, with a warning. Anything else is refused, with a
  suggested scale.
  - Axes are checked by the overlap test (§10 step 2), not trusted.
  - A garment standing where another avatar stood is put on ours by the align step, as `probe_fit.py` showed: matched
    opening heights, the torso centred, the reference arms turned to the sleeves.
- **Textures:**
  - The bytes stay as they are for the manifest's materials.
  - Conversion to the pack's formats follows Adam's existing texture path (the skin maps, ADR-0011), run by
    Python with Pillow in Clay's pipeline environment (`tools/py.mjs`).
  - Node has no image decoder, and none is installed.

### Blender's role: outside the product, and never required by a check

- **FBX to GLB** (W13), headless, with Clay's convention for calling Blender.
- **Decimation of a level** only where our own decimation can't keep UV seams and openings (QEM, as
  `tools/human/levels.py` cuts the body's levels; the remesh tool's proposed keep-UV mode). It is a fallback, not the
  path.
- **Bone heat as a first guess** for skin weights, before the inpainting (§7.6). The inpainted result is what ships.
- **Authoring.** Artists use it with the reference bodies (`authoring-guide.md`). A Blender export helper with the
  bodies preloaded could follow (Q6).
- **Never at runtime, and never needed for the checks to pass.** `check.mjs` and `cargo test` run without Blender.

## Consequences

- No new dependency: fflate, three and `readModel` are Clay's, and the OBJ parser is ours.
- The importer keeps real topology from both formats, so openings, components and welding work the same way.
- Skinned garments from other bases lose their weights by design. They are transferred from our body instead, which
  is W4's point.

## Open

- Q5: FBX read directly rather than through Blender. That stays outside until asked.
- Whether to read KTX2 or Basis textures in a GLB. None of the drive's files use them.
