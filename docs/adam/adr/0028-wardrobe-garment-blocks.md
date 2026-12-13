# ADR-0028: Garment blocks: our own clothing from a few parametric bases, made on the reference bodies and packed as any garment

Status: **accepted** (Kobina, 23 Nov 2026), proposed 22 Nov 2026. His answers to the questions at the end:

1. go ahead with B1 and B2, the core and the junctions;
2. blocks beside the artists' garments, not instead of them;
3. skirts and dresses in this set;
4. the editor's Make section after the men's line.

The work is Bespoke: ADR-0029 records its decisions and `docs/adam/bespoke/PROMPT.md` is its work order. The
proposal, with the blocks' parameters and the work in steps, is `docs/adam/wardrobe/blocks.md`.

Reversible: a block is a source beside the importer, and what it packs is an ordinary garment (a manifest and HGLD).
Taking the blocks out leaves the importer, the fit and the runtime as they are now.

## Context

- **The question (Kobina, 22 Nov):** would our own clothing primitives make other clothing easy to build from them,
  the way the human is built?
- **The street already wears our procedural garments:**
  - 78 of the 117 garments in the street's 34 dressed outfits are the test fixtures (`test_garments.mjs`, task 0.5);
  - every child's and teen's outfit is all fixtures;
  - the fixtures stand in for garments they don't look like: the polo is the buttoned long-sleeved shirt, and the
    suit is that shirt with the trousers and Phase E's test jacket (`phase-j/street.json`).
- **They fit better than the artists' garments:**
  - in the §14 matrix (ADR-0027), 83 of 112 fixture rows hold every gate, against 45 of 80 rows for the artists';
  - the library's QA passes 1 of 25 artist garments;
  - the artists' fails come from being made on another body: two MakeHuman garments bind to helper vertices our base
    dropped.
- **The fixtures fail in known places:**
  - the vests' armholes with the arms raised (2.12–2.24 %);
  - the bottoms' crotch and seat when squatting or sitting (up to 3.94 %);
  - the adult shoes' strain (0.54–1.52 % of the area).
- **What they lack:**
  - no UVs, so no fabrics or prints;
  - hems cut along the body's mesh edges;
  - one look per category;
  - nine kinds in all.
- **No source for small children:** every MakeHuman garment is made on an adult body. The catalogue leaves infant and
  child garments to "our own or graded sources" (ADR-0015).
- **The human is parametric:** one base mesh (hm08), targets moved by controls (ADR-0001), saved as DNA.
- **The term:** "template" is taken by the fit templates (`registry.json`). Tailors call a base pattern a *block*, and
  ADR-0015's research already uses the word ("pattern makers grade separate blocks").

## Decision

### A block per kind of garment, built on each band's reference body

A block is the base garment of one kind. It has parameters that change its shape and parts that attach to it, and it
is built from the reference body's own landmarks:

- **Tubes through the body's sections.** The torso, the sleeves and the legs are each a run of rings between two
  landmarks. Each ring is the body's convex section at that step, grown by the ease. The fixture shoes' toe box is
  already made this way.
- **Ease by each ring's width and depth,** the controls the editor's ring edits already use (ADR-0025).
- **Openings are rings,** named with the registry's names, so hems are smooth and the openings need no detecting.
- **UVs in metres:** one coordinate round each ring and one along the tube, with the seams where real seams are
  (`authoring-guide.md` §11).
- **Each level made at its own density:** fewer rings and fewer points a ring, with no reducer.
- **Junctions as patches:** the shoulder and the crotch, over the body's surface, between the tubes' end rings, with a
  gusset parameter.
- **A closed shell with thickness,** with tint-slot materials (`main`, `trim`).

The first blocks are the bodice, the trouser, footwear, the hat, eyewear and socks. The skirt and the dress come later.
They need categories the registry doesn't have yet, with a skin rule for cloth that hangs between the legs, and that
goes in its own ADR.

### Parts, rigid where small and hard

The parts are collars, a hood, a placket with buttons or a zip, pockets, cuffs, a waistband, belt loops, a drawstring,
laces, a brim and a badge.

