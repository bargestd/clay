# Wardrobe Phase A session (21 Nov 2026)

Phase A: the contracts and the garment format (A1–A4).

- **No stop between phases.** At 0.8 Kobina asked for every phase to run to the end, so Phase A's decisions are
  recorded in ADR-0018 for his review rather than stopped on.
- Clay was read only. `check-clay` reports no change to it.
- No dependency was added.

## Built

- **The registries** (`src/human/wardrobe/format/registry.json`, A4):
  - bands, levels and the street's colour classes;
  - layers, fit templates and the fit's constants;
  - the eight categories: part, slot, fit kind, triangle budget, regions, openings at weighted landmarks, rigid
    names, skin-weight rules in street bone names, hide regions.

  TypeScript imports the file (`registry.ts`) and Rust includes it (`wardrobe/format.rs`). The check deep-compares
  what the two sides read.
- **The types and the manifest** (A1):
  - `types.ts` for §5 and §6;
  - `garment.schema.json`;
  - `manifest.ts`: the validator, with 18 issue codes and the migrations table.

  The crate reads only what the fit needs (`Manifest::parse`).
- **HGLD v1** (A2; `lod.ts` and `format.rs`): one buffer a level, sections on 4-byte boundaries, so a level is one
  transferable. Both sides write the same bytes.
  - **The binding is quantised to 62 bytes a vertex** (§13.1: 64), against 124 in floats (ADR-0018). It is stored
    to ±0.7 µm for a 9 cm offset.
  - **Both sides quantise alike.** `Math.round` and `floor(x + 0.5)` in f64 agree, ties included.
- **The Outfit** (A3; `outfit.ts`):
  - **Slots:** a stacking slot holds one top and one bottom (§8 puts the shirt and the trousers both on `inner`), and
    an attaching slot holds one garment, so §8's four-layer limit holds by construction.
  - **Ages:** a garment outside the body's band is left off. On a minor, or at an age that isn't a number, the base
    layer is put first and holds the base slot.
  - **Items:** a tuck goes only on what tucks, and the default tuck is the garment's own (Q7). A tint slot must exist
    on the garment. Rings are saved per item (Q8).
  - **`contract.ts`'s `baseLayerRequired(NaN)` is now true**, as the crate's is (Kobina at 0.8).
- **The body cage** (§5; `tools/human/wardrobe/cage.py`, HCAG v1; read by `cage.ts` and `body.rs`): 1,500 vertices
  and 2,996 triangles, every one a base vertex.
  - **The first cut was too flat.** Its collapses were costed on the rest body and three poses, and the check showed
    the skin sliding along the leg by up to 36 mm, with triangles under 2° on the heavy man.
  - **The error is now summed over 20 shapes:** the rest, the three poses and the 16 reference and matrix bodies,
    each scaled to one height.
  - **Slivers are guarded on every shape** (`levels.Mesh.q_all`; the street's levels are cut as before), then 38 edge
    flips and 2 needle collapses fix the rest.
  - **The pack:** the cage is in `pack-files.json` for the licence gate, and `cage.py` bakes the bodies it needs when
    their cache is missing.
- **W15 amended** (PROMPT): each tint slot names one of the street's colour classes (TOP, BOTTOM, SHOES, OUTER, ACC,
  DARK, WHITE, SOLE, GOLD). A print is a traditional garment's own material, never a slot, and both readers refuse a
  print class (ADR-0015).
- **The crate:** `wardrobe/format.rs` (registry, manifest, HGLD, quantisation) and `wardrobe/body.rs` (cage, regions,
  landmarks), with 6 new tests. It has five new wasm exports for the check.
- **ADR-0016** now names `geom/`, the folder Phase B owns.

## Measured (`docs/adam/wardrobe/phase-a/check.json`, 17 of 17 pass)

| What | Number |
| --- | --- |
| Binding | 62 bytes a vertex at K = 4 |
| Decoded binding error | offset ±0.69 µm (step 1.37), detail ±0.046 µm, barycentrics ±7.6e-6 |
| TypeScript vs Rust | the same bytes: 5 levels round-tripped, 3,000 vertices quantised with ties, the registry deep-equal |
| Broken levels refused by both | 7 kinds |
| Manifests | 8 good (one per category); 31 broken, each with its code, 11 also refused by the crate |
| Outfits | 18 cases, NaN and 17.99 among them |
| Skin to cage, 34 bodies | worst p99 7.8 mm, max 15.1 mm |
| Slide along the cage | up to 26 mm |
| Cage angles | smallest 5.5° on any body at rest; 2.7° in one of the cut's three poses, which the fit doesn't use (it fits at rest) |
| The check's run | under a second |

## Left for later phases

- The cage's slide (26 mm) matters only for per-vertex body data read through the fixed map, and Phase F's hide masks
  are the first reader of that. Garments bind by closest point at fit time.
- The crate reads the manifest without the validator's codes. The editor and the importer validate in TypeScript first.
