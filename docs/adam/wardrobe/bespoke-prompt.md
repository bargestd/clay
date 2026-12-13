# Bespoke: our own clothing, cut to our own bodies

**Repo:** `~/WebstormProjects/clay-human`, branch `main`. Clay (`~/WebstormProjects/accra-above-1-files`) is read-only.

You are a senior geometry and engine engineer. Build **Bespoke**: a clothing maker that makes every garment in §4
from a few parametric bases (*blocks*), on our own reference bodies, and packs each one through the Wardrobe we already
built, so it fits every body, age band and pose like any other garment. **The unisex line comes first.**

## 1. Read first

- `docs/adam/wardrobe/blocks.md` and `docs/adam/adr/0028-wardrobe-garment-blocks.md`: the proposal Bespoke
  builds on. ADR-0028 is accepted with the answers in D1.
- `docs/adam/wardrobe/PROMPT.md`: §2 to §4 (decisions W1 to W15, invariants I1 to I8), §8 (layers), §9
  (categories), §13.1 (budgets) and §14 (the test matrix). All of it still holds, except where §3 below says otherwise.
- `docs/adam/wardrobe/verification.md`: the matrix's numbers today. This is your baseline.
- The research page "Dressing Adam", https://claude.ai/artifact/4vxCH97Syu1UPNwVazgk6U. Read it with the Artifact
  tool's `read` action. It covers skinning and its failures, the skirt problem, XPBD, max distance and catalogue rules.
- `docs/adam/wardrobe/catalogue.md` §1 (what is offered under 18) and `authoring-guide.md` §11 (UVs in metres).

## 2. What we already have: reuse it, don't rebuild it

- **The Wardrobe, phases A to K.** Bespoke only adds a source. Everything after the packager is already built:
  - the fit over the body cage: `wasm/accra-human/src/wardrobe/fit`;
  - skin transfer with inpainting, plus the body's correctives: `skin`;
  - cages and layers: `layers`;
  - hide masks: `hide`;
  - the category solvers: `categories`;
  - the packager with its QA and gates: `tools/human/wardrobe/import_pack.mjs` `pack`, and `import_qa.mjs`;
  - the runtime fitter and `Outfit`: `src/human/wardrobe/runtime`;
  - the editor's Wardrobe tab with ring edits: `src/editor/human/wardrobe`;
  - the street pack: `street_pack.mjs`;
  - the checks: `check.mjs`, `checks/`, `look_check.mjs`.
- **`tools/human/wardrobe/test_garments.mjs`.** `measure`, `hull`, `clip`, `toeBox` (sections taken as convex hulls),
  `openingsOf` and `BAND_DETAIL` are where the tube construction starts.
  - Its fixtures are what the street wears now: 78 of its 117 garments.
  - Every remake must beat them in the matrix.
- **The minors' base layer** (`src/human/baseLayer.ts`, `BaseLayerShape`) is where the shell construction starts. It
  lifts the skin along its normal, smooths outward only, and cuts at a field's iso line.
- **The four reference bodies** (`reference-bodies/`, all at sex 0.5) and `export_refs.mjs`, which makes more.
- **`src/human/wardrobe/format/registry.json`**, which TypeScript and Rust both read. It holds:
  - the bands: infant 0–3, child 3–10, teen 10–18, adult 18+;
  - the fit templates: `skinTight`, `fitted`, `regular`, `loose`;
  - the layers, the tint classes and the categories.
- **The kernel (Phase B):** BVH, Laplacians, conjugate gradient, SVD and Kabsch, signed distance and strain. That is
  enough for an offline cloth solver.
- **The body's pose correctives**, mirrored at the editor and close levels (Phases D and J). They are the channel for
  drape correctives.
- **The face's wrinkle maps** (Phase 6), blended by expression. Use the same mechanism to blend cloth fold maps by
  joint angle.
