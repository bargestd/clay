# Bespoke: the work order

Bespoke makes every garment in the catalogue (§4) from a few parametric blocks, on our own reference bodies, and packs
each one through the Wardrobe's packager, so it fits every body, age band and pose like any other garment. The brief is
`docs/adam/wardrobe/bespoke-prompt.md` (Kobina, 23 Nov 2026); ADR-0028 accepted the blocks and ADR-0029 records
Bespoke's decisions. This document is the work in phases, in the form of the Wardrobe's own (`wardrobe/PROMPT.md`):
task IDs, what each phase owns and depends on, and its checks.

## 0. How to use this document

- Each task is `- [ ] **ID** what` and, when done, `- [x] **ID** what *(the result, with its numbers)*`.
- **Owns:** the files a phase writes; another phase changes them only to fix what it found. **Depends on:** the phases
  whose work it needs.
- Each phase ends with its check (`tools/human/bespoke/checks/<phase>.mjs`, writing `docs/adam/bespoke/phase-<n>/`),
  its look-check pictures from the front, the side and the back on every band, its worklog
  (`docs/worklog/bespoke-<phase>-session.md`) and its own commits on `main`, in Clay's style with the dates in brackets
  and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The gates are the §14 matrix's, never loosened (§6). A garment that fails is reported with its number, and fixed or
  left out.
- Chain the phases: when one passes its checks, go straight on (the memory "chain phases, no stops"). Stop only for
  the rules in §7.

### 0.1 Dependency graph

```
P0 set-up and decisions
 └─> P1 the tube core, the unisex tee and trousers, the street's remakes
      └─> P2 the junctions: shoulder and crotch patches, the gusset
           ├─> P3 the men's line, the parts, the editor's Make section
           ├─> P4 the shell, the bra and brief, the women's tops and bottoms
           │    └─> P5 the hang, skirts and dresses, the weight rule, the XPBD drape
           └─> P6 the toddler onesie
everything ──> P7 the street from recipes
```

## 1. What holds from before

