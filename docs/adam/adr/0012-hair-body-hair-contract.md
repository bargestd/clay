# ADR-0012: Hair, body hair, the LOD handshake and the body contract

Status: accepted (Phase 8, under the "make the best choices" approval and the standing instruction to chain phases).
20 Nov 2026. Reversible: the hair's head and the contract are pack data made by `tools/human/hair_head.mjs` and
`tools/human/contract.mjs`; the code is `src/human/hair/*`, `src/human/contract.ts` and `src/human/baseLayer.ts`, put
on the editor's stage (`src/editor/human/stage.ts`). New DNA fields: `bodyHair` (by region). Clay is read, never
written: its hair system is imported from `@clay/hair/vendor/*` as it is.

## Context

- PROMPT.md §8: head hair from Kobina's hair system, on any head, with a scalp and face binding surface; a decision on
  how cards follow a head the shader reshapes per person; one melanin hair colour with overrides for every kind of
  hair; an LOD handshake so the hair switches level with the body; body hair by region (density, length, direction)
  on the universal UVs, age-aware, strands at the editor and close levels and baked or nothing beyond.
- Kobina, 20 Nov 2026: use Clay's new high-fidelity hair system and its presets; add a baby's hair; its strand lashes
  are the lashes.
- PROMPT.md §10: the body contract: versioned measurements, landmarks as barycentric points on the universal topology,
  sockets regressed like joints, a garment binding utility (closest triangle, barycentrics, normal offset, collision
  push), hide masks, shoes, and the mandatory base layer under 18 (§2: in the editor and at runtime, never removable,
  no toggle). The Wardrobe (`docs/adam/wardrobe/PROMPT.md` §5) names the regions and landmarks it builds on.

## Decision

### Head hair: Clay's hair system on one head, carried onto every head

- Every style grows once on **the hair's head**: hm08's base mesh fitted to the hair system's reference cranium, with
  its distance field down to the shoulders (`tools/human/hair_head.mjs` → `hair/head.json`, `head.bin`,
  `head_sdf.bin`, `scalp.bin`). The worker (`grow.ts`) runs the hair system headless, as Clay's own bake does: its
  cards at a level, the stand-ins, an afro's body, its strands for short hair and for the face, its scalp map.
- **Bound** (`fit.ts`): everything rooted on the skin and short (short hair's strands, the beard, the moustache, the
  brows, the sideburns, the lashes) is bound once a style to hm08's triangles: a triangle, barycentrics, a height. On
  a character it is grown from the same triangle's point, turned with it. Exact on any head; a lash stays on its lid.
- **Warped**: the cards (long hair, braids, stand-ins) follow a smooth displacement field through anchors spread over
  the head, the neck and the shoulders (a polyharmonic RBF, φ(r) = r with an affine part), sampled on a lattice once
  a bake; their directions turn with the field's Jacobian.
