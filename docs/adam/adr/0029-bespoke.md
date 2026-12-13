# ADR-0029: Bespoke: our own clothing from three constructions, in four lines, worn by one rule, cut on each line's own body

Status: accepted (Bespoke phase 0), 23 Nov 2026. The decisions D1 to D10 are Kobina's
(`docs/adam/wardrobe/bespoke-prompt.md` §3), and so are the answers to its §8 questions, given on 23 Nov 2026.
What this ADR adds is how they are built, decided in the phase and recorded here for his review. The work order is
`docs/adam/bespoke/PROMPT.md`.

Reversible: a Bespoke garment is an ordinary garment (a manifest and its HGLD levels), packed by the Wardrobe's
packager. Taking Bespoke out leaves the Wardrobe as it is, except the registry's new categories, lines and adult-only
shapes, which only Bespoke's garments use.

## Context

- **ADR-0028 is accepted** (D1): blocks beside the artists' garments, skirts and dresses in this set, the editor's Make
  section after the men's line.
- **The procedural fixtures fit better than the artists' garments** (ADR-0027: 83 of 112 matrix rows against 45 of
  80), but have no UVs, ragged hems and one look a kind. The street wears them: 78 of its 117 garments.
- **The fixtures fail in two places** a construction can fix: the vests' armholes with the arms raised (2.12–2.24 %),
  the bottoms' crotch and seat squatting and sitting (up to 3.94 %).
- **Every garment so far is unisex,** cut on each band's reference at sex 0.5. Nothing says who a garment is for, and
  nothing keeps an adult's shape off a minor but the band (W11) and the base layer (W12).
- **Kobina's answers to §8 (23 Nov 2026):**
  1. the men's and women's lines on the **teen band too**, for the garments that aren't adult-only (not the
     recommendation: it was adult only);
  2. the **hard split**: women below sex 0.5, men at 0.5 and above, as the street's `variantOf` already splits;
  3. the women's tank top's strap is a **single shoulder strap** like the blouse's, and the onesie's legs are a
     parameter, **none (a snap crotch) or full**;
  4. **build the offline XPBD drape** in phase 5.

## Decision

### D2: three constructions, one source into the packager

Each construction makes what the importer makes after its detection: welded positions, triangles, corner UVs, a
material per triangle, rigid groups, named opening loops, and each level's own triangles. `pack` takes it unchanged,
so the fit, the binding, the skin, the cages, the hide masks, the correctives and the runtime are the Wardrobe's own.

- **Tube** (eased garments): rings at stations along a polyline through the body (the torso by height, a limb along
  its bones), each ring the body's convex section there, grown by its width and depth ease and a clearance, and
  resampled to the same number of points by angle. Rings are the openings. Side seams and the inseam are UV seams;
  UVs are metres round the ring from the seam and metres along the tube. Junction patches join the tubes at the
  shoulders and the crotch (phase 2), cut from the body's own surface and lifted, with a gusset.
- **Shell** (skin-tight garments): a region of the body's own surface drawn by curves between landmarks, cut along
  the curves through the triangles they cross (never a zigzag along mesh edges), and lifted off the skin as the base
  layer is (`baseLayer.ts`: along the normal, then smoothed outward only), so it follows the skin and can't pass
  through where it is tightest.
- **Hang** (draped garments): a support ring at the waist or the hips; below the hips each ring is the hull of both
  legs' sections together, grown by the flare, so it never follows a leg; a slit is a cut up a chosen meridian.

All three give UVs in metres, seams where real seams are, a turned-back facing at every opening for thickness, and each
level made at its own density (fewer rings, fewer points a ring), never reduced. The street's levels are made at no
more triangles than the body hides there, so the street gains none.

### D3: four lines, and one rule for who wears what

Every Bespoke recipe and manifest has `line`: `toddler`, `unisex`, `women` or `men`. `registry.json` `lines` says who
each is for, as data both sides read:

