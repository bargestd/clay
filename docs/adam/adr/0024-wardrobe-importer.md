# ADR-0024: The Wardrobe's importer: our own readers, a garment placed by the file, the ICP and its drop, the settle, levels by collapse, and the binding's blended normals

Status: accepted (Wardrobe Phase H), 21 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible in parts:

- the readers and the pipeline are TypeScript shared by the Node tool and the editor
  (`src/human/wardrobe/import/read.ts`, `pipeline.ts`);
- the heavy steps are the wasm's (`wardrobe/import/reduce.rs`, the fit's modules);
- the one change outside the importer is the binding's normal (§ "The binding" below). It changes every fit, and
  Phases C–G were checked again on it.

## Context

- **PROMPT §10** lists the import steps: read, align, classify and detect, compute every level, the QA try-on, the
  package.
- **ADR-0017** chose Clay's `readModel` for glTF and three's OBJLoader. Two problems surfaced in Phase H:
  - Clay's reader rounds UVs to 16 bits and normals to 8, and stops on things a garment file legitimately has;
  - three's GLTFLoader needs a `self` shim in Node and loads no textures.
- **The drive's garments** come in every unit and frame:
  - inches, centimetres, sizes of 0.002 and 1,000;
  - Z up;
  - turned 90°;
  - packs of several garments laid side by side;
  - textures loose beside an OBJ with no `.mtl` naming them.
- **MakeHuman's community clothes** (CC0 and CC-BY, `.cache/sources/`) come with a `.mhclo`: MakeClothes' binding of
  each vertex to three vertices of hm08, which is our base mesh.
- **The first imports of loose tops failed the fit's strain gate on thin and elderly bodies** (a tank top 2–5 cm off a
  fitted cage: 4.6 % of its area past strainFail on a thin woman). The cause was the binding, not the garment (below).

## Decision

### H1: our own readers

**`read.ts` reads every format itself:**

- **OBJ:** with its `.mtl`. The file's own `v` records are the vertices, polygons are fanned, and UVs are kept per
  corner.
- **glTF 2.0 and GLB:**
  - any accessor type, with strides;
  - the node transforms applied (a mirroring one turns the winding);
  - `KHR_texture_transform` applied;
  - images kept as bytes;
  - Draco, meshopt and sparse accessors refused, with what to do.
- **zip:** fflate's `unzipSync`, the copy three ships (no new dependency). Refused:
  - a member with an absolute path, `..` or a backslash;
  - more than 1 GB unpacked.

  AppleDouble files and `__MACOSX` are skipped. Nothing is written to disk.

The readers also refuse:

- FBX, with "convert it with Blender" (W13);
- a file whose name starts `._` (a macOS sidecar; the drive has one beside every file);
- a model with no triangles. That one used to reach the wasm and panic in the hide step.

**Loose textures:** an OBJ whose materials name no image takes:

- the `.mhmat` beside it (MakeHuman: diffuse, normal map, colour), or
- the images beside it, by name (base colour, normal map, roughness map),

and says so in a warning.

**Packs:**

- `--part` takes a named part.
- `--pick n` takes the n-th of the garments lying apart. A garment is the file's connected pieces grouped where their
  boxes come within 2 % of the whole's size; the garments are counted left to right.
- A file of `model_0.obj … model_N.obj` is joined as one garment, unless `--member` names one.

**Units and frame (prepare):**

- **Unit:** the one that makes the garment's middle extent its regions' on the reference. For eyewear, its widest
  extent against the head's width, because a pair of glasses is narrower than the head is deep.
- **When no unit is within 1.8× of the regions:** an error that suggests the scale.
- **Up:** the file's own frame is kept unless both hold:
  - it sits more than `FRAME_OFF` (3 cm, the median distance) off its regions;
  - another of the 24 frames is clearly nearer: 0.7× the distance, 0.5× for a hat, whose crown covers the scalp
    turned on its side nearly as well.
- **The "wide" rule:** a top or a bottom is wider than deep, as the body is. A frame that turns it deeper than wide
  is no candidate (a pair of shorts scores about as well turned 90°).
- **`--up` and `--yaw`** give the frame outright.
- **Glasses** are never turned: they have their own placement.

**The weld:**

- Vertices within 10 µm are one.
- Degenerate and repeated triangles are dropped.
- New in this phase: a vertex the weld made where pieces only touch is split, one copy per fan of triangles. Examples
  are a button's corner on the shirt it sits on, or two legs meeting at a point. The pieces stay pieces, so a button
  stays a rigid part. Every procedural shirt's buttons touched the shell at a vertex.

### H2: the alignment

- **A MakeHuman garment is placed by its `.mhclo`,** that binding applied to the reference. It is exact by
  construction, and the alignment has nothing to do.
- **The base-bind fallback:** if the `.mhclo` binds to helper vertices our base dropped, the garment is put in
  MakeHuman's own frame (decimetres, lifted by `base.liftM`). It is bound on the base mesh (MakeHuman's default body)
  and fitted to the reference.