- **`sources/fabrics.json`:** 182 CC0 fabrics with their real tile sizes.
- **The sex rule the street already uses:** `src/human/archetypes.ts` `variantOf`, where `sex >= 0.5` is male.
- **The artists' garments** stay beside Bespoke as look references and hero pieces, never as its sources. For example:
  MakeHuman's `Skirt_Full_Long`, `Mini_Skirt_01` and `Dress_Knee_Halter`, and the drive's slit skirt and beach shirts.

## 3. Decisions (don't relitigate them)

- **D1: ADR-0028 accepted** (Kobina, 23 Nov 2026).
  - Go ahead.
  - Blocks sit beside the artists' garments, not instead of them.
  - Skirts and dresses are in this set.
  - The editor's Make section comes after the men's line.

  Mark ADR-0028 accepted. Write ADR-0029 for Bespoke.
- **D2: Three constructions.**
  - **Shell**, for skin-tight garments: bras, bikinis, briefs, booty shorts, a tight dress's bodice.
    - A region drawn on the body's own surface by curves between landmarks.
    - Cut cleanly along the curve, splitting the triangles it crosses; never a zigzag along mesh edges.
    - Lifted off the skin the way the base layer is. It follows the skin, so it can't poke through where it's
      tightest.
  - **Tube**, for eased garments: tees, shirts, blouses, tanks, shorts, trousers, the onesie.
    - ADR-0028's tubes through the body's convex sections.
    - Ease by each ring's width and depth. Rings are the openings.
    - Junction patches, with a gusset, at the shoulders and the crotch.
  - **Hang**, for draped garments: skirts, and a dress's skirt.
    - A surface from a support ring (the waist or the hips) that doesn't follow the legs.
    - Below the hips, each ring is the hull of both legs' sections together, grown by the flare.
    - A slit is a cut up a chosen meridian.

  All three give UVs in metres, seams where real seams are, thickness at the edges, and each level made at its own
  density. All three go into `pack` unchanged.
- **D3: Lines, and who may wear them.** Every recipe and manifest has `line: unisex | women | men | toddler`.
  - One function, `wearable(garment, dna)`, in the registry code both sides share, decides who can wear what. The
    editor's pickers, `Outfit` validation, the packager and the street all call it. There is no toggle around it.
  - **toddler:** the infant band only.
  - **unisex:** the child, teen and adult bands, as the recipe declares.
  - **women:** bodies with sex < 0.5. **men:** sex ≥ 0.5. Both are adult only, unless §8 says otherwise.
  - The fit is the same for every line (Q4: every garment always fits). The line only says who a garment is for and
    which body it is cut on.
- **D4: Adult-only by shape.** A recipe is adult-only because of its parameters, not a flag an author can forget.
  - The shapes: bras and bikini tops, briefs and bikini bottoms, booty shorts, crop tops, bare backs, single-strap tops,
    mini skirts, booty-length dresses, and slits that open above mid-thigh.
  - The packager refuses one for any band under 18, `Outfit` validation refuses it, and the editor never offers it.
  - This adds to the minors safeguard (W12) and the catalogue's under-18 rules. It never replaces them.
- **D5: Cut on its line's body.**
  - Unisex recipes are cut on each band's existing reference (sex 0.5).
  - Women's are cut on a new adult reference at sex 0, and men's at sex 1: the matrix's two ends, made with
    `export_refs.mjs`.
  - Women's tops shape at the bust and waist. Men's run straight from the chest to the hem.
- **D6: Physics in tiers.** W8 (no live simulation) and I7 (nothing per frame beyond skinning) stand.
  - **Everyone, the street included: skinned only,** with each construction's own weight rule. The hang rule:
    - the pelvis at the waist;
    - below the hips, a blend to both thighs by each point's side of the midline, so a stride swings the hem instead of
      splitting it;
    - the panels beside a slit follow their own leg;
    - no weight below the knee.
  - **The editor, the close level and the hero: a baked drape.** Write a small XPBD cloth solver of our own in the crate,
    with:
    - small steps;
    - distance and bending constraints;
    - long-range tethers to the support ring;
    - collision with the body through the kernel's signed distance;
    - each point's max distance from its skinned place, taken from the block's ease, not painted.

    Run it at tool time only, over sampled hip and knee poses. Fit the differences as corrective shapes keyed by the
    thigh angles, carried and mirrored like the body's correctives. Nothing is simulated per frame.
  - **Live cloth (wind, flutter) is not in this work.** Keep the manifest's `simulation` field. Write down what live
    cloth would need: an ADR that changes W8 and I7, and the perf gate.
