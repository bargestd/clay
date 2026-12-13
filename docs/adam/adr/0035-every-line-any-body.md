# ADR-0035: Every line on any body, and the Make section on the wearer's own body

Status: accepted, 24 Nov 2026 (Kobina, after testing Bespoke's garments in Adam). This replaces §8's hard split
at sex 0.5 for who may wear a line, and the Make section's reference (D5).

Reversible: a line's sex range is data, `registry.json` `lines.<line>.sexBelow` and `sexFrom`. `wearable()` in
`registry.ts` and `format.rs` still reads them, and putting them back restores the split. A made garment's
`authoredOn.dna` is optional: a garment without it is fitted from its band's reference, as before.

## Context

- **The split hid half the wardrobe.** Bespoke D3 gave the women's line the bodies under sex 0.5 and the men's line
  those from 0.5. Adam's default character is sex 0.50, so it counted as male: the Make section and the Outfit list
  never offered it a skirt, a dress or a women's top. Kobina's #8 was "no skirt".
- **The men's line ballooned in the Make section.** Kobina's #3: "the fit is wrong and balloon-like until I change sex
  to unisex".
  - The Make section made each recipe on its line's reference: the women's on sex 0, the men's on sex 1, the unisex on
    0.5 (D5).
  - The editor's worker didn't record that sex in the manifest's `authoredOn`.
  - The Fitter therefore bound a men's garment, cut on the sex-1 reference, to the sex-0.5 reference. A garment cut
    for the broad sex-1 body was bound to the narrower body and stood off it everywhere, its hem at the waist.
  - The packed garments recorded their sex and fitted. The unisex line's reference is 0.5, which is why switching to
    unisex looked right.

## Decision

1. **Every line on any body.** The men's and women's lines keep their bands (teen and adult) and give no sex range.
   The line is the cut, not who may wear it: Kobina will "edit the sex any time". W11 (the band) and D4 (no adult-only
   shape under 18) are unchanged.
2. **The Make section makes on the wearer's own body.** The request carries the character's DNA body members. The
   worker bakes that body and makes the recipe on it, and the manifest records it as `authoredOn.dna`. The Fitter
   binds such a garment on that body, so the fit starts where the garment was made. A body edit makes it again after
   the slider's pause.
3. **The reference's sex is recorded on every editor import** (`ImportBody.sex`), as the Node packer already did.
4. **The packer is unchanged:** the library's garments are still made on their line's reference (D5) and fitted from
   there. The street still dresses its men in the men's kinds and its women in the women's (`street_pack.mjs` KINDS).

## Consequences

- The Outfit list offers every line's garments on every teen and adult body.
- Checks 0, 3 and 4 test the new D3: their oracles are the bands alone.
- The Fitter keeps at most four wearers' bodies baked, and the importer's worker three (each body edit is a new one).
- **A top made in the Make section won't tuck into a packed bottom:** they were made on different bodies. The Fitter
  says so and wears it out, as it does for any two references. A bottom made in the Make section tucks as before.

## Addendum, 25 Nov 2026: the side a line is cut for

Checked on every packed garment, the decision left one hole. A men's shirt cut on the sex-1 reference and refitted to
a sex-0 body strained on her bust past the §14 gate (up to 2.9 % of its area past 0.5), and a women's top on a broad
man stood off his chest. The fit binds from where the garment was made, and a line's reference is one side of the sex
parameter. Wearing every line on any body needs a garment made on the wearer's own side.

5. **A line says which side its reference is cut for**, as data: `registry.json` `lines.<line>.cutFor`. The women's
   line is `{ sexBelow: 0.5 }` and the men's is `{ sexFrom: 0.5 }`; the unisex line gives none. `cutFor(line, sex)` in
   `registry.ts` reads it. It doesn't decide who may wear the garment (`wearable()` does); it decides where it is made.
6. **The QA tries a packed garment on the bodies of its cut** (`qa.ts targetsFor`), on every body of its band on that
   side, as before ADR-0035.
7. **The editor makes a line's garment again on a wearer outside its cut** (`driver.ts onWearerOf`). The garment's
   recipe is packed beside it (`recipe.json`). The importer's worker makes that recipe on the wearer's body, at the
   editor level, with its look. The fit then wears the made garment in place of the packed one. The outfit and the
   panel still name the library garment, and the made one is kept until the body changes. One men's crew tee on a
   sex-0 adult: made and put in 0.31-0.37 s (4 runs, warm), strain past 0.5 on 0.009 % of its area, worst pose 0.47 %.
8. **The street is unchanged.** It dresses each body in its own side's line.

A garment made on the wearer won't tuck into a packed bottom (they were made on different bodies), as for the Make
section's tops (consequences, above).
