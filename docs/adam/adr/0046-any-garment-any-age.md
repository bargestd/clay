# ADR-0046: Any garment at any age, unless it sets an age range

Status: accepted, 7 Dec 2026 (Kobina, after watching children in the playground and the window). This replaces W11
as the bands a garment is packed for, and D3's line bands as who may wear a line.

Kobina: "even though toddlers only wear onesies. it seems to have been applied to 4 years and above kids too. unless a
piece of clothing has age range set, any human at any age should be able to wear it. resized to fit their body size."

Reversible: the age ranges are data (`registry.json` `lines.<line>.ages`, `garment.json` `ages`). `unwearable()` in
`registry.ts` and `format.rs` reads them, and nothing was taken out of the library: every garment keeps its
`ageBands`.

## Context

- W11 wore a garment only on the bands it was packed for (`ageBands`), and D3 only on its line's bands (the men's and
  women's lines teen and adult, the unisex child, teen and adult).
- The library has 14 garments packed for the child band. An outfit chosen for an adult and worn at 4 to 9 found a
  child version or a stand-in for a few items and nothing for the rest. The child was left in the base layer's knit
  (W12), which reads as a onesie: the toddlers' clothes, to the eye.

## Decision

1. **W11 is an age range set, not the bands packed.** A garment is worn at any age, fitted to the body, unless an age
   range is set: its own (`garment.json` `ages: { from?, to? }`, years, half-open), else its line's
   (`registry.json` `lines.<line>.ages`). Only the toddler line sets one: under 3, its onesies, rompers and sleepsuits.
2. **`ageBands` says which versions there are.** It stays on every garment: the bands it is fitted and checked on
   (the QA's bodies, the recipes' versions). `forWearer` (versions.ts) wears, for each item of the outfit:
   - its version packed for the body's band, when one exists (the same family, else the same garment in another cut:
     a men's tee at 6 is the unisex child one);
   - else the garment itself, fitted to the body by the Fitter from the band it was packed on;
   - else, when the body may not wear it, a stand-in, else nothing, said so.
3. **D3** keeps an unknown line refused and a line's sex range (none since ADR-0035). **D4** is unchanged: no
   adult-only shape under 18, nor at an age that is not a number. **W12** is unchanged: the base layer under 18.

## Consequences

- A child of 4 to 9 wears the outfit chosen for it: the child versions where they exist, the rest fitted from the
  teen's or the adult's.
- The pickers (the Outfit list, the Uniforms) offer every garment without a range on every body, D4's shapes aside.
- The Bespoke checks 0, 3, 4 and 5 expect the new rule. Their stored results (`docs/adam/bespoke/phase-*`)
  were made under the old one until they are run again.
- The game's street pack (`tools/human/wardrobe/street_pack.mjs`) asks the same rule when it is built next.
