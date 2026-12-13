# Wardrobe Phase 0 session (21 Nov 2026)

The Wardrobe (`docs/adam/wardrobe/PROMPT.md`), Phase 0: recon, scaffold, test garments, ADRs, reference bodies.
It started from Kobina's request to begin the clothing work on Adam.

- **Order of work, at his word:** casual, then office and formal, then traditional. African wear is a category worn
  when called for, never the default look.
- **Downloads.** Kobina approved downloading MakeHuman's free clothing packs and the free Poly Haven and ambientCG
  fabrics. He said he bought his paid Sketchfab models.
- **Clay** was read only. `check-clay` reports no change to it. Its 155 uncommitted files are Clay's own work.
- No dependency was added. Stops at 0.8 for review.

## Built

- **The recon** (`wardrobe/00-recon.md`, 0.1 and 0.2):
  - Clay's clothes code and its default print shares;
  - the reusable geometry (`remesh-core`'s BVH), the readers under Node, the window's reserved mode, the hair API;
  - §5's contract, present and missing. The core exists, so 0.4's stub was not needed.
- **The research** (`wardrobe/research.md`): how MetaHuman, the Sims, Daz, CLO and Marvelous, Second Life and the
  papers fit clothing to any body.
- **The fit probe** (`tools/human/wardrobe/probe_fit.py`, `phase-0.md` §3): four garments bound once and refit to
  ages 1–90.
  - Binding works.
  - An adult garment on a toddler is a scaled adult garment, so a garment needs one source per age band.
- **The crate's `wardrobe` module** (`wasm/accra-human/src/wardrobe/mod.rs`, 0.3):
  - `AgeBand` with W11's half-open bands and their reference ages;
  - `base_layer_required`, with NaN counted as a minor;
  - three wasm exports and 4 tests.
- **The body bake** (`examples/wardrobe_bodies.rs`): 34 bodies, namely the four references, the §14 matrix and two age
  sweeps.
- **The check runner** (`tools/human/wardrobe/check.mjs`, with `lib.mjs`), 0.3: it writes numbers to
  `phase-0/check.json` and pictures from its own z-buffer renderer, and the base layer is drawn on every body.
- **The procedural test garments** (`test_garments.mjs`, 0.5), on each band's body:
  - vest, tee, three-quarter and shirt (buttons sized by band);
  - shorts and trousers;
  - a cap with a rigid brim;
  - glasses with a front and two temples;
  - shoes with a toe box, a sole and a 4 cm heel.
- **The reference bodies as GLB** (`export_refs.mjs`, 0.7): the body, the base layer and 37 landmark empties per band.
- **The authoring guide** (`wardrobe/authoring-guide.md`, 0.7): units and axes, the base layer, clearance by fit,
  openings, seams, rigid parts and the band table, shoes, glasses, hats, real-scale UVs, budgets, deliverables.
- **The ADRs** (0.6):
  - ADR-0015: sources, one source per band, the default look;
  - ADR-0016: our own BVH, CG solver and 3×3 SVD;
  - ADR-0017: the readers and Blender's role.
- **The sources** (`tools/human/sources.py`):
  - `makehuman-clothes-cc0` and `makehuman-clothes-ccby`: 34 packs, 2.4 GB;
  - `polyhaven-fabrics`: 42, 0.66 GB;
  - `ambientcg-fabrics`: 140, 3.9 GB.

  All of them are on the external drive with `.cache/sources/<id>` symlinked, because the internal disk had 16 GiB
  free. Every file's hash is in `sources.json`, and AppleDouble `._*` files are skipped.
- **The catalogue** (`wardrobe/catalogue.md`, `sources/makehuman-clothes.json`, `sources/fabrics.json`):
  - 429 MakeHuman assets sorted by use;
  - the first casual, formal and traditional sets;
  - the never list;
  - Kobina's drive with licence and purchase flags;
  - 182 fabrics with their real sizes;
  - which models test each category.

## Numbers

- **`check.mjs`:** 139/139 checks in 5–8 s.
  - Every garment is closed, with no vertex inside its body.
  - The closest clearance is 2.57 mm, at the adult's glasses. The closest cloth is 2.87 mm, at the infant's tee, shirt
    and three-quarter.
  - The adult shirt is 4,780 vertices with 6 buttons; the infant's has 3.
  - The shoes' ball is 17.0 mm and the heel 40 mm.
- **`cargo test --locked --release`:** 79 tests in the crate, 4 of them the Wardrobe's, all passing; 13 s.
- **`npm run wasm`:** 534.0 KB. The hash is unchanged on a rebuild.
- **The reference GLBs:** 546 KB each, 13,380 body vertices, 1,669 base-layer vertices, and the floor at 0.0000 m.
  Byte-identical on a re-export.
- **The probe** (numpy, not the product): binding 45–277 ms and fitting 22–96 ms a body. The Rust budget is 8 ms.
- **Remesh core:** the CC-BY tee from 29,678 to 6,000 triangles in 49 ms, with a mean deviation of 0.14 mm.

## Decisions

- **One source mesh per age band.** A garment without a band's source does not exist in that band. Detail sizes
  come from a band table (ADR-0015).
- **Bands are half-open:** 2.5 is an infant. PROMPT §5's whole years don't cover continuous DNA ages.
- **The pack page is the licence of record.** `underwear02_cc0.zip` holds 28 CC-BY assets, and 49 `.mhclo` headers
  still say AGPL3.
- **Never used**, whatever the licence: others' characters, slogans, lingerie under 18, and brand logos and trade
  dress.
- **The kernel is ours**, with no crate. `remesh-core`'s BVH lacks radius and k-nearest queries and drops nodes
  silently (ADR-0016).
- **The OBJ parser is ours.** three's OBJLoader un-indexes faces. `readModel` from Clay reads GLB (ADR-0017).
- **Shoe uppers are a lofted toe box.** hm08's toes are separate, with gaps under 1 cm, so a skin offset passes
  between them.

## Problems met

- The files2 mirror ran at 200 KB/s. `files.makehumancommunity.org` was about 6 MB/s, and the download resumed.
- Regenerating `sources.json` dropped the committed `lips-lite-todor-nikolov` entry. It was restored, and its zip's
  hash matches.
- Several test garments had to be fixed before their checks passed:
  - the uppers went between the toes, so they became a toe box;
  - the toe box's lid was left on, so it is now clipped flat;
  - the crotch, armpits and the infant's tee were inside the body, so a push-out was added to the shell;
  - the glasses were inside the infant's cheeks, so the front is now placed from the face's footprint.

## Kobina's answers at 0.8

These are recorded in `phase-0.md` §7, ADR-0015, PROMPT §12, W15, A3, Q3 and G5, the catalogue, and the authoring guide.

- **Prints:** 1 man in 40 and 1 woman in 40, on the Wardrobe's path only. Clay is not edited.
- **The drive's models:** all of them were bought, and all are used. Brand shoes are de-branded later. The 16 empty
  zips are listed for him.
- **The Wardrobe** is a dock tab in the window's bottom-left group.
- **Hats:** the hair inside the crown is hidden, and the hair below the rim is kept and pressed down.
- **The remesh tool's keep-UV mode:** yes. It is in its own session, in `~/WebstormProjects/remesh`. That folder had
  no git, and he chose `git init` with two commits: the tool as it was, then the new mode.
- **`baseLayerRequired(NaN)`:** fixed in Phase A3.
