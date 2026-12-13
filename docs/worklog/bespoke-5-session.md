# Bespoke Phase 5 session (24 Nov 2026)

Phase 5 (P5.1–P5.4) is the hang:
- the skirt (mini, knee, three-quarter, full; flared or straight; a slit at a side) and the dress (tight or loose; a
  mini, at the knee, full; a single strap);
- its weights (ADR-0032), its refit (ADR-0033), and its drape at tool time kept as its own correctives (ADR-0034);
- live cloth written down, not built (P5.4).

Eleven recipes make 19 garments on the sex-0 teen and adult references (the mini skirt, the mini dress and the
one-shoulder dress are adult only by shape). The street draws none of them yet (Phase 7).

**The done-when is not met in full.** Every length passes §14's matrix (63 of 63 rows whole), and the knee and shorter
lengths pass the game's clips. The rest is unmet, with numbers below:
- the full lengths in the walks and runs (the hem not round both legs, the foot through its back panel);
- the slit maxi's hem 1 mm into the floor in one frame;
- the tight dress's strain in a stride.

The phase was stopped there: each change to the drape remakes every hang (5–10 minutes each), and the last rounds did
not converge. What would fix it is cloth that moves with the frame (P5.4's note) or correctives keyed by the shin too.

Three decisions were made in the phase, each in its own ADR for Kobina's review:
- ADR-0032, the hang's weights;
- ADR-0033, the hang's refit;
- ADR-0034, the drape.

No dependency was added, and Clay was only read.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `src/human/wardrobe/bespoke/hang.ts` | P5.1 | **The hang:** rings from a support ring at the waist. Each is the hull of the body's section at its height (the torso, then both legs together), never narrower than the rings above but by a tight cut's `TAPER` (12 cm a metre). Below the hip line each ring is grown by the flare. Seams on four meridians; a slit is a V up one of them (`SLIT_GAP` 3 cm at the hem), its edges and the hem one opening |
| `src/human/wardrobe/bespoke/make.ts` | P5.1 | **The skirt:** a hang from its waistband (a part). **The dress:** the bodice to the waist, its hem ring the hang's first. Its neckline, straps, back and single strap are the bodice's; tight is the bodice's shaped cut over a narrow hang with a back vent, loose is a straight bodice over an A-line. `HANG_FULL`: a full length's hem 5 cm over the ankle (an adult's). `hangSlitOf` and `hangDrapeOf` for the importer. `makeLevels` passes over a sparser spacing that makes no fewer triangles (`PLATEAU`): a hang's rows come down one at a time |
| `src/human/wardrobe/bespoke/look.ts` | P5.1 | A hang's fold regions: the gathers under its waist, and its hem's broader folds |
| `src/human/wardrobe/bespoke/recipe.ts` | P5.1 | A hang's fit template: a tight dress fitted, else regular |
| `wasm/accra-human/src/wardrobe/skin/hang.rs` | P5.2 | ADR-0032's weights. The pelvis at the waist. Below the hips, both thighs by each vertex's side of the midline, the thighs' share growing to all of it by the knee; the lap is fully on the thighs early. A slit's panels go on their own leg. Nothing below the knee |
| `wasm/accra-human/src/wardrobe/fit/refit.rs` | P5.1 | ADR-0033: a hang's refit displacement smoothed over the cloth where it stands off the cage. Every other garment refits to the bit as before |
| `wasm/accra-human/src/wardrobe/drape.rs` | P5.3 | ADR-0034's XPBD drape. Stretch, bending, the two layers, tethers, the max distance from the skinned place, and the body's collision with friction; the cloth rides its skinned place's move between frames |
| `wasm/accra-human/src/wardrobe/mod.rs`, `fit/mod.rs`, `skin/mod.rs` | P5.3 | `drape_step`, `drape_record`, `drape_fit` (ridge least squares over the keys, smoothed); `own_push`'s hem lift; `own_smooth`; `mirrorOwn` for a mirrored hang |
| `src/human/wardrobe/import/pipeline.ts` | P5.3 | `ownCorrectives` for a hang: the drape's sweep to each sampled pose on the band's first figure, the fit, then the push over the sampled poses and the game's clip frames (`MOTION`) on every figure and the reference, the smoothing, the push again, the mirror |
| `tools/human/wardrobe/import_ctx.mjs` | P5.3 | `FIGURES`: the adult's heavy and muscular women, and the teen's heavy and muscular 14-year-olds baked from their DNA (read before the street bake). `MOTION`: Clay's people clips at 12 moments, kept where a leg or the hips move |
| `src/editor/human/wardrobe/importer/worker.ts`, `tools/human/bespoke/lib.mjs` | P5.1 | The hang's slit and drape options passed to `compute` |
| `src/wasm/human/accra_human*` | P5.2, P5.3 | The wasm rebuilt (`npm run wasm`) |
| `tools/human/bespoke/recipes/women-{skirt,dress}-*.json` | P5.1 | Eleven recipes: the mini, A-line, straight, midi, maxi and slit maxi skirts; the fitted (bodycon), knee, mini, maxi and one-shoulder dresses |
| `tools/human/bespoke/checks/5.mjs` | all | The phase's check: `--make` makes, packs and measures one garment a file (several side by side), and without it the checks over every garment |
| `tools/human/bespoke/look.mjs` | all | A hang posed sitting, striding 35° and kicking a calf up behind |
| `docs/adam/adr/0032-hang-weights.md`, `0033-hang-refit.md`, `0034-hang-drape.md` | P5.1–P5.3 | The three decisions |
| `docs/adam/bespoke/live-cloth.md` | P5.4 | What live cloth would need: an ADR changing W8 and I7, a worker or WebGPU solver, capsule colliders, a `Quality` field, its cost measured first. The solver measured at 5.2 ms a frame for the slit maxi's editor level (one thread) |
| `ATTRIBUTION.md` | P5.1 | The 19 garments, and the two new fabrics (book pattern, velour velvet) |

## The check (`docs/adam/bespoke/phase-5/check.json`)

`node tools/human/bespoke/checks/5.mjs`: **15 of 19.**

- **Made and levelled:** 19 garments from 11 recipes, each one piece of cloth; a skirt's waistband is a part, its own
  piece. The editor levels are within budget: the skirts 7,440–9,856 of 10,000, the dresses 12,272–15,028 of 16,000.
  The close and near levels are within the street's targets, 19 of 19. The middle and far levels are reported: the
  skirts' 16 and the dresses' 58–64 against targets of 24–68.
- **The line:** all 19 are `women`, cut on sex 0, and worn by their band's women alone (`wearable()` at sex 0, 0.49,
  0.5 and 1 on the child, teen and adult). The mini skirt, the mini dress and the one-shoulder dress are adult only.
- **Packed:** the QA passed (warn at worst), read back the same by both sides, with `recipe.json` beside each.
- **P5.1:**
  - every hem at its length's height within 1 cm (all 0.0 cm off);
  - the flare grows the hem: the straight and tight ones 0.90–1.02 of the hips' girth, the flared 1.55–1.88;
  - each slit's V is at its top within 0.8 cm, on its side (the maxi's left, the straight skirt's and bodycon's back);
  - the tight dresses are narrow and the loose ones flared.
