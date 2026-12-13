# ADR-0038: Every setting changes what is made where it is offered; a made garment's colour; every free fabric

Status: accepted, 25 Nov 2026, after Kobina's notes on Bespoke's garments:
- #5: "not enough fabric" (his answer: "any free one");
- #6: "no way to colour some garments";
- #11: "some settings change nothing".

Reversible: the applicability is data in `blocks.json`, read by `recipe.ts` `applies`. The colour is the recipe's
`tints.main`, which recipes already had. The fabrics are a mode of `fabric.mjs`.

## Context

Two causes made settings look dead in the Make section.
- **Many settings only apply when another setting has a certain value**, and the section showed them anyway:
  - `straps` with sleeves;
  - `shoulder` without a one-shoulder neck;
  - `slitHeight` without a slit;
  - `legLength` on full-length trousers;
  - `hemLength` on a full skirt;
  - `waist` without a waistband.
  A `slit` with a height of 0 changed nothing either, so it looked dead from the other side.
- **Two settings were read by nothing:**
  - `worn` (tucked in or out) was validated, but neither the packer nor the editor used it;
  - a recipe's `tints` were never used for its colour: `asCloth` always gave the grey.

## Decision

1. **A parameter says where it applies** (`blocks.json`):
   - `when`: other parameters' values, for example `straps` when `sleeve` is `none`;
   - `part`: a part the recipe must have, for example `waist` needs a `waistband`.
   `recipe.ts` `applies(spec, recipe)` answers it, and the Make section shows only the parameters that apply.
   A hidden parameter keeps its value; it just changes nothing until it applies again.
2. **A choice says what it needs of the others** (`with`). Choosing a slit sets `slitHeight` to 0.35 when the height
   is still at its default, bounded under 18 by what D4 allows, so a slit is seen as soon as it is chosen.
3. **`affects: "tuck"`**: `worn` changes how a garment is worn, not its shape. `make.ts` `tuckOf` turns it into the
   manifest's `defaultTucked`, in the packer (`lib.mjs`) and in the editor (the importer's worker).
4. **The parameters check** (`tools/human/bespoke/checks/params.mjs`) makes every block's every parameter where it
   applies:
   - it uses each value an enum has, and each end of a number's range;
   - each is made at the editor level and compared with the context made;
   - a parameter fails if no vertex moves more than 0.1 mm and the topology is the same;
   - a `tuck` parameter is compared on its manifest's tuck instead.
   It also makes each part's settings (each collar style, the placket's lengths, each pocket style) and each part, and
   compares them with the garment without it. It writes `docs/adam/bespoke/params-check.json`.
   Result: **100 of 100**.
5. **A made garment's colour** (`MadeColour` in the Make section):
   - The Cloth group has a colour picker for `tints.main`. It is drawn at once over the fabric with no remake
     (`driver.setMadeTint`), and kept in the recipe the garment copies.
   - "As made" clears it, back to the fabric's own colour or the grey.
   - The colour survives a remake: `wearMade` applies the recipe's tint.
   - `asCloth` now takes the recipe's `tints.main` as the garment's colour. Recipes that set one (the bra, the brief,
     the bikini, the long blouse, the women's loose trousers) are packed in it from now on.
6. **Every free fabric** (`fabric.mjs --all`):
   - The library gets every CC0 Poly Haven and ambientCG fabric that `fabrics.json` lists with a real size: 42 from
     Poly Haven and 34 from ambientCG (14 fabrics and 20 leathers), 76 in all, against the 17 the recipes named.
   - A set without a size (106 of ambientCG's 140) is left out: its weave can't be drawn at its scale, and guessing
     would draw it wrong on every garment.
   - ambientCG's maps come out of their zips (`unzip`, already on the machine).
   - ambientCG's names are numbers, so the list adds a few of its tags ("Leather 036 A (diamond, stitched)").
   - Each entry is greyed as before, so the colour picker gives the colour.

## Consequences

- A recipe saved with a parameter that does not apply still validates, and the parameter is ignored, as before.
- The fabrics live outside git (`public/data`), as the 17 did, and the downloads live on Kobina's external drive
  ("Arx 1T", which `.cache/sources/*-fabrics` link to). `--all` needs that drive mounted. Without it, the tool lists
  the sets that are not downloaded and keeps the entries it has.
- The street draws no fabric (ADR-0029), so none of this costs the game a frame.
