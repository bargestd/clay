# Garment blocks: our own clothing, made from a few bases

22 Nov 2026. A proposal for Kobina's decision. Nothing here is built yet. The decision record is
[ADR-0028](../adr/0028-wardrobe-garment-blocks.md).

Kobina asked: if we made our own clothing primitives, would that make other clothing easy to build from them, the way
the human is built? The short answer is **yes, for most everyday clothing**. Tailors already work this way: a few base
patterns, called *blocks* (a bodice, a sleeve, a skirt, a trouser), and every style is a change to a block. This
proposal makes the Wardrobe work the same way. It uses "block" because "template" already names the fit templates
(`skinTight`, `fitted`, `regular`, `loose` in `registry.json`).

## 1. Why now: the street already wears our procedural garments

The procedural test garments (`tools/human/wardrobe/test_garments.mjs`, task 0.5) were written so the checks would own
no art. They have become the street's main source of clothing.

- **Most of what the street wears is ours.** The street packs 34 dressed outfits, one for each archetype variant in
  each outfit kind it wears (`phase-j/street.json`). Together they hold 117 garments, and 78 of them are fixtures.
- **Every child's and teen's outfit is all fixtures:** 10 of 10. So are six adult outfits, the office and suit kinds.
- **The fixtures stand in for garments they don't look like:**
  - the "polo" is the long-sleeved, buttoned shirt fixture;
  - the children's "jeans" are the plain trousers;
  - the "suit" is the shirt, the trousers and Phase E's test jacket.
- **They fit better than the artists' garments.** In the §14 matrix (`verification.md`, K1), 83 of 112 fixture rows hold
  every gate, against 45 of 80 rows for the artists' garments. The library's QA passes 1 of 25 artist garments (the
  Sagerfrog glasses); 7 warn and 17 fail.
- **The artists' fails come from where the garments were made:**
  - MakeHuman's are made on MakeHuman's default body, not ours;
  - two bind to helper vertices our base mesh dropped (the oxford sits 24–31 % inside every foot, and the keyhole tank
    is strained on up to 4.44 % of its area);
  - the drive's are too dense (a 191k-triangle hoodie), or made for another body altogether.

  A garment made on our own reference bodies by our own rules has none of these problems.
- **The fixtures' own fails are in a few known places:**
  - the vests' armholes with the arms raised (2.12–2.24 %);
  - the shorts and trousers at the crotch and seat when squatting or sitting (up to 3.94 %);
  - the adult shoes' strain (0.54–1.52 % of their area).

  In a block, a fault is fixed once, and the fix reaches every garment made from that block.
- **What the fixtures lack:**
  - **No UVs**, so no fabric textures or prints.
  - **Ragged hems**, cut along the body's mesh edges, so they zigzag.
  - **One look per category:** a tee is the body's surface pushed out by 5 mm.
  - **Only nine kinds.**

## 2. What a block is

A block is the base garment of one kind, built on each age band's reference body from the body's own landmarks. It
has **parameters**, which change its shape, and **parts**, which attach to it.

- **Built from tubes through the body's sections.** Each tube (the torso, a sleeve, a leg) is a run of rings between two
  landmarks. At each step along the tube, the ring is the body's cross-section there, taken as its convex hull and grown
  by the ease. The fixture shoes' toe box is already made this way. A hull bridges hollows such as the small of the back
  and under the bust, the way cloth does.
- **Ease by ring.** Each ring's width and depth are grown by the parameters. These are the same two controls the editor's
  ring edits already use (Phase I), so a block's ease and a player's ring edit mean the same thing.
- **Clean hems.** An opening is a ring, not a cut along the body's edges, so hems are smooth and lie where the
  parameter puts them.
- **UVs for free.** One coordinate runs round each ring and the other along the tube, both in metres. That is the
  authoring guide's rule (§11: 1 UV unit = 1 metre), so fabrics have the same weave on a baby as on an adult. The UV
  seams sit where real seams are: the side seams and the inside leg.