- **D7: The look.**
  - Fabrics at their real scale on the metre UVs: knit, woven or stretch, chosen per recipe.
  - Fold normal maps at the elbows, the knees, the crotch, the waist and the hem. Each is drawn once per block and
    blended by joint angle, the way the face's wrinkle maps blend.
  - Seams and stitching drawn in the texture along the block's known seams.
  - Parts as ADR-0028 describes them: collars, plackets, buttons, waistbands, drawstrings, pockets, straps. The small
    hard ones are rigid and sized by `BAND_DETAIL`.
- **D8: The recipe is the source.** It is a few hundred bytes of JSON, kept beside the packed garment. A fixed block
  repacks every garment made from it, and the repack runs the matrix and the look-check on all of them before anything
  is kept.
- **D9: New categories** in `registry.json`:
  - `base.top` and `base.bottom`: the base layer, for bras, bikinis and briefs;
  - `bottom.skirt`;
  - `dress` and `onepiece`, each of which fills both the top slot and the bottom slot.

  ADR-0029 gives each one its openings, weight rules, hide regions and a triangle budget. No budget is larger than a
  top's and a bottom's together.
- **D10: The order and the look.**
  - Casual comes before formal, and formal before traditional.
  - A wax, kente or other traditional print is never a default, and the street's colouring never puts one on a casual
    garment (W15).
  - A beach shirt's pattern is a fabric, not a traditional print.

## 4. The catalogue