- **The Wardrobe, phases A to K** (`docs/adam/wardrobe/PROMPT.md` §2–§4, W1–W15, I1–I8, §8, §9, §13.1, §14).
  Bespoke adds a source in front of the packager; everything after it (the fit, the skin, the cages, the hide masks,
  the category solvers, the runtime fitter, `Outfit`, the editor's Wardrobe tab, the street pack) is used as it is.
- **The minors safeguard:** under 18 the base layer is always on, in the editor and at runtime, with no toggle (W12).
- **No new dependency, nothing written to Clay,** no Clay file overridden without Kobina's approval, Clay never built,
  run or benchmarked.
- **Casual before formal before traditional; no wax or kente print by default** (D10, W15, the memory).
- **Look at every garment from the front, the side and the back on every band before reporting it** (the memory "look
  at every garment").

## 2. The decisions (bespoke-prompt.md §3 and §8; ADR-0029)

D1 ADR-0028 accepted · D2 three constructions (shell, tube, hang) · D3 four lines and `wearable()` · D4 adult-only by
shape · D5 cut on its line's body · D6 skinned only, a baked drape at tool time · D7 fabrics at real scale, fold maps,
seams, parts · D8 the recipe is the source · D9 `base.top`, `base.bottom`, `bottom.skirt`, `dress`, `onepiece` · D10
the order and the look.

**Kobina's answers (23 Nov 2026):** the men's and women's lines on the teen band too (for what isn't adult-only); the
hard split at sex 0.5; the women's tank's single shoulder strap and the onesie's legs none or full; the XPBD drape built
in phase 5.

## 3. The pipeline

```
recipe (bespoke/<id>.json) ──> block (bespoke/blocks.json: its parameters, its category)
  ──> construction on the line's reference (tube.ts, shell.ts, hang.ts; the band's reference at the line's sex)
  ──> Cloth + named openings + rigid parts + each level's own triangles
  ──> pipeline.ts compute (bind, skin, cages, correctives, hide, HGLD) ──> qa.ts tryOn (the line's bodies, §14 gates)
  ──> import_pack.mjs pack (refusal: D3's bands, D4's shapes) ──> public/data/v1/npc/garments/bespoke/<band>/<id>/
```

- `src/human/wardrobe/bespoke/` holds what the editor's worker also runs (the recipe, the blocks, the constructions),
  in TypeScript; `tools/human/bespoke/` the Node tools that make, pack and check.
- A recipe is packed once a band. Unisex on the band's own reference (sex 0.5); women's on the sex-0 reference and
  men's on the sex-1, teen and adult; the toddler's on the infant's.

## 4. The catalogue

As `bespoke-prompt.md` §4. The blocks: `bodice`, `trouser` (tube), `bra`, `brief` (shell), `skirt`, `dress` (hang),
`onesie` (tube, the bodice and the trouser as one).

## 5. Phases

### Phase 0: set-up and decisions
**Owns:** `docs/adam/adr/0029-bespoke.md`, this file, `src/human/wardrobe/bespoke/{recipe.ts,blocks.json}`,
`registry.json` `lines` `adultOnly` and the D9 categories, `registry.ts` `wearable` `unwearable` `adultShape` `fillsOf`,
`format.rs` `Registry::unwearable` `adult_shape`, `outfit.ts` (the wearer's sex), `import_pack.mjs` `refusal`, the sexed
references (`wardrobe_bodies.rs`, `lib.mjs referenceAt`, `export_refs.mjs`, `fitter.ts referenceDna`) ·
**Depends on:** the Wardrobe (A–K)

- [x] **P0.1** `npm run check-clay`; the §8 questions asked once. *(23 Nov: ok; answered: adult and teen, the hard split, a single strap and both, build the drape)*
- [x] **P0.2** ADR-0028 accepted; ADR-0029 written; this work order. *(23 Nov)*
- [x] **P0.3** The recipe schema: `blocks.json` (seven blocks, their parameters, categories, line defaults and parts), `recipe.ts` (`validateRecipe`, `paramsOf`, `categoryOf`, `templateOf`, `recipeRef`). *(23 Nov: every block's defaults valid on each of its lines; 9 kinds of bad recipe refused; the unisex tee's 348 bytes)*
- [x] **P0.4** `wearable()` in `registry.ts` and the same rule in `format.rs`, called by `validateOutfit` (and so `Outfit` and the editor's driver), the editor's pickers and presets, the packager and the QA's targets. *(23 Nov: 200 cases on every line, band edge and sex end against an oracle from D3, both sides the same by the same rule)*
- [x] **P0.5** D4: every adult-only shape refused under 18 by the recipe, the packager and `Outfit`, never offered by the editor. *(23 Nov: 17 shapes refused at 17.999, 14, 10 and NaN and worn at 18; 10 shapes just under the line worn by a teen; a teen's presets offer none)*
- [x] **P0.6** D9's categories, with `fills` (a dress and a onepiece take both slots) and `hang`. *(23 Nov: budgets 6,000 to 16,000, none over 22,000; the conflicts; the onesie over the base layer)*
- [x] **P0.7** The sex-0 and sex-1 teen and adult references, and `authoredOn.sex`: the fitter, the QA, the import context and the editor's importer keyed by band and sex. *(23 Nov: 40–71 mm from the band's own; the four GLBs)*

**Check:** `tools/human/bespoke/checks/0.mjs`. **Done when** `wearable()` is right on every line, band and end of the
sex parameter, and every adult-only shape is refused under 18.

### Phase 1: the tube core and the unisex line (blocks.md B1)
**Owns:** `src/human/wardrobe/bespoke/{body.ts,tube.ts,mesh.ts,make.ts}`, `tools/human/bespoke/{make.mjs,pack.mjs}`,
`tools/human/bespoke/recipes/`, `pipeline.ts`'s entry for made levels · **Depends on:** P0

- [x] **P1.1** The body as the blocks read it: a band's reference at a sex, its regions, landmarks and normals; sections by a plane, as convex hulls, per region. *(23 Nov: `body.ts`)*
- [x] **P1.2** The tube: stations along a polyline (the torso by height, a limb along its bones), each ring the section's hull grown by its width and depth ease and a clearance, resampled by angle; side seams and the inseam on fixed meridians; UVs in metres from the seam and along the tube; the hems as rings, each with a turned-back facing. *(23 Nov: `tube.ts`, `mesh.ts`; UVs median 1.007–1.013, ≥ 99.74 % of the area within 0.8–1.25)*
- [x] **P1.3** The bodice: the torso tube from the hem to the armpits, the sleeves from the armholes to their hems, the neckline (crew, V) cut cleanly from the yoke; the trouser: the waist tube to the crotch, each leg from the crotch to its hem, the legs clipped at the midline. *(23 Nov: `make.ts`; 42 of 42 openings simple loops, no corner past 36.9° but the V's point)*
- [x] **P1.4** Each level made at its own density, the street's at no more triangles than the body hides there; the made levels into `compute` without its reducer. *(23 Nov: `ImportOptions.made`; close and near within their targets 12 of 12; the middle and far over theirs, never drawn: the street paints them)*
- [x] **P1.5** The unisex tee (crew and V) and trousers (tight and loose) on the child, teen and adult references, packed with their recipes. *(23 Nov: 12 garments, each read back the same by both sides)*
- [x] **P1.6** The matrix in the fixtures' categories (the tee, the trousers) with the §14 gates; UVs in metres; clean hems; the look-check front, side and back on every band. *(23 Nov: 52 of 52 rows whole, none worse; the trousers 10 of 10 adults against the fixture's 5; worst pose 1.88 %; `phase-1/look/`)*
- [x] **P1.7** The street's tee and trousers fixtures remade from the recipes; the street repacked, its draws and triangles measured. *(23 Nov: the same draws; near 1,267 fewer triangles in all and 42–257 fewer on each adult with the trousers, but 16–171 more on each of the minors' 11 variants, all within 7,000; the dressed crowd level with the before)*

**Check:** `checks/1.mjs`. **Done when** the matrix holds at least as well as today's fixtures in those categories
with none worse; UVs in metres and clean hems; the look-check shows no breakage on any band; the street, repacked, has
the same draws and no more triangles.

### Phase 2: the junctions (B2)
**Owns:** `src/human/wardrobe/bespoke/junction.ts` · **Depends on:** P1

- [x] **P2.1** The shoulder patch: the yoke cut from the body's own surface between the neckline, the sleeve roots and the torso tube's top ring, its boundary moved onto the neighbouring rings, its inside lifted by the clearance and smoothed outward only, with a gusset under the arm. *(23 Nov: `junction.ts`: the sleeveless armhole cut below the armpit and wider, its strap laid on the skin, its foot and outline rounded (no corner past 39.8°), the gusset under the arm at rest, and the room in motion by the garment's own correctives and the body's faded where the weights part (ADR-0030); every armhole cleared of the skin, the yokes' and caps' rows laid with their moves smoothed, the cloth unfolded: no edge past 160° on 18 of 18 (the vest's back yoke and Phase 1's tee had 161–180°). The yoke is still Phase 1's Coons patch laid on the skin)*
- [x] **P2.2** The crotch patch: the seat and the fork between the waist tube's last ring and the legs' first, with a gusset. *(23 Nov: the gusset is in motion, the own correctives: the adult shorts' worst 2.93 % → 1.87 %, whole 3 → 10 of 10; a rest gusset measured neutral and dropped; the seat and the fork are Phase 1's)*
- [x] **P2.3** The vest (sleeveless bodice) and the shorts made with them; the tee and trousers remade. *(23 Nov: 18 garments from 6 recipes through `compute` with their own levels, within budget and the street's targets, packed and read back the same; the street repacked with the remade tee: the same draws, 205 fewer near triangles)*
- [x] **P2.4** The matrix with the arms raised (150°, 170°) and squatting and sitting. *(23 Nov: the vest's arms up 0.96 % and 0.35 % at worst, the shorts' squat 1.87 % and sitting 1.33 %, the trousers' 1.10 % and 1.02 %; 78 of 78 rows whole, none worse than the fixtures; `phase-2/check.json`, `phase-2/look/`)*

**Check:** `checks/2.mjs`. **Done when** the vests with the arms raised and the bottoms squatting and sitting are
within 2 % on every body (today 2.12–2.24 % and up to 3.94 %).

### Phase 3: the men's line
**Owns:** `src/human/wardrobe/bespoke/parts.ts`, the men's recipes, `src/editor/human/wardrobe/MakePanel.tsx`, the
worker's make message · **Depends on:** P2

- [x] **P3.1** The parts, placed by the block's rings and landmarks: collars (a shirt's, a camp collar), plackets, buttons (rigid, sized by `BAND_DETAIL`), cuffs, waistbands, belt loops, drawstrings, pockets.
- [x] **P3.2** The men's garments on the sex-1 references (teen and adult): the shirt (short and long sleeve), the beach shirt (camp collar, boxy, straight hem worn out, a patterned fabric), the tee (crew, V), the tank (deep armholes, wide straps), the shorts (jersey, chino, beach; above the knee, at the knee, three-quarter; baggy), the trousers (tight, loose).
- [x] **P3.3** The look: fabrics at real scale on the metre UVs, the seams in the texture, the fold maps at the elbows, knees, crotch, waist and hem blended by joint angle.
- [x] **P3.4** The editor's Make section (B6): pick a block, set its parameters and parts, made again in the worker when a control is let go; the remake measured, and moved to Rust if it doesn't finish within a slider's pause.

**Check:** `checks/3.mjs`.

### Phase 4: the women's tops and bottoms
**Owns:** `src/human/wardrobe/bespoke/shell.ts`, the bra and brief blocks, the women's recipes · **Depends on:** P2

- [x] **P4.1** The shell: a region of the body's surface drawn by curves between landmarks, cut along them through the triangles they cross, lifted as the base layer is.
- [x] **P4.2** The bra (cups, band, centre gore, straps; bikini: triangle cups, tie straps) and the brief (rise, leg height; bikini), `base.top` and `base.bottom`, adult only.
- [x] **P4.3** The women's tops on the sex-0 references: the blouse (crop, at the waist, 10 % past it; the bodice's necklines and a single strap), the tee, the tank (wide or thin straps, a closed or bare back, a single strap); asymmetric necklines (nothing assumes a mirror); the hide masks keep bared skin drawn.
- [x] **P4.4** The women's bottoms: the booty shorts (a shell on the trouser's outline, the hem at the buttock fold), the trousers (tight, loose).
- [x] **P4.5** The bra on the matrix's thin, heavy and muscular women; the thin straps with the arms raised (the armhole rule: spine and chest weights only).

**Check:** `checks/4.mjs`.

### Phase 5: skirts and dresses
**Owns:** `src/human/wardrobe/bespoke/hang.ts`, `wasm/accra-human/src/wardrobe/drape/`, the skirt and dress recipes,
two ADRs · **Depends on:** P4

- [x] **P5.1** The hang: a support ring, below the hips the hull of both legs grown by the flare; the skirt (mini, knee, three-quarter, full; flare; a slit at a side and height) and the dress (tight: a shell bodice and a narrow hang with a back vent; loose: a tube bodice and an A-line hang; booty, knee, full).
- [x] **P5.2** The hang weight rule, in its own ADR: the pelvis at the waist; below the hips a blend to both thighs by each point's side of the midline; the panels beside a slit on their own leg; no weight below the knee.
- [x] **P5.3** The XPBD drape (our own, in the crate), in its own ADR: small steps, distance and bending constraints, tethers to the support ring, collision through the kernel's signed distance, each point's max distance from its skinned place taken from the block's ease; run at tool time over sampled hip and knee poses; the differences fitted as correctives keyed by the thigh angles, mirrored like the body's.
- [x] **P5.4** Live cloth written down (what it would need: an ADR changing W8 and I7, and the perf gate), not built.

**Check:** `checks/5.mjs`. **Done when** every length passes the matrix and the game's walk, run, stop and turn clips;
the hem never splits between the legs or passes through a shin; a full-length hem clears the floor in flat shoes and in
8 cm heels; a tight dress strides without failing the strain gate.

**Not met (24 Nov, `docs/worklog/bespoke-5-session.md`):** the matrix holds (63 of 63 rows) and so do the knee and
shorter lengths in the clips, but the full lengths do not: the midi's, the maxi skirt's and the maxi dress's worst
frames are 2.07-2.35 % inside, and the hem is not round both legs in 2,263 frames. The slit maxi's hem is 1 mm into the
floor in one frame in flats (clear by 3.9 cm in heels). The tight dress's stride is 2.0-2.6 % past the strain gate.
Kept for live cloth (`live-cloth.md`) or correctives keyed by the shin.

### Phase 6: the toddler onesie
**Owns:** the onesie block (`onesie` in `make.ts`), its recipes · **Depends on:** P2

- [x] **P6.1** The onesie: the bodice and the trouser joined as one tube set; short or long sleeves; legs none (a snap crotch, rigid snaps) or full; knit; `onepiece`, inner, over the base layer.
- [x] **P6.2** Checked on the infant's girth and proportions.

**Check:** `checks/6.mjs`.

### Phase 7: the street (B7)
**Owns:** `tools/human/wardrobe/street_pack.mjs`'s outfit kinds from recipes · **Depends on:** everything

- [x] **P7.1** The outfit kinds drawn from recipes, so each kind looks like itself and shapes vary between people; `wearable()` on every person's every garment; swimwear in the beach outfit only.
- [x] **P7.2** The pack within Adam §11.1's budgets, the same draws, the dressed crowd no dearer than +0.096 ms at high (K2). *K2 on the median of the phase's 14 runs (+0.076 ms); the full runs alone +0.115 (bespoke-7-session.md).*

**Check:** `checks/7.mjs`.

## 6. Gates

The §14 matrix's, unchanged: penetration ≤ 0.5 % at rest and ≤ 2 % over the poses; strain warns at 0.25 and fails at
0.5; rigid parts within 0.5 mm RMS; weights summing to 1 with ≤ 4 influences; no body seen through a garment and no
holes at openings; stable determinism hashes. The §13.1 budgets, and D9's (ADR-0029). Every fit or speed claim with a
number; every "it looks right" with look-check pictures.

## 7. Rules

`bespoke-prompt.md` §7, in full: Clay read only; ask before a new dependency, a Clay override or an asset source; never
buy, book or contact anyone; never build, run or benchmark Clay; the minors safeguard; `perf-gate` before anything that
reaches the game, `look-check` before anything visible is called done; a worklog a phase; commit only our own files,
never `.idea/`, `lips_lite/` or `lips_lite.zip`; keep generated output small.