- **The levels made, not reduced.** Each level is the same block with fewer rings and fewer points a ring, so the
  silhouette holds at every level and the reducer isn't needed.
- **Junctions as patches.** Where a sleeve meets the torso, and where the legs meet at the crotch, a patch over the
  body's own surface joins the tubes' end rings. It has a gusset parameter: extra cloth where a bend must stretch it.
  This is where the fixtures fail today, so it is where most of the work goes.
- **A closed shell with thickness,** as the fixtures are, with named openings and tint-slot materials (`main`, `trim`).

**Parts** are the details a style adds: a collar, a hood, a placket and its buttons, pockets, cuffs, a waistband, belt
loops, a drawstring, laces, a brim, a badge. Each is placed by the block's own rings and landmarks, as the shirt
fixture's buttons are placed down its front now.

- **Small hard parts are rigid groups,** under the registry's rigid names (button, zip, buckle, rivet, brim, badge,
  sole, heel, eyelet, front, temple).
- **Their sizes are graded by band, not by proportion** (`BAND_DETAIL`: a baby's buttons are smaller, but not by the
  body's ratio).
- **Soft parts are cloth,** fitted with the block.

**A recipe** is a garment made from a block. It is a few hundred bytes of JSON, and it is the garment's source, the way
the human's DNA is the body's source:

```json
{ "block": "bodice", "bands": ["child", "teen", "adult"],
  "params": { "neck": "crew", "sleeve": "short", "hem": "hip", "ease": "regular" },
  "parts": [{ "part": "collar", "kind": "polo" }, { "part": "placket", "buttons": 3 }],
  "tints": { "main": "TOP", "trim": "WHITE" }, "fabric": "pique-cotton" }
```

The library keeps the recipe beside the packed garment, so a fixed block can repack every garment made from it.

### Like the human, and where it differs

The human is one base mesh (hm08) with targets that controls move (ADR-0001), saved as DNA. A block works the same
way: a base, controls, and a saved recipe. The differences:

- **No single base for everything.** Every person shares one topology, but a shoe and a shirt can't, so there is a block
  per kind of garment: about eight of them.
- **A block only has to be right on its band's reference body.** The Wardrobe already carries any garment from the
  reference body to every body (the fit, Phase C), through every pose (the skin, Phase D), over the layers under it
  (Phase E) and over the hidden skin (Phase F). It carries a block's garments the same way it carries an import.

## 3. Where blocks sit in the pipeline

A block is a **source**, beside the importer. It makes what the importer makes after its detection step: the
positions, triangles, parts, rigid groups, named openings, UVs, materials and manifest, at every level. That goes into
the importer's packager (`import_pack.mjs` `pack`, with Phase H's QA and the §14 gates), which writes the HGLD as it
does for any garment.

- **Skipped:**
  - the readers;
  - the units and axes;
  - the alignment (the coarse turn and the ICP);
  - the openings' detection, since the block names its own openings with the registry's names;
  - the reduction of the levels.

  These were the importer's most error-prone steps (Phase H).
- **Unchanged:**
  - the fit, the binding and the cage;
  - the runtime, the outfit and the editor's ring edits;
  - the tints, the colour zones and the prints;
  - the street pack.
- **No cost at runtime.** A block's garment costs what any garment of its triangles costs. The street stays one mesh a
  level and one draw a variant, as the people program draws it, and the perf gate is unaffected.
- **No new dependency, and Clay is untouched.** The blocks are our own code in the tools (and later the worker),
  built on what the fixtures and the reference bodies already have.

## 4. The blocks