- **Rested** (`restCards`): between its anchors the warp is smooth, not exact. Shoulders broader or higher than the
  base's rose into the hair lying on them: on a slim woman of 20 with long straight hair, 1,490 card vertices were
  more than 1 mm inside the skin, the worst 15 mm, and from behind the hair looked torn at the shoulders. So every
  card vertex within 8 cm of the skin is bound once a grow (in the worker) to its closest base triangle, with its
  height there. At every fit, a vertex the warp left lower over the same triangle on the character is pushed back out
  along its normal to that height, at most 6 mm. It only pushes out, and where the warp is exact (the scalp) nothing
  moves. On the same woman: 133 vertices more than 1 mm in, 11 more than 4 mm (in the neck's crease, where the
  measure, the nearest skin vertex's normal, is itself unsure). It costs the worker ~0.3 s a grow and the fit nothing
  that shows (~50 ms with the warp).
- **How cards follow a head the shader reshapes.** In the editor the drag and the expressions are vertex-stage
  offsets on the skin. Strands read them at their root's corner (the same lists, `EXPR_GLSL`). Each card vertex keeps
  its four nearest anchors and weights (`CardMesh.near`) and takes the drag's slopes from them. **At runtime the
  cards read the same fields the skin reads**: a card vertex's per-person head offset is the weighted offset of its
  four anchors, fetched from the row the skin fetches. Nothing is refitted on the CPU per person. Phase 10 builds that
  street path. The rule is decided here.
- **Presets**: the hair system's own styles, Clay's street slots (`s0`–`s15`), and three of ours for small children
  (`styles.ts`: a newborn's fuzz, a toddler's curls or wisps), as the age's default under four.
- **The skin's paint** (`paint.ts`): the hair system's head material's paint, spliced into the skin. It gives the
  scalp's tone and follicles under and around the hair, a beard's skin between its strands, and the brows drawn hair
  by hair. It is read where the hair grew, so it follows any head as the bound strands do.
  - The beard and the moustache are read from the vertices, not from his scalp map. The map is looked up by direction
    from a centre, and baked by a ray from that centre against the hair's collision field. On hm08 that field fills
    under the jaw and down the neck, so the map held no beard on the chin and a hard-edged panel of it on the jaw's
    side. Each vertex now carries the field's coverage and the hair's length there, and the coverage is smoothed
    twice over the vertex rings: his ragged beard line, sampled some 5 mm apart, came out blotched. The scalp keeps
    the map, which has the finer hairline.
- **Colour**: one melanin colour (eumelanin, pheomelanin's share, greys by age) for the hair; brows, lashes, beard and
  body hair take it unless the DNA gives them their own (`colorFromHair` off). Body hair greys later than the head.
  - By default the colour is the skin's. Fair skin gets fair, warm hair: at melanin 0.1 its redness is about 0.23, as
    his light brown and dark blonde have, where 0.06 had read ash grey. The grey strands' share starts at 33 in fair
    skin and at 44 in the darkest (the onset by ancestry, Tobin & Paus 2001, the skin standing in for it). It is a
    quarter some twenty years on (Panhard et al. 2012: mean cover 27% at 45 to 65) and 0.8 at most. The old rule
    (`smooth(32, 80)·0.85`, for everyone) greyed a dark-skinned woman's braids at 45.
  - **The grey on the cards is two fibres, mixed.** The card shader picks a strand's grey from the atlas's strand
    id. Once a strand is narrower than a pixel the mips have averaged the ids, and the pick is noise: white
    speckle over dark braids. Past a pixel the pick becomes the grey's share. The fibre's shading is far from linear
    in its colour (a base a fifth of the way to grey shaded almost white), so the share mixes the shaded dark and
    grey fibres, not their colours. The second shading runs only where a pixel holds both.

### Body hair

- **Strands**, drawn by the hair system's facial strand material (each part its own curl, lean, width and colour),
  bound to the base mesh's triangles as the face's are: on any body, through the drag and the expressions, turned
  with the skin however the arms hang. One pool of follicles is sampled once at the most hair a region can have
  (10 per cm²). Each follicle has a region, a rank and seeded random numbers; the DNA's density keeps those ranked
  under it, so more hair adds hairs and keeps the ones there.
- **Regions** (chest, abdomen, back, shoulders, upper arms, forearms, legs, hands, feet) are shares at every base
  vertex, from the rig's skin weights and the skin's normal. Since the topology is universal, this is a map on the
  universal UVs. The patterns follow anatomy (a sternal and pectoral chest, the abdomen's trail, the extensor side of
  the forearm). So does the flow (the upper arm's down to the elbow, the forearm's up to it).
- **Defaults by age and sex** (`bodyHairDefault`): a child's vellus alone; the limbs' terminal hair from 11; a man's
  chest from 15 into his thirties, his back and shoulders later; thinning on the limbs in old age. A DNA entry
  replaces its region's default. Body Hair mode (B) edits them.
- **Strands, not shells** at the editor and close levels: a strand is grown on the skin with its own flow and lean;
  shells cannot draw a forearm's hair lying along its bone, and the close level keeps a share of the same hairs. The
  build is 15 ms for a hairy man's 57k strands. Their draw cost could not be measured this phase (the preview's pane
  was hidden: frame times were noise). Phase 10's gate measures it.

### The LOD handshake (`src/human/hair/lod.ts`)

One table maps the body's level to every kind of hair, so no hair is finer than its body or coarser before it:

| Level | Head hair | Lashes, brows | Beard | Body hair |
|---|---|---|---|---|
| Editor | Clay's strands | strands | strands | strands, terminal and vellus |
| Close | Clay's cards, from LOD 0 by the screen | strands | strands | strands, 0.6 of the terminal, no vellus |
| Near | the street's cards in `hairCards`' range, dissolving; the scalp map beyond | the skin's paint | the cards' | none (an overlay only if the gate shows room) |
| Middle | the scalp map | the skin's paint | the skin's paint | none |
| Far | the scalp map | the skin's paint | the skin's paint | none |

The style is grown at every level: the skin's scalp paint comes from it, and it is all that is left of the hair
further out. The brows' and the beard's paint stay to the farthest level. A bearded face at 85 m is still a bearded
face, and the far skin's colour per vertex (ADR-0011) takes them as it takes the scalp's, for nothing. In the editor,
`editor.setLevel(level)` previews a level. Checked: at the editor level, 117k strands on the head, 46k on the face, 57k
on the body. At close: 14.7k card triangles, the face's strands, and 29.5k body strands. At near: 1.5k card triangles,
the face's strands hidden, no body hair. At middle and far: the paint alone. The look-check shows each level from
one place and at its own distance (`phase-8/look-lod.png`).

### The body contract (`src/human/contract.ts`, `contract.json` + `contract.bin`, `CONTRACT_VERSION` 1)

- **Regions**: the Wardrobe's 18 labels, one per base vertex (`contract.bin`), from the rig's weights. The head's
  vertices split into the face (in front of the ears, below the hairline), the scalp, and the nape (the neck's).
- **Landmarks**: the Wardrobe's 37, each a `SurfacePoint` (a base triangle, barycentrics) on the skin. They come from
  the measured places (`measures.json`), the face's landmarks, rings and joints. The joints are looked at from a side
  by a ray to the skin, restricted to the right regions.
- **Sockets** (head, eyes, ears, neck, wrists, every finger's ring, hands' grips, hips, back, feet): **regressed like
  joints**. Each is a weighted mean of base vertices spread round it, with the least-norm weights that give the point
  exactly. Its turn is the rest turn in the bone's frame (`rig.json`'s rule), turned by its triangle's frame from the
  base body to the body.
- **Binding**: `bindToBody` and `placeOnBody`. Closest triangle, barycentrics, an offset in the triangle's frame; the
  collision push repeats until no other triangle is closer. It is the reference utility; the Wardrobe's kernel is Rust
  (W14).
- **Hide masks** (`hiddenFaces`): whole regions or a face bitmask.
- **Shoes** (`shoePose`): the heel's pitch about the ball, the pelvis's lift, the toe's lock, the toes hidden unless
  the toe box is open.
- **Self-check** (run by `tools/human/contract.mjs` every time it writes): on the base body and on a rigidly moved
  copy, the sockets hold to 1 µm with their axes turned right, and the binding round-trips to 1.2 µm. The push leaves
  a point 2 mm out. The base layer is worn under 18 whatever the outfit, and not over. The shoe pose holds.

### The minors safeguard: the built-in base layer (`src/human/baseLayer.ts`)

- Under 18 every character wears a plain knit tank top and shorts, always: `baseLayerRequired(age)` is the only rule,
  the model sets it from the DNA's age at every look (and during an age drag below 18), and there is no toggle
  anywhere. `withBaseLayer(outfit, age)` puts it first in any outfit. No garment replaces it, since no garment's
  cover can be vouched for here: everything else is worn over it.
- Its cover is a field on the base vertices (`contract.bin`). It is drawn from the body's own triangles where the
  field reaches, cut at its 0.5 line, and offset 1.8 mm. It moves with every bake, drag and expression.
- **It never reads as skin, or as anatomy.** At every bake its shape is made over the body (`BaseLayerShape`): the
  hollows are filled, its curvature is limited as a compressive knit's is, and on the front it hangs from what is above
  it rather than wrapping into creases. All moves are along the skin's normal smoothed over some rings, so a small
  protrusion is lowered, not thinned. Inside, the cloth may pass under the skin, because the skin wholly under it is not
  drawn (a hide mask); the drawn skin's vertices keep it outside. Looked at on a girl of 15, a boy of 16 and a child of
  8, from the front, the side, the back and in section.
- At its edge it lies on the skin, as a hem does: what it bridges over a hollow comes down to nothing over the last
  3 cm, and the offset to 0.7 mm over the last 4 mm, with the corners the shader cuts away set so the edge itself is
  0.7 mm off (not on the skin, which would cut it ragged). Before, a strap over the hollow between the chest and the
  shoulder stood up to 9 mm off, and from the side the background showed through under it (27 Nov).
- While a minor's layer is not yet loaded, the stage does not draw the body at all. Thumbnails of minors wait for it.
- No body hair grows under it.

## Consequences

- The hair is Clay's own system, unchanged: a new preset in Clay is a new preset here.
- A pack carries `hair/` (4.9 MB, mostly the head's distance field) and the contract (48 KB).
- The base layer's shape costs 4–40 ms on the main thread per bake in the editor (not per frame). At runtime it is
  baked with the body in the worker: Phase 10.
- The Wardrobe builds on the contract's regions, landmarks, sockets, binding, masks and the base layer's slot.

## Open

- The body hair's draw cost (Phase 10's gate), and a near-level overlay if the gate shows room for one.
- The street path for the cards' per-person head offsets (Phase 10, by the rule above).
- An underarm region for body hair.
- The base layer's hem is the field's 0.5 line, drawn through triangles about 1 cm across: a little stepped up close.