| Line | Bands | Sex |
| --- | --- | --- |
| toddler | infant | any |
| unisex | child, teen, adult | any |
| women | teen, adult (Kobina's answer 1) | below 0.5 |
| men | teen, adult (Kobina's answer 1) | 0.5 and over |

- **One function decides.** `wearable(garment, wearer)` (with `unwearable`, its reason) is in `registry.ts`, and
  `Registry::unwearable` is the same rule in `format.rs`. It checks W11's band, then the line's bands and sex range,
  then D4. The Phase 0 check runs both on every line, at every band's edges and at sex 0, 0.4999, 0.5, 1 and not a
  number, against an oracle written from D3 alone: 200 cases, both sides the same by the same rule.
- **Its callers:** the editor's pickers and presets (`WardrobePanel.tsx`, `library.ts presetItems`), `validateOutfit`
  (new issue codes `line` and `adult`) and so `Outfit` and the editor's driver, the packager (`import_pack.mjs
  refusal`), the QA (a line's garment is tried on its line's bodies only: `qa.ts targetsFor`) and the street (phase 7).
  There is no toggle around it.
- **It never fails open:** an age that is not a number is the infant band and a minor; a sex that is not a number is
  in neither gendered line; an unknown line is refused. `validateOutfit` now takes the wearer's sex, and `OutfitHost`
  a `sex()`.
- **A garment with no line** (the artists', the fixtures) has W11's bands alone, as before.
- **The fit is the same for every line** (Q4): the line says who a garment is for and which body it is cut on.

### D4: adult-only by shape

`registry.json` `adultOnly` lists the shapes, and `adultShape` (TypeScript and Rust) reads them:

- **by category:** `base.top` and `base.bottom` (bras, bikini tops, briefs, bikini bottoms);
- **by a recipe's block and a parameter:** a crop top (`bodice` hem `crop`), a bare back (`bodice` or `dress` back
  `bare`), a single-strap top (`bodice` or `dress` neck `oneShoulder`), booty shorts (`trouser` length `booty`), a mini
  skirt (`skirt` length `mini`), a booty-length dress (`dress` length `booty`);
- **by a slit:** a length down the body, `drop`, runs 0 at the waist, 1 at the crotch, 1.5 mid-thigh, 2 at the knee,
  2.5 mid-calf and 3 at the ankle, between the landmarks. A slit's top is the hem's drop times (1 − its height, a share
  of the waist-to-hem length). Above mid-thigh (under 1.5) is adult-only: a knee skirt's 20 % slit is not (1.6), its
  30 % is (1.4); a full skirt's 50 % is not (1.5), its 55 % is.
- **A shape it can't read** (an unknown length, a slit's height that isn't a number) is adult-only.

The recipe's validation, the packager and `Outfit` refuse one under 18, and the editor never offers one. `force` never
packs one. The Phase 0 check takes 17 adult-only shapes and 10 just under the line through all of them. This adds to
W12 and the catalogue's under-18 rules and replaces neither: under 18 the base layer is still always on, with no
toggle.

### D5: cut on its line's body

- **The references:** `wardrobe_bodies.rs` bakes the teen and adult references at sex 0 and sex 1 too, as group 0
  bodies labelled `ref women adult 30y` and so on, and `export_refs.mjs` writes `women-adult.glb`, `men-adult.glb`,
  `women-teen.glb` and `men-teen.glb` beside the four. Each is 40 mm (teen) to 71 mm (adult) from the band's own at its
  furthest vertex.
- **`authoredOn.sex`:** a manifest records the reference's sex when it isn't 0.5. The runtime fitter, the QA, the
  import context and the editor's importer key their references by band and sex (`referenceDna(band, sex)`,
  `referenceAt`), so a women's garment is bound on the body it was cut on.
- **A tuck across references** (a unisex tee into men's trousers) is made on one reference, so it can't be shared:
  the top is worn out with an issue, as it already is across bands.
- Unisex recipes are cut on the band's own reference; women's tops shape at the bust and waist (`cut: shaped`, the
  women's default), men's run straight from the chest to the hem.

### D8: the recipe

A recipe (`src/human/wardrobe/bespoke/recipe.ts`) names its block, line, bands, parameters, parts, fabric, weave and
tints. The blocks are data (`bespoke/blocks.json`): each block's construction, the lines that may use it, the
category its parameters give, its parameters' values and defaults, a line's own defaults and its parts. The unisex
tee's recipe, its parameters in full, is 348 bytes.

- A recipe is packed once a band, as `bespoke/<band>/<id>`, made on that band's reference for its line, with
  `ageBands` that band.
- The manifest keeps the recipe in `recipe`, its parameters in full (what `adultShape` reads wherever the garment
  goes, even if a block's defaults change), and the garment's folder keeps it as `recipe.json`. The library's index
  carries `line` and the recipe's block and parameters, so the editor's pickers can ask `wearable()`.
- A fixed block repacks every garment made from it, and the repack runs the matrix and the look-check on all of them
  before anything is kept.

### D9: the new categories

Each is in `registry.json`, with the fields every category has. `fills` and `hang` are new.

| Category | Part, fills | Layer | Budget | Openings | Weights (street bones) | Hide |
| --- | --- | --- | --- | --- | --- | --- |
| `base.top` | top | base | 6,000 | neck, armhole.L, armhole.R, hem | hips, spine, chest, neck (the armhole rule: no arm bone) | torso, margin 1 cm |
| `base.bottom` | bottom | base | 6,000 | waist, leg.L, leg.R | hips, spine, each thigh by its side; a 1.5 cm waistband on hips and spine | torso, thighs, margin 1 cm |
| `bottom.skirt` | bottom | inner | 10,000 | waist, hem | hips, spine, thighs, never a shin (`hang`; the rule is phase 5's ADR); a 4 cm waistband | torso |
| `dress` | top; fills top and bottom | inner | 16,000 | neck, armhole.L, armhole.R, hem | hips, spine, chest, neck, thighs (`hang`) | torso, margin 2 cm |
| `onepiece` | top; fills top and bottom | inner | 16,000 | neck, sleeve.L/R, cuff.L/R, leg.L/R, ankle.L/R | the long-sleeved top's and the trousers' zones | torso, arms, legs |

- **Fills:** a dress or a onepiece takes the top and the bottom of its slot. `validateOutfit`, `Outfit.wear`, the
  editor's pickers and the importer's wear all ask `fillsOf`, so a top worn with a dress is a conflict and wearing a
  dress takes the top and the bottom off.
- **No budget is over a top's and a bottom's together** (22,000); the crate's test says so.
- **The onepiece is inner,** worn over the infant's mandatory base layer, which stays first.
- `top.sleeveless`, `top.shortSleeve`, `bottom.shorts`, `base.top` and `base.bottom` may be worn on the base layer
  (manifest validation).

### D6 and D7, as far as phase 0 goes

- **Weights:** each construction keeps to its category's skin rule. The thin straps' armhole rule is the sleeveless
  top's: spine, chest and neck only (the street rig has no clavicle; it is in the chest). The hang rule and the XPBD
  drape are phase 5's, each in its own ADR (Kobina's answer 4: build the drape). W8 and I7 stand.
- **Fabrics:** the recipe names a fabric of `sources/fabrics.json`, `polyhaven:<id>` or `ambientcg:<id>`: Kobina
  approved both CC0 sources on 21 Nov 2026 (`tools/human/sources.py`), so no new source is committed to.

## Alternatives

- **A flag for adult-only on the recipe.** An author can forget it; D4 makes the shape decide.
- **The lines as a tag the editor filters by.** Then the packager and the street could still put a garment on the
  wrong body; one function on every path can't be routed round.
- **Women's and men's garments cut on the band's own reference and fitted to the sexes.** The fit carries them, but a
  bust shaped on a sex-0.5 torso is a guess; cutting on the line's body is what D5 asks.
- **A dress as a top and a skirt worn together.** It can't have a waist seam that moves as one, and the outfit could
  hold a dress's skirt with a different top.

## Consequences

- **Every outfit check now needs the wearer's sex.** Missing, it is not a number, and only unisex and lineless
  garments are worn.
- **Two more references a band** to keep baked: the bodies file has 38 bodies (it had 34).
- **The QA tries a women's garment on the four women of the adult matrix and the teen girl only,** and a men's on the
  men: a line is never tested on bodies it can't be worn by.
- **The registry grew:** 13 categories, `lines` and `adultOnly`, read the same by both sides (the Phase A check and the
  Phase 0 check).

## Checks

`node tools/human/bespoke/checks/0.mjs`: 17 of 17 (23 Nov 2026). `cargo test`: the registry's 13 categories, the
fills and budgets, and `wearable` on lines, sexes, ages, shapes and slits. The Wardrobe's Phase A check: 17 of 17.