| Block | Built as | Parameters | Parts | Makes |
| --- | --- | --- | --- | --- |
| **Bodice** (tops) | a torso tube from the neck ring to the hem ring, and two sleeve tubes | neckline (crew, scoop, V, boat; depth, width); sleeve length (none, cap, short, elbow, three-quarter, long); sleeve width and taper; body ease at the chest, waist and hem; hem height (crop to tunic) and shape (straight, shirt-tail, side splits); opening (pullover or front); layer (inner, mid, outer: 5, 10 or 18 mm, as the fixtures) | collars (band, point, polo), hood, placket with buttons or zip, chest and patch pockets, cuffs, ribbing, drawstring | tee, tank, vest, polo, shirt, blouse, sweatshirt, hoodie, jumper, cardigan, a simple jacket, tunic; a smock (fugu) when traditional wear is called for |
| **Trouser** (bottoms) | a waist tube to the crotch, and two leg tubes | rise; leg length (thigh, knee, calf, ankle, full); width at the thigh, knee and hem (skinny to baggy); seat ease; turn-ups | waistband (elastic or belted), belt loops, fly and button, front, back and cargo pockets, drawstring, rivets | jeans, chinos, suit trousers, joggers, cargo pants, leggings, every length of shorts |
| **Footwear** | the fixtures' toe box, sole and heel | upper height (low, mid, high, boot); toe shape (round, square, pointed); sole thickness; heel height (flat, 4 cm, 8 cm, as G3's); fastening (laced, slip-on, strap) | eyelets and laces, straps, buckle, a sole without an upper | sneakers, flats, loafers, ankle boots, sandals, slides, heels |
| **Hat** | the cap fixture's crown | crown height and shape (fitted, slouch, bucket, flat cap); brim (none, peak, all round; width, droop) | brim, band, top button, badge | cap, beanie, bucket hat, flat cap, sun hat, kufi |
| **Eyewear** | the glasses fixture's front and temples, by the eyes' spacing | lens outline (rectangle, round, oval, aviator); rim thickness; bridge | front, temples | glasses and sunglasses |
| **Socks** | a skin-tight tube over the foot and the shin | height (no-show, ankle, crew, knee) | ribbing | socks |
| **Skirt** (later) | a cone from the waist ring to the hem ring, not following the legs | length (mini to maxi); flare (pencil, straight, A-line, full); slit; wrap overlap | waistband, pockets | skirts and wrappers; with a bodice recipe, the kaba and slit when traditional wear is called for |
| **Dress** (later) | the bodice and the skirt, joined at the waist or not | both blocks' parameters | both blocks' parts | shift, shirt dress, A-line dress |

The skirt and the dress need categories the registry doesn't have yet (it has eight: three tops, shorts, trousers, a
hat, eyewear and footwear). A skirt crosses between the legs, so it needs its own skin rule: weights from both thighs,
by how far each point is from the middle. That is its own decision, in its own ADR.

**The order of work** is the catalogue's (ADR-0015): casual, then office and formal, then traditional. Traditional wear
is never the default.

## 5. What blocks make easy, and what stays hard

**Easy:**

- the street's whole casual set in the catalogue (§2): tees, polos, tanks, shirts, sweatshirts, hoodies, jeans, chinos,
  cargo pants and shorts, socks, caps, beanies, bucket hats, sneakers, flats, sandals and glasses;
- office wear without tailoring: shirts, blouses, trousers, plain skirts once the skirt block exists;
- **every age band at once:** a recipe is made on the infant's, child's, teen's and adult's reference bodies. Every
  MakeHuman garment is made on an adult body, and the catalogue leaves infant and child garments to "our own or graded
  sources" (ADR-0015). Blocks are that source;
- **variety on the street:** a different neckline, sleeve, length or fit is a new recipe, not a new model;
- **licences:** every block garment is ours (CC0), with no attribution and nothing to de-brand.

**Hard, and left to artists (the drive's and MakeHuman's garments, kept beside the blocks):**

- **drape and folds:** gathered skirts, ruffles, cowl necks, puffed sleeves;
- **tailoring:** a suit jacket's lapels and its structured shoulder. A collar part can do a simple one, but a good suit
  jacket is still an artist's;
- **wrapped and folded pieces:** a gele, scarves, a kente cloth worn wrapped;
- **sculpted shoes:** a running shoe's sole, a detailed boot;
- **anything worn as a hero piece,** where the look has to be exactly right.

## 6. How they would look

A block's surface is smooth, so its realism comes from:

- **the fabric:** the 182 CC0 fabrics and leathers (`sources/fabrics.json`), at their real tile sizes on the block's
  real-scale UVs;
- **fold maps:** a normal map at each bend (the elbows, the knees, the crotch, the waist and the hem), drawn once per
  block and shared by every garment made from it;
- **seams and stitching:** drawn in the texture along the block's seams, which it knows exactly;
- **edges with thickness** at every hem and opening, as the fixtures have.

The look-check applies to every block and every recipe: drawn from the front, the side and the back on each band
before it is reported.

## 7. The work, in steps

Each step ends with its checks, as the phases did. "The matrix" is §14's, on every body of the band.

| Step | What | Done when |
| --- | --- | --- |
| **B1** The core | tubes through the body's sections, ease by ring, rings as openings, UVs in metres, each level made at its own density, packed through `pack`; the bodice and trouser blocks remake today's tee, vest, shirt, shorts and trousers | the remade five pass the matrix at least as well as those fixtures do now (48 of their 70 rows, and no category worse) and have UVs; the street, repacked with them, has the same draws and no more triangles |
| **B2** The junctions | the shoulder and crotch patches, with the gusset | the vests with the arms raised and the bottoms squatting and sitting are within 2 % on every body: the tops' and bottoms' fails gone from the matrix |
| **B3** Tops and bottoms | the bodice and trouser parameters and parts | the catalogue's casual tops and bottoms, each a recipe on every band, through the matrix and the look-check |
| **B4** Feet, heads, faces | the footwear, hat, eyewear and socks blocks, from the fixtures | sneakers, flats, sandals, slides and boots; cap, beanie, bucket hat, flat cap; three frames; the adult shoes' strain under 0.5 % of their area |
| **B5** Skirts and dresses | the skirt and dress categories (their own ADR), then the two blocks | a skirt and a dress through the matrix and the game's 39 clips |
| **B6** The editor | a Make section in the Wardrobe tab: a block, its parameters and parts, made again in the worker when a control is let go | a recipe made, seen on the body and saved to the library in the editor |
| **B7** The street | the street's outfits drawn from recipes, so each kind looks like itself (a polo with a collar, jeans in denim, a suit with its jacket) and shapes vary between people | the pack within §11.1's budgets, the same draws, and the dressed crowd's cost no more than today's (+0.096 ms at high, K2) |

B1 and B2 are the largest steps, then B3 and B5. B4 builds on fixtures that already exist, and B6 and B7 are smaller.
B1 and B2 are worth doing even if the rest waits: they fix the fails the street's fixtures have today.

**Speed.** The fixtures as they are make all nine garments of a band in 0.6 s on the adult and teen reference bodies,
1.1 s on the child's and 1.8 s on the infant's (Node, plain JavaScript, not yet optimised; measured 22 Nov). That's
between about 70 and 200 ms a garment. B6 needs a block made again within a pause on a slider, so B1 measures it and
moves the work into the worker's Rust if it is slow.

## 8. Risks

- **The look.** Smooth blocks can look like a game's default clothes. The fabrics, fold maps, seams and parts above are
  the answer. The artists' garments stay for what blocks can't do.
- **The junctions.** These are where cloth on a body is hardest, and where the fixtures fail now. B2 is planned for
  them, and its checks are the matrix's own gates, not looser ones.
- **One fix changes many garments.** A change to a block changes every garment made from it. Repacking runs the matrix
  and the look-check on all of them before anything is kept.
- **Skirts and dresses** need a new skin rule (§4). They are kept to B5, with their own ADR, so the rest doesn't wait
  for them.

## 9. Questions for Kobina

1. **Go ahead with B1 and B2?** They're the core and the junctions, and they fix the street fixtures' fails.
2. **Beside the artists' garments, or instead of them?** The recommendation is beside them: blocks for the street's
   bulk and every minor band, and the artists' garments for hero pieces and what blocks can't do.
3. **Skirts and dresses: in the first set or later?** They need their own categories (B5).
4. **The editor's Make section (B6): soon, or tools-only first?** The recommendation is tools-only until B3.