- **Every other garment, except footwear:**
  1. The garment's box is centred on its regions' (`alignVertices`):
     - a bottom's are its regions below the waist landmarks plus 6 cm, so a pair of shorts doesn't climb onto the
       torso;
     - eyewear's are the face and scalp.
  2. **A coarse turn:** ±30° in 5° steps about the garment's centre. It is kept when it brings the garment 10 % nearer.
     ICP's nearest points slide round the body's near-cylinder and stalled at 14° of a 20° turn without it.
  3. **The trimmed ICP:** a turn about Y and a move, the best 70 % of pairs, up to 60 rounds. Its target is the body
     pushed out by the garment's own median clearance.
- **The drop:** a top hangs from the shoulders and a hat sits on the crown, but the ICP's target rides a loose garment
  that much high.
  - It is lowered until its support rests ε off the skin. The support is the cloth over upward-facing skin
    (n_y ≥ 0.6) above the armpits; for a hat, above the ear tops. "Rests" means the 3rd-percentile gap.
  - The drop is clamped to ±8 cm.
- **The arms** (tops with sleeves):
  - Each sleeve's end loop gives the sleeve's angle from straight down, against the arm's bone there.
  - Past `ARMS_DEG` (20°), the reference's arms are turned to seat the sleeves, and the garment is bound there and
    fitted back to the rest.
  - The turn is searched from the sleeves' angle to twice it, in 5° steps, for the posed arms nearest the cloth past
    the shoulder tips. A short sleeve held at the shoulder turns about half as much as its arm.
  - At 10° the measure's own error (12° on the procedural three-quarter, whose cuffs are cut by the body's triangles)
    set it off; 20° doesn't.
- **`--align check`** stops with the proposal (the turn, the move, the overlap before and after). This is H2's
  confirmation.
- **Footwear** keeps Phase G's alignment (`footwear.mjs`: the unit, up, the pair, the insole, broken at the ball onto
  the reference's feet), with two changes:
  - A pair whose box, as the file is, holds both feet's heels and toe tips was made on them. It is left as made: its
    own frame, unit, ease and last; its sides and soles are still found. The procedural shoes are such a pair. Through
    the placing they lost their ease, and the young bands' 4 cm heels read upside down: their sole's footprint is
    smaller than their collar's.
  - A piece of its own (a sole, a heel block) goes into the sole group whole or not at all, by the most of its
    vertices. The largest piece is split at the insole as before.

### H3: detection

- **Openings:**
  - The cloth's boundary loops of at least `MIN_LOOP` (8) vertices. A smaller one is a sliver the weld left.
  - For a closed shell, its rims instead: the shell split across folds sharper than 70°, and the open edges of the
    regions with 10 % of its triangles or more.
  - Named by Phase G's landmarks (`wardrobe_openings`).
- **Rigid groups:**
  - small closed pieces;
  - `*_rigid` materials;
  - a hat's brim: its largest piece after the crown, open or given thickness, when over a twentieth of the hat (one
    brim);
  - the shoes' soles;
  - the glasses' front and temples, each piece by where the centre of its bounds lies. A temple made as a bar has as
    many vertices at its hinge, in the front's depth, as at its tip, so a vote by vertices ties.
- **The category** when none is given: the share of the garment nearest each category's regions, with tie-breaks:
  - sleeves past the elbow;
  - legs past the knee;
  - eyewear, which binds to nothing, by its shape: small and flat (under 20 cm across and 8 cm tall).
- **Footwear's heel:**
  - Measured as made (§7.10).
  - A flat whose forefoot sole measures thicker than its heel (an oxford's welt) takes its heel as the ball's, with a
    warning. A heel below the ball was refused by the manifest.

### The settle: cloth that starts deep inside the reference

- Between detection and the levels, the garment is fitted to the reference with the push-out off.
- If its deepest vertex is more than `SETTLE_DEPTH` (5 mm) inside, it is pushed out:
  - up to 4 rounds;
  - each push smoothed over `SETTLE_RADIUS` (3 cm), with the rigid parts moved whole;
  - each round capped at 15 mm, and the whole at 6 cm;
  - until no more than 0.2 % of the vertices move more than a millimetre.
- **Why the threshold:** applied to every garment, the settle hurt the tight ones (the MakeHuman tee went from 0.45 %
  to 0.74 % of its area past strainFail). Uncapped, it moved a hoodie and cargo shorts 50 cm.
- **Footwear isn't settled:** it tore the uppers.
- `--push-out none` leaves the settle out.

### H4–H5: the compute and the levels

- **The editor level** is the cloth, cut to the category's budget when over it. Five levels in all:
  - close: 0.6 of the editor;
  - near, middle and far: what the garment hides at that body level, never below 24 triangles.
- **Every cut is the remesh tool's Keep UVs rules as half-edge collapses** (`import/reduce.rs`, ordered by quadric
  error):
  - every vertex left is one of the file's, at its place, with its own UVs;
  - an opening keeps 8 edges, and a piece 8 triangles;
  - a seam collapses only along itself.

  When the queue runs dry above the target, the level stays there. Over the 36 procedural garments, 51 of the 144
  street levels stop above their targets, the most 148 triangles for a target of 24 (the infant shorts, far). The
  report now carries each level's target and the cut's refusals.