Each entry gives the construction and block, then the parameters (each `|` in Kobina's list is a parameter value),
then the category and layer, then the bands, then whether it is adult-only (D4).

**Unisex (first)**

- **T-shirt.** Tube (bodice).
  - Parameters: neck crew or V; short sleeve; hip hem; `regular` ease; knit.
  - `top.shortSleeve`, inner. Child, teen and adult.
- **Trousers.** Tube (trouser).
  - Parameters: tight (`fitted`, a slim leg) or loose (`loose`, a wide leg); full length; woven.
  - `bottom.trousers`, inner. Child, teen and adult.

**Men (adult)**

- **Shirt.** Tube (bodice), with a collar, a placket, buttons and cuffs.
  - Short sleeve or long sleeve.
  - Beach: a camp collar, a boxy body, short sleeves, a straight hem worn out, a patterned fabric.
  - `top.shortSleeve` or `top.longSleeve`.
- **T-shirt.** Tube (bodice, men's cut). Crew or V. `top.shortSleeve`.
- **Tank top.** Tube (bodice, sleeveless). Deep armholes, wide straps. `top.sleeveless`.
- **Shorts.** Tube (trouser). `bottom.shorts`.
  - Kind: jersey (knit, elastic waist, drawstring, wide leg); chino (woven, waistband, belt loops, fly, pockets); or
    beach (drawstring, side vents).
  - Length: above the knee by 20 % of the crotch-to-knee distance; at the knee; or three-quarter (mid-calf).
  - Baggy: `loose` with a dropped crotch, at any length.
- **Trousers.** Tube (trouser, men's cut). Tight or loose. `bottom.trousers`.

**Women (adult)**

- **Bra, bikini top.** Shell: a new bra block with cups, a band, a centre gore and straps.
  - Bra, or bikini (triangle cups and tie straps); strap width.
  - `base.top`. Adult-only.
- **Blouse.** Tube (bodice, women's cut). Woven, with the bodice's sleeves. `top.*`.
  - Hem: crop (halfway from the underbust to the waist); at the waist; or 10 % past the waist (by 10 % of the
    waist-to-crotch distance).
  - Neck: the bodice's necklines, plus a single shoulder strap.
  - Adult-only when cropped or single-strap.
- **T-shirt.** Tube (bodice, women's cut). Crew or V. `top.shortSleeve`.
- **Tank top.** Tube (bodice, sleeveless). `top.sleeveless`.
  - Straps: wide or thin.
  - Back: closed, or bare (open to the waist).
  - Single shoulder strap.
  - Adult-only with a bare back or a single strap.
- **Briefs, bikini bottom.** Shell: a new brief block. Rise and leg-opening height. `base.bottom`. Adult-only.
- **Booty shorts.** Shell, on the trouser's outline. The hem at the buttock fold. `bottom.shorts`. Adult-only.
- **Skirt.** Hang (skirt block). `bottom.skirt`.
  - Length: mini (mid-thigh), knee, three-quarter (mid-calf) or full (ankle).
  - Flare.
  - Slit: none, or a side (left, right, front or back) and a height as a percentage of the skirt's length.
  - Adult-only when mini, or with a slit above mid-thigh.
- **Trousers.** Tube (trouser, women's cut). Tight or loose. `bottom.trousers`.
- **Dress.** The dress block: a bodice and a hang, joined at the waist. `dress`.
  - Tight: a shell bodice, and a narrow hang with a back vent so she can walk.
  - Loose: a tube bodice and an A-line hang.
  - Length: booty, knee or full.
  - Adult-only at booty length.

**Toddlers (infant band)**

- **Onesie.** Tube: the bodice and the trouser joined as one piece. `onepiece`, inner, worn over the mandatory base
  layer.
  - Sleeve: short or long.
  - Legs: none (with a snap crotch) or full.
  - Knit; the snaps are rigid.

## 5. Phases

Chain them. When a phase passes its checks, go straight on to the next. The order of dependencies:

- 0 → 1 → 2;
- then 3, 4 and 6, which can run in parallel;
- 4 → 5;
- everything → 7.

Write the full work order first (phase 0), in the form of `docs/adam/wardrobe/PROMPT.md`: task IDs, `Owns:`,
`Depends on:`, and checks.

**0. Set-up and decisions.**

- Run `npm run check-clay`.
- Ask §8's questions, once.
- Mark ADR-0028 accepted, and write ADR-0029.
- Write the work order, `docs/adam/bespoke/PROMPT.md`.
- Define the recipe schema.
- Write `wearable()` and its checks.
- Make the sex-0 and sex-1 adult references.

Done when `wearable()` is right on every line, band and end of the sex parameter, and every adult-only shape is refused
under 18.

**1. The core and the unisex line** (blocks.md B1).

- The tube construction.
- The T-shirt (crew and V) and the trousers (tight and loose), on the child, teen and adult bands.
- Remake the street's tee and trousers fixtures from them.

Done when:

- the matrix holds at least as well as today's fixtures in those categories, with no category worse;
- the garments have UVs in metres and clean hems;
- the look-check, from the front, the side and the back on every band, shows no breakage;
- the street, repacked, has the same draws and no more triangles.

**2. The junctions** (B2): the shoulder and crotch patches, with the gusset.

Done when the vests with the arms raised, and the bottoms squatting and sitting, are within 2 % on every body. Today
they are at 2.12–2.24 % and up to 3.94 %.

**3. The men's line.**

- Build on the sex-1 reference.
- The parts: collars, plackets, buttons, cuffs, waistbands, belt loops, drawstrings, pockets.
- Every men's garment in §4.
- Then the editor's Make section (B6): pick a block, set its parameters and parts, and it is made again in the worker
  when a control is let go.

Measure the remake. If it doesn't finish within a slider's pause, move it to Rust.

**4. The women's tops and bottoms.**

- The shell construction, and the bra and brief blocks.
- Single-strap necklines (asymmetric: nothing may assume a mirror) and bare backs, with the hide masks keeping the
  bared skin drawn.
- Every women's garment in §4 except the skirt and the dress.
- Check the bra on the matrix's thin, heavy and muscular women. Check thin straps with the arms raised: the armhole rule
  is spine and clavicle weights only.

**5. Skirts and dresses.**

- The hang construction; the skirt and dress blocks; `bottom.skirt` and `dress`; slits.
- The hang weight rule, in its own ADR.
- Then the offline XPBD drape and its correctives, in their own ADR.

Done when:

- every length passes the matrix and the game's walk, run, stop and turn clips;
- the hem never splits between the legs or passes through a shin;
- a full-length hem clears the floor in flat shoes and in 8 cm heels (G3's heel solver moves the body);
- a tight dress can stride without failing the strain gate.

**6. The toddler onesie,** on the infant band, over the base layer.

Check it on the infant's girth and proportions, which Phase K fixed once already.

**7. The street** (B7).

- Draw the outfit kinds from recipes, so each kind looks like itself and shapes vary between people.
- Swimwear only in the beach outfit.

Done when:

- the pack is within the Adam §11.1 budgets;
- it has the same draws;
- the dressed crowd costs no more than today: +0.096 ms at high (K2).

Any change to a Clay file is an override, and needs my approval first.

## 6. Gates

- The §14 matrix's gates, unchanged:
  - penetration ≤ 0.5 % at rest and ≤ 2 % over the poses;
  - strain warns at 0.25 and fails at 0.5;
  - rigid parts within 0.5 mm RMS;
  - weights summing to 1 with ≤ 4 influences;
  - no body seen through a garment, and no holes at openings;
  - stable determinism hashes.
- The §13.1 budgets, plus D9's budgets for the new categories.
- **Never loosen a gate.** A garment that fails is reported with its number and fixed, or left out.
- Every fit or speed claim comes with a number from a check or a bench. Every "it looks right" comes with look-check
  pictures.

## 7. Rules

- "You may READ Clay. You must NEVER write to it: no edits, no new files, no commits, no npm install, no cargo update,
  no uv sync, nothing generated into it. If a step seems to need a change in Clay, stop and ask me."
- Ask before:
  - any new dependency;
  - any new override of a Clay file;
  - committing to an asset source (Adam PROMPT §18).

  Never buy, book or contact anyone.
- Never build, run or benchmark Clay, and never `cd` into it. Benchmark only our own work. Say so before you run
  anything that executes Clay's game code.
- The minors safeguard: "any character whose age parameter is under 18 always has a mandatory, non-removable base
  undergarment layer, in the editor and at runtime. The editor must not offer any toggle that removes it."
- Load `perf-gate` before anything that reaches the game. Load `look-check` before you call anything visible done.
- Look at every garment you make, from the front, the side and the back, on every band, before you report it. Say
  plainly what is broken.
- Keep a worklog for each phase: `docs/worklog/bespoke-<phase>-session.md`.
- Commits:
  - commit only your own files;
  - use Clay's message style, with the dates of the work in brackets;
  - end each message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`;
  - never commit `.idea/`, `lips_lite/` or `lips_lite.zip`.
- The disk has about 39 GB free. Keep generated garments and pictures small, and delete scratch output.
- When a phase is done, go on to the next without waiting for me. If something breaks, fix it and continue. Stop only
  for §8's questions or one of the rules above.

## 8. Ask me once, before phase 1

Ask all of these together, with the recommended answer first. Then run to the end.

1. **Men's and women's lines:** adult only, or also the teen band for the garments that aren't adult-only?
   *Recommended: adult only for now; teens wear the unisex line.*
2. **Where the lines split:** women below sex 0.5 and men at 0.5 and above, as the street does? Or a middle range
   where both lines show? *Recommended: the hard split.*
3. **Two meanings to settle:**
   - The women's tank top's "shoulder strap": a single shoulder strap like the blouse's, or a halter round the neck?
   - The onesie: no legs with a snap crotch, full legs, or both?

   *Recommended: a single strap; and both, as a parameter.*
4. **The baked drape (D6):** build our own offline XPBD solver in phase 5? Or ship skirts and dresses on the weight rule
   alone first? *Recommended: build it in phase 5.*