- Each is placed by the block's rings and landmarks.
- The small hard ones are rigid groups under the registry's rigid names, sized by band (`BAND_DETAIL`).

### A recipe is the garment's source

A recipe names a block, its bands, parameters, parts, tints and fabric, in a few hundred bytes of JSON. The library
keeps it beside the packed garment, so a fixed block can repack every garment made from it. Block garments are ours
(CC0).

### A source beside the importer, into the same packager

A block makes what the importer makes after detection: the positions, triangles, parts, rigid groups, named openings,
UVs, materials and manifest, at every level. That goes through `import_pack.mjs` `pack`, with Phase H's QA and the §14
gates.

- **Skipped:** the readers, the units and axes, the alignment, the openings' detection and the reduction.
- **Unchanged:**
  - the fit, the binding and the cage;
  - the runtime, the outfit and the ring edits;
  - the tints, the colour zones and the prints;
  - the street pack.
- **No dependency is added, and Clay is not touched.**

### Beside the artists' garments, not instead of them

Blocks are for:

- the street's bulk;
- every minor band;
- variety.

Artists' garments stay for:

- drape (gathers, ruffles, cowls);
- tailoring (a suit jacket's lapels);
- wrapped pieces;
- sculpted shoes;
- hero pieces.

## Alternatives

- **Import only.** The matrix and the QA show the cost of garments made on other bodies, and there is still no source
  for infants and children.
- **The fixtures as they are.** They fit, but have no UVs, ragged hems and one look a kind. A shell pushed out from the
  skin follows the legs, so it can't make a skirt or a loose garment.
- **One garment mesh morphed like the human,** a bodysuit topology with a target for every garment. A sleeve and a
  skirt, or a shoe and a hat, don't share a topology, and a bodysuit's vertices are wasted wherever a garment isn't.
- **Sewing patterns draped by a cloth simulator at tool time,** as fashion CAD does. It gives the best drape, but a
  simulator is a large new piece of work, or Blender, which ADR-0017 keeps outside the product and out of every check.
  It is kept as a possible later step: a drape baked into a skirt's or dress's rest shape.
- **More bought or commissioned models.** They still go through the importer's failures, and each band costs an
  artist's time.

## Consequences

**Gains:**

- **Fit by construction:** the blocks are made on our bodies by our rules.
- **Fabrics and prints work,** on real-scale UVs.
- **Every band from one recipe.**
- **Variety on the street** at no runtime cost: the street stays one mesh a level and one draw a variant.
- **A fault fixed once** is fixed in every garment made from that block.

**Costs:**

- **The look.** Smooth blocks need fabric, fold normal maps at the bends, stitching in the texture and parts, or they
  look like a game's default clothes.
- **The junctions** are the hardest part, and where the fixtures fail now.
- **A block change reaches many garments.** Repacking runs the matrix and the look-check on all of them before anything
  is kept.
- **More code to own:** a block is code, not art.

**Speed:** the fixtures as they are make a band's nine garments in 0.6–1.8 s (plain JavaScript, 22 Nov), about 70 to
200 ms a garment. The editor's Make section needs a block made again within a slider's pause. B1 measures it, and moves
the work into the worker's Rust if needed.

## Checks

The steps B1 to B7 and their checks are in `blocks.md` §7. They use the §14 matrix's own gates, never looser ones, plus
the look-check from the front, the side and the back on every band. The first two:

- **B1:** the remade tee, vest, shirt, shorts and trousers pass at least the 48 of 70 rows those fixtures pass now, with
  no category worse, and have UVs. The street, repacked with them, keeps its draws and gains no triangles.
- **B2:** the vests with the arms raised and the bottoms squatting and sitting are within 2 % on every body.

## Questions for Kobina (answered 23 Nov 2026)

1. Go ahead with B1 and B2: the core and the junctions? **Yes.**
2. Blocks beside the artists' garments, as proposed, or instead of them? **Beside them.**
3. Skirts and dresses in the first set, or later (B5)? **In this set** (ADR-0029: the hang construction, its weight
   rule's ADR and the drape's).
4. The editor's Make section (B6) soon, or tools-only until B3? **After the men's line** (Bespoke phase 3).