- **Each level's triangles are sorted by material.** The manifest's `lods[].groups` gives the ranges (`first`,
  `count`), one draw each. A new optional field, checked by both manifest readers.
- **Eyewear is placed, not bound** (§7.11): HGLD's `FLAG_PLACED` (1) marks a level with no anchors and only the head
  bone's skin; nothing is hidden. The runtime has to honour the flag (Phase J).
- **Progress events:**
  - prepare, align, detect, settle;
  - then the compute's counted steps: cut, bind, skin, cages, correctives, hide, write, manifest, done.

### The binding: heights along the cage's blended normals

Until now a binding offset was (e1, e2, n) in its anchor triangle's own frame. A cage of flat faces offset by a height
is torn at every edge, by the height times the fold there:

- A vertex's K anchors lie on faces either side of a fold.
- On the authoring body their offsets agree by construction.
- On another body the folds change, and the anchors disagree by the height times that change.
- As the weights pass from one anchor to the next, the disagreement is a shear between neighbouring vertices.

Now the height is along the cage's vertex normals blended at the anchor's point (area-weighted, `CageAt::normal_at`),
and only the in-plane rest is in the triangle's frame. Over a sharp fold of the authoring cage (the blended normal
within 0.3 of the face's), the whole offset stays in the triangle's frame. The HGLD layout is unchanged (the same i16
offsets); their meaning changed, so the runtime must decode the same way. It needs the authoring cage's normals for
`smooth_at`; Phase J carries them.

| The tank top (fitted, 2–5 cm off its cage) on a thin woman | Area past strainFail |
|---|---|
| face normals | 4.6 % |
| face normals, the cage inflated 2 cm | 1.0 % |
| blended normals | 0.7 % |

Tried and reverted, for no gain:

- the in-plane carry by the cage's affine map (it hurt the tee on the elderly);
- the smoothing radius scaled by the height.

### H6–H7: the QA and the package

- **The QA** (`import_qa.mjs`) fits the garment to its band's targets, poses it over Phase D's range, and passes,
  warns or fails by §14's gates. It writes `report.json`, `report.txt` and `qa.png`.
- **The package** (`import_pack.mjs`) writes `garment.json`, a `.hgld` a level, and the textures by their own names.
  It refuses:
  - a garment with no licence (I8);
  - a failed QA, unless forced, and then the report goes beside it;
  - a level either reader can't give back byte for byte (`lod.ts`, `format.rs`).

  The licence line goes once into `ATTRIBUTION.md`, under its own heading.

## The check (`tools/human/wardrobe/checks/h.mjs`, `docs/adam/wardrobe/phase-h/check.json`)

**Passing:**

- H1: the readers, the refusals, the units, the axes, the `.mhclo` placement.
- H2: a tee turned 20° and moved 7 cm comes back within millimetres; `check` stops; a tee made on raised arms is
  seated and fitted back.
- H3: all 36 procedural garments' openings, rigid parts, categories, sides, heels and hinges.
- H4–H5: the levels, the editor's vertices, a textured garment's UVs, the progress events.
- H7: the package and the licence gate.
- The time: a 19k-vertex garment imported within §13.1's 10 s.

**Not passing, recorded as open rather than gated away:**

- **H6, strictly:** 5 of the 9 adult procedural garments pass or warn. The other four fail only on what earlier phases
  left open. The check holds every failure to that:
  - Phase D's deepest bends: the vest with its arms up 150°, the shorts' and trousers' squat;
  - footwear's strain on the elderly, open since Phase C.
- **H8, the artist garments:** most fail the QA, on the same open items plus fit strain on the extremes:
  - loose tops on muscular and elderly bodies;
  - every drive shoe's upper (its push-out on the foot's coarse cage).

  Two packs are refused, both rightly:
  - Cap 5: its pick holds one of two caps that touch, so it is 0.35× its regions in mm and no unit fits. The importer
    asks for `--unit` rather than guess.
  - the sunglasses pack's first pick: it lies flat (11.6 mm tall, 109 × 86 mm across) with 416k vertices, so nothing
    runs back behind its front at the sides ("eyewear: no temples found"). It wants its frame stood up and the remesh
    tool before an import.

  23 of the 25 import and round-trip. Two pass or warn on the QA: the MakeHuman tee and the fishing hat. Each
  garment's status is in `check.json`.

**In all, 28 of 31 checks pass.** The three that don't are H6 strictly, H8's imports (23 of 25) and H8's QA (2 of 25).

## Consequences

- ADR-0017's choice of Clay's `readModel` and three's loaders is replaced for the importer. Clay is still read only.
- The binding's meaning changed, so every garment must be bound again with this code. The runtime (Phase J) decodes it
  the same way and needs the authoring cage's normals.
- Open:
  - the footwear upper's girth and push-out (the drive shoes fail the strain gate by 35–50 %);
  - a QA pose for the heel;
  - Phase D's deepest bends;
  - fit strain on loose tops at the body extremes;
  - splitting packs that `--pick` can't (two caps touching).
