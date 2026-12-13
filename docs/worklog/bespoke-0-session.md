# Bespoke Phase 0 session (23 Nov 2026)

Phase 0 is Bespoke's set-up: the decisions recorded, the work order written, the recipe defined, `wearable()` written
and checked, and the women's and men's references made. ADR-0029 records the decisions and
`docs/adam/bespoke/PROMPT.md` is the work order. No dependency was added. Clay was only read
(`npm run check-clay`: ok).

## Kobina's answers (§8, asked once, 23 Nov 2026)

1. The men's and women's lines: **adult and teen** (the recommendation was adult only). The garments that aren't
   adult-only are offered on the teen band too, so the teen band has a sex-0 and a sex-1 reference as well.
2. **The hard split:** women below sex 0.5, men at 0.5 and above.
3. The women's tank top: **a single shoulder strap**; the onesie's legs: **both, as a parameter** (none with a snap
   crotch, or full).
4. **Build the XPBD drape** in phase 5.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `docs/adam/adr/0028-wardrobe-garment-blocks.md` | P0.2 | Accepted, with D1's answers |
| `docs/adam/adr/0029-bespoke.md` | P0.2 | Bespoke's decisions: the constructions, the lines and `wearable()`, adult-only by shape, the sexed references, the recipe, the D9 categories |
| `docs/adam/bespoke/PROMPT.md` | P0.2 | The work order: phases 0–7, task IDs, owns, depends on, checks |
| `src/human/wardrobe/bespoke/blocks.json`, `recipe.ts` | P0.3 | Seven blocks as data; the recipe's validation, its parameters in full, its category and fit template |
| `src/human/wardrobe/format/registry.json` | P0.4–P0.6 | `lines`, `adultOnly` (categories, shapes, the slit rule, the drop scale), the five D9 categories with `fills` and `hang` |
| `src/human/wardrobe/format/registry.ts`, `types.ts` | P0.4–P0.6 | `wearable`, `unwearable`, `adultShape`, `fillsOf`; `GarmentLine`, the manifest's `line`, `recipe` and `authoredOn.sex` |
| `wasm/accra-human/src/wardrobe/format.rs`, `mod.rs` | P0.4 | `Registry::unwearable`, `adult_shape`, `band_of`; the manifest's line, recipe and sex; `wardrobe_unwearable` for the check; the registry test at 13 categories |
| `src/human/wardrobe/format/outfit.ts`, `runtime/outfit.ts` | P0.4, P0.6 | `validateOutfit` takes the wearer's sex and asks `unwearable` (codes `line`, `adult`); slots by `fillsOf`; `OutfitHost.sex()` |
| `src/human/wardrobe/format/manifest.ts`, `garment.schema.json` | P0.4 | `line`, `recipe` and `authoredOn.sex` validated; the base layer may hold a bra or briefs |
| `src/editor/human/wardrobe/WardrobePanel.tsx`, `library.ts`, `driver.ts`, `ImporterPanel.tsx` | P0.4 | The pickers and presets offer only what `wearable()` allows; wearing replaces by `fillsOf` |
| `tools/human/wardrobe/import_pack.mjs`, `library_files.mjs` | P0.5 | `refusal`: a line's bands, an adult-only shape under 18 (`force` never packs one); `recipe.json` beside the garment; the index's `line` and recipe |
| `src/human/wardrobe/import/qa.ts`, `tools/human/wardrobe/import_qa.mjs` | P0.4, P0.7 | `targetsFor`: a line's garment tried on its line's bodies only; the reference at the garment's sex |
| `wasm/accra-human/examples/wardrobe_bodies.rs`, `tools/human/wardrobe/lib.mjs`, `export_refs.mjs` | P0.7 | `ref women|men teen|adult` baked in group 0; `referenceAt(band, sex)`; four new GLBs |
| `src/human/wardrobe/runtime/fitter.ts`, `import_ctx.mjs`, `importer/worker.ts`, `pipeline.ts` | P0.7 | References keyed by band and sex (`referenceDna`); `authoredOn.sex` written when not 0.5 |
| `tools/human/bespoke/checks/0.mjs` | all | The phase's check |

## Checks

`node tools/human/bespoke/checks/0.mjs`: **17 of 17** (`docs/adam/bespoke/phase-0/check.json`).

- **wearable():** 200 cases (four lines × ten ages at the bands' edges and NaN × five sexes), 0 wrong against an
  oracle written from D3 alone, and the Rust side the same on all 200 by the same rule (W11, D3 or D4). A garment with
  no line is worn on any sex; an unknown line is refused.
- **D4:** 17 adult-only shapes (bra, bikini top, briefs, bikini bottom, booty shorts, crop top and cropped blouse,
  bare-back tank and dress, single-strap tank, blouse and dress, mini skirt, booty dress, slits of 30 % on a knee
  skirt, 55 % on a full one, 60 % on a full dress) refused under 18 by the recipe, the packager and `Outfit` at 17.999,
  14, 10 and NaN, and worn at 18. 10 shapes just under the line (a hip tee, a blouse at and past the waist, a thin-strap
  closed-back tank, shorts above the knee, a knee skirt, slits of 20 % on a knee skirt, 50 % on a full one and 40 % on
  a three-quarter one, a knee dress) worn by a teen. A teen's presets offer none of the 17; an adult woman's 9.
- **Recipes:** every block's defaults valid on each of its lines (the bra's and the brief's on the adult band only);
  nine kinds of bad recipe refused; the unisex tee's recipe 348 bytes.
- **References:** `ref women teen 14y` 39.8 mm from the teen reference at its furthest vertex, `ref men teen 14y`
  40.2 mm, `ref women adult 30y` 69.9 mm, `ref men adult 30y` 71.1 mm; the fitter's and the tools' DNA the same.
- **D9:** a dress with a tee, a dress with a skirt and a onesie with a tee each a conflict, a tee with a skirt none; the
  onesie worn over the infant's base layer, which stays first; budgets 6,000 to 16,000, none over 22,000. The
  registry as both sides read it is the same; the manifests with a line and a recipe read on both sides.

`cargo test --release`: all pass (the lib's 109 with the registry's 13 categories and `wearable` on lines, sexes, ages,
shapes and slits). The Wardrobe's Phase A check: 17 of 17. `npm run typecheck`: clean. The four existing reference
GLBs came out byte for byte the same.

## Notes

- The street rig has no clavicle bone (it is in the chest), so the thin straps' armhole rule is the sleeveless top's
  as it is: spine, chest and neck.
- A tuck across references (a unisex tee into men's trousers) is worn out with an issue, as across bands already.
- `validateOutfit` with no sex (the old three-argument call from plain JavaScript) reads it as not a number: only
  lineless and unisex garments are worn. The Wardrobe's checks now pass 0.5.
- Nothing visible changed in phase 0, so there are no look-check pictures. The editor's pickers offer the same list as
  before on every body: no library garment has a line yet.