- **P5.2 (ADR-0032):** no cloth weighted to a shin or a foot. The waist is on the pelvis and the spine (a thigh at
  most 0.23 %). A slit's panels are on their own leg (the other at 0).
- **P5.3 (ADR-0034):** every loose hang draped over 48 poses (2,784 frames, 11–17 s). The tight dresses are not draped
  (§2: their own correctives are the push's alone). 32–34 keys a garment, packed flagged and read back the same.
  Mirrored where the hang is its own mirror; the slit maxi and the one-shoulder keep each side's own.
- **§14's gates:** 63 of 63 rows whole (the teen's 8, the adults' 55; a hang has no fixture). The worst: rest 0.00 %,
  poses 1.40 % (the midi on the thin woman), strain 0.32 % (the mini dress on the heavy woman).
- **Meshes:** 19 of 19 closed and manifold, 53 of 53 openings simple loops. No corner past 45° but a designed one; no
  fold (the sharpest edge 131.7°).
- **The look:** each garment's fabric at its real size (bi-stretch, cotton jersey, crepe georgette and satin, velour,
  book pattern, rough linen, denim, herringbone), its atlas with the waist's and the hem's folds.

### Unmet: the game's clips (Clay's people pack, 8 moments a clip, on every woman of the band)

The gate: no frame of a walk, run, stop or turn past 2 % inside; the hem round both legs in every frame; a full length
over the floor in flats and in 8 cm heels.

| Garment | Teen: worst frame | Adult: worst frame | Frames the hem is not round both legs (teen / adult) |
| --- | --- | --- | --- |
| Fitted dress | 0.66 % | 1.80 % (heavy, runFast) | 0 / 0 |
| Knee dress | 0.43 % | 1.27 % | 0 / 0 |
| Mini dress | – | 1.03 % | – / 0 |
| One-shoulder dress | – | 0.81 % | – / 0 |
| A-line skirt | 0.15 % | 1.28 % | 0 / 0 |
| Straight skirt | 0.15 % | 1.59 % | 0 / 0 |
| Mini skirt | – | 0.76 % | – / 0 |
| Midi skirt | 1.20 % | **2.35 %** (heavy, walkBack) | **4 / 19** |
| Maxi skirt | 1.56 % | **2.07 %** (heavy, walkBack) | **288 / 1,267** |
| Slit maxi | 0.28 % | 0.83 % | **155 / 189** |
| Maxi dress | 1.32 % | **2.07 %** (heavy, walkBack) | **177 / 164** |

- **Linking:** the adult maxi skirt fails in most frames of every walk and run (6 of 8 moments of the plain walk).
  The maxi dress, with the same length and drape, fails in a few. The trailing foot is through the back panel, or the
  panel is between the legs.
- **The floor:** in flats, the slit maxi's hem is 1 mm into it at the heavy woman's `run@0.56`; every other full
  length clears it by 0.8 cm and more. In 8 cm heels, every one clears by 3.9 cm and more.
- **The tight dress's strain** (§14's reader, `strains_at`): the hang past 0.5 on up to 50.06 % of its area in the
  walks' frames (the thin woman, `walkOld@0.81`). The whole dress is past it on 2.0–2.6 % in a 20° stride against the
  gate's 0.5 %; the 35° and 55° strides are reported, at most 23.5 %. The cloth's stretch against its own rest agrees:
  a narrow hang bound to two thighs is pulled between them.

### The look (`docs/adam/bespoke/phase-5/look/`)

Every hang was looked at front, left, back and right, close at the neckline (dresses) or the seat (skirts), on the five
adult women and the teen girl. Each was posed sitting, striding and kicking on the thin and average women and the
teen, at each street level, and in an outfit.

- **At rest:** clean on every body. The hems sit at their lengths, the flares and slits read, and the one-shoulder's
  bare side is clean.
- **Wrong in the posed views:**
  - sitting, every hang's lap is crumpled into facets;
  - a full length's back panel lies behind the chair as a flat sheet on the floor (the maxi skirt, the slit maxi, the
    maxi dress);
  - the knee dress drops a pointed flap between the knees;
  - the mini dress and the one-shoulder stand a flap off the hip;
  - the mini skirt's and the bodycon's hems flare up like ruffles;
  - kicking, the hem is jagged.
- **Wrong at the street levels:** the middle and far levels of the knee dress, the A-line and the one-shoulder show
  skin through the seat (the coarse hang inside the buttocks), and the one-shoulder's coarse levels stand a cape off
  the shoulder. Whether the street draws those levels or paints them is Phase 7's to decide.

## Deviations from the work order

- **The tight dress's bodice is the bodice's shaped tube, not a shell.** The hang hangs from a tube ring (the bodice's
  hem ring is its first), and a shell is laid on the skin as a region, not as rings.
- **The drape lives in `wasm/accra-human/src/wardrobe/drape.rs`**, beside the other wardrobe code, not a `drape/`
  directory.
- **The street's rig (J6) has no correctives**, so the street draws a hang by its weights alone; the correctives are
  the editor's and the close characters' (the full rig).

## Notes

- The wasm was rebuilt at the end: the binary differs from the one the garments were made with, but the only source
  change since was a doc comment in `drape.rs` (one more line, so the panic locations' line numbers moved).
- The teen figures are read before the street bake (`morphedAt` in `import_ctx.mjs`): read after it, the bodies came
  back with the street's narrowed arms.
- The middle and far levels of the dresses are 58–64 triangles against the street's 24, and the skirts' 16 against
  24–30; `PLATEAU` stopped two spacings 20 % apart making the same 32 triangles at the far level.
