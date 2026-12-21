# Trees session (11 Dec 2026)

Kobina's brief: eleven asks on the trees (docs/research/trees/00-plan.md), then "make the generator our own ... rust
based", then "start all phases till finish". The generator is `wasm/accra-trees` (our own Rust), baked by
`node tools/veg/treebake.mjs` into public/veg/trees.bin, twigs_col.png, twigs_nrm.png, tbark_col.webp, tbark_nrm.webp
and src/veg/trees.gen.ts. Quality.vegTrees (1 on every preset) draws ours; 0 draws the old models.bin (A/B).

## Done

- **Phase 1-2: our trees in the game.** Twig atlas painted in Rust (leaf shapes per species, veins, light through the
  leaf in the normal atlas's B), cards on the tips, mid and far crowns as clumps, barks painted per species and drawn
  through the anti-tiling sampler wrapped round the tube (no seam), wind per limb (`vegLimb`, gusts moving downwind).
- **Branching remade on EZ-Tree's method** (Kobina: "did you learn the branching and forking used in ez tree? cos
  your branches look funny"). The first skeleton was space colonisation into lobes: zig-zag shoots and stubs. Now
  `branch.rs`: a branch is a run of equal sections tapering by level; each section turns by gnarliness
  (more on thin shoots), twists, and bends toward a force; children are stratified along the parent and round it, at
  the level's angle; the terminal shoot goes on as the next level (not for a leader); cut to the crown's ellipsoid.
  Plans per architecture: Fork, Umbrella, Leader, Tiers. Fillet rings at bends, side chains start inside the parent.
  The colonisation code is gone from grow.rs.
- **Phase 3: ten trees.** Each tree species has a second tree, the seed byte's low bit, dealt by 70 m patch
  (src/gen/vegetation.ts vegSecond: an avenue mostly one kind, one in eight the other):
  neem / Indian almond, khaya / ceiba, flamboyant / rain tree, mango / orange, casuarina / masquerade. Five new twig
  painters and five new barks. VEG_MODELS is twelve (the palms keep 5 and 6). The selector (wasm/accra-veg) and the
  shaders' per-tree tables are by slot (species * 2 + tree); the selector's head moved up (counts to 112, numbers from
  160, runs from 192). Knocked-down trees keep their tree (bit 8 of the debris variant, src/game/draw.ts); collision
  heights by slot, the same on every preset.
- **`?vegslot=N`** (look checks only): every tree drawn as one slot. `tools/veg/shots.mjs --extra=vegslot=N`.

## Perf (High, 1920x1080, M3 Pro, uncapped, 4 rounds x 240 frames, tools/veg/prof.mjs)

Machine NOT quiet (load average 26, other sessions): the reference pose drifted 0.8 ms, so the run is not clean.
Vegetation off -> on, ms:

| Pose | 7 models (earlier today, ours) | 12 models (now) | draws off > on now |
|---|---|---|---|
| legon-eye | +2.95 | +5.04 (+3.88 on the closing row) | 296 > 353 |
| airport-res-eye | +1.85 | +3.78 | 344 > 462 |
| labadi-eye | +1.82 | +2.63 | 228 > 295 |
| achimota-eye | +3.96 | +5.85 | 259 > 421 |
| legon-air | +0.45 | +0.13 | 333 > 390 |

Most of the rise is main-thread draw submission (cpu render +5.8 ms at achimota-eye): every model has its own draws
on every rung and in every shadow cascade, so twelve models cost more than seven. Textures 88.7 -> 102 MB. Download:
trees.bin 2.2 MB, twigs 4.0 MB, barks 1.9 MB.
Not measured: a quiet machine, Low/Medium/Ultra, the bench flight.

## Open

- The draw count: far crowns and shadow casters of all trees in one draw (phase 4, with the impostors), so the number
  of species stops costing draws.
- Looks: mid-distance clumps blobbier since the atlas went to 2x2 blocks (clump now one cell); ceiba's leaflets curl
  like ringlets; mango and orange too alike in outline; neem sparse; masquerade reads as a fir (should be a narrower,
  denser column).
- The full look-check ring (25/60/150 m down, 30 m oblique for the bark) not yet shot.
- Phases 4-8: impostors and canopy layer, palms and plantain from the generator, flowers and fruit, breaking, root bases.

## 11 Dec, later: the plant playground, EZ-Tree's setup, photo textures

Kobina: the new palm fronds and all leaves were "toy-ish (even the old crappy ones look better) ... you clearly didn't
check ez-tree for how leaves are set up ... make a play ground for the plants ... great bark and leaves textures and
texture setup which ez tree does very well. adopt them ... cut the cartoon nonsense ... AAA polish". So the painted
atlas (paint.rs) is dropped as the look; trees are judged in a playground first.

- `wasm/accra-trees/src/ez.rs`: EZ-Tree's generator (tree.js, dcf309b) ported to our Rust: its options (flat array,
  OPT_*), its RNG bit for bit (test against node), deciduous/evergreen growth, gnarliness, twist, force, stratified
  children and leaves. Meshing: EZ-Tree's tubes, or our half tube (`half`: branches thinner than it): the trunk a half
  tube of segments/2+1 columns, branches a two-vertex ribbon, turned to the camera about their axis in the vertex
  shader, normal rebuilt round per pixel (a ribbon's interpolated normal passes through zero: the barcode stripes of the
  first try), bark u from the true angle round the axis. Oak: bark 12,006 -> 3,454 tris, the same look.
  `src/web.rs` + crate made cdylib, `npm run wasm -- trees` -> src/wasm/trees (67 kB).
- `tools/veg/plants.html/.ts`: the playground (EZ-Tree's panel: preset, seed, bark, branches per level, leaves; ours:
  half tube, strides, light through, wind; scene; copy options). EZ-Tree's 15 presets copied in
  (tools/veg/plants/presets, MIT); seven Accra presets `accra_*` (mango, almond, rain tree, flamboyant, neem, ceiba,
  broadleaf). Leaves: EZ-Tree's leaf material (alpha 0.5, both sides, rounded normals, its simplex wind) plus light
  through and an edge-on thinning so a side-on card never smears. Shadows: half tubes face the sun in the depth pass;
  the bias scales with the tree (acne on crossed cards otherwise). Shots: `node tools/veg/plantshot.mjs`.
- Textures on Arx 1T (served to the veg server only, /arx, tools/vite.veg.config.ts): Poly Haven CC0 bark scans
  (18) and tree models' trunk/branch/leaf maps, EZ-Tree's barks (ambientCG CC0) and twig photos. Downloader in the
  scratchpad (Poly Haven names the colour map `Diffuse`).
- `tools/veg/twigs.py`: twig cards composed from Poly Haven's photographed leaf sheets (each leaf cut by its own alpha
  island, the sheet's black stalk strokes left out, normals turned with the leaf, a little shade where leaves overlap,
  colour bled under the alpha): mango and almond (whorls), broadleaf, pinnate (jacaranda: for rain tree, flamboyant,
  neem), palmate (pachira: ceiba). -> Arx 1T/trees/textures/twigs.

Open: almond has no tiers (EZ-Tree's children are stratified at random, tiers need whorls); a thin dark rim at a half
tube's edge; the island leaves are yellowish (tint pulls them back); rain tree / flamboyant need flowers on the new
cards; the playground's units are EZ-Tree's (oak ~100 tall): a scale to metres when baking; not in the game yet, so no
perf measured; licence check of the drive's Sketchfab models before any ships.

## 11 Dec, evening: Kobina's six asks on the playground, the mango leaves, LOD counts

He said yes to converting the game's species to the playground's trees, and asked: playground in Clay's style with the
species picker fixed; the flamboyant's leaves pointed wrong; LODs, impostors and billboards viewable; one full tree of
ours ("Eden Tree") against spiderbench; the root base; the game's other trees viewable. Then: how many LODs each, and
the mango leaves are wrong (two pictures of real mango leaves: long, narrow, pointed, pale midrib).

Done:
- **Flamboyant leaves**: tools/veg/twigs.py turned a stalk "on the left" the wrong way (PIL turns anticlockwise): left
  is +90, right -90; the tip leaf given room on the card. The pinnate card's compound leaves now grow out of the stem.
- **Mango leaves**: the mango card is now a photographed twig, the leaf texture of stealth86's Mango Tree (Sketchfab,
  CC BY 4.0, /Volumes/Arx 1T/trees/mango_tree.glb image 3): twigs.py PHOTOS, keyed off its black ground, turned
  about its stalk so it grows up the card, colour bled from the solid leaf only, normals from its shading. Needs a line
  in ATTRIBUTION.md before anything from it ships.
- **Root base** (ez.rs OPT_FLARE .. OPT_ROOT_R, the panel's Root base group): the trunk's foot is a whole tube from a
  little under the ground to where the flare and buttresses die away, widened towards the ground (flare, e-folding
  height) and lobed (count, strength, sharpness: soft swellings to thin buttress fins, which climb as high as they
  stand out); it meets the trunk above at that section's own ring with the half tube's u, so no seam. Surface roots:
  tubes from inside the foot down its flank and out along the ground, sinking slowly, thinning, a little crooked, on
  the lobes when there are as many. Each Accra preset has its own (ceiba: five fins; flamboyant: seven long roots).
- **LODs in Eden Tree** (ez.rs LODS, `grow_ez(opts, lod)`): near (as set), mid (every 2nd ring, 60% of the sides,
  every 3rd leaf at 1.55x, branches under 10% of the trunk's radius dropped), far (every 4th ring, 40%, every 8th leaf
  at 2.4x and single cards, under 22% dropped). Mango: 11,902 / 5,210 / 2,434 triangles.
- **Impostor and billboard** (src/render/treeImpostor.ts): the tree baked from 8 x 8 directions over the upper
  hemisphere (hemi-octahedral) into a 2048 colour (sqrt-encoded) and normal atlas; drawn as one quad facing the camera
  blending the four nearest views, lit by the sun on the baked normals; the billboard is the horizon ring of the same
  atlas on an upright quad. Materials that are baked take IMPOSTOR_PARS / IMPOSTOR_OUT. Open: up close it is blocky
  and greener than the mesh (no self-shadow in the crown); only the far rung uses it in the game, so it will be judged
  there against the mesh.
- **Playground in Clay's style** (tools/veg/PlantsPanel.tsx, plants.css): the physics playgrounds' glass panel with
  Clay's controls; the head holds the tree picker (Clay's searchable Combobox, grouped: Eden Tree Accra, EZ-Tree
  presets, the game today, spiderbench) and the Show switch (As set, LOD near/mid/far, Impostor, Billboard, Line-up,
  By distance), fixed; the groups scroll under them. The half tube's camera is now worked out per instance in the
  shader (CAM_LOCAL), so specimens, fields and bake cameras need no uniform.
- **The game's trees in the playground**: drawn by src/render/vegetation.ts itself (a Vegetation on High's settings
  with vegTrees 1 or 0, one tree through debris(), the way a knocked-down tree is drawn): its near rung, as the game
  draws it, view only.
- **Cost** (tools/veg/plantcost.mjs): N x N fields (?field=N), no shadows, a pixel read back each frame (?sync=1:
  without it the page runs ahead of the GPU and every variant reads 0.1 ms), trees a height and a tenth apart and the
  camera framed by height so each kind fills the screen alike; interleaved rounds. 64 mangos, 1400 x 900, 5 rounds x
  240 frames, M3 Pro, load average 2.7: empty 0.93 ms; Eden near 5.20, mid 4.26, far 2.91, impostor 1.53;
  spiderbench near 2.70; the game's trees today, near, 4.08. A run three minutes before gave the same order with the
  empty frame at 1.66 ms: the machine moves about 0.7 ms between runs, so the per-tree figures are rough.

LOD counts: the game draws both sets on the same four rungs (cards, mid crown, far crown, the ellipsoid impostor).
spiderbench (models.bin) has 7 models; ours today (trees.bin) 12. Eden Tree has three mesh levels and its own impostor
and billboard, and fills the same four rungs when baked.

## 11 Dec, night: the split and the twist on the trunks (Kobina's two shots)

- **Twist**: the foot's rings took their turn from `along_r`, which keeps EZ-Tree's own slerp order (upper to lower,
  needed bit for bit by its child branches); between two sections that swung each ring to and fro. The foot now turns
  each ring from the lower section to the upper, and its top ring is the trunk's own section.
- **Split** (a step on one side of the trunk at the foot's top): the trunk above a foot is a whole tube of few sides
  where it is thicker than the half-tube limit (ash, oak), its outline a polygon up to 1 - cos(pi / sides) inside the
  round, while the foot was round with 32 sides. The foot now has a multiple of the trunk's sides and eases over its
  top third from round to that polygon, its normals to the round ones the trunk is lit by.
- **Half tube up close**: its edges were a quarter turn from the eye's way; up close the eye's grazing lines touch the
  round nearer than that (acos(r / distance)), so a half tube drew narrower than a whole one. Edges now at the grazing
  angle, the angle passed to the fragment as it is (`HALF_OUT(f, s, t)`).
- Light and dark bands seen once on ash, aspen and bush_1 were a shot taken before the bark's textures were in (nine
  reshoots at 1 s and 5 s: none). Mango's bark is now `jolcham_oak_bark_01` (the jacaranda model's trunk image was an
  atlas, near black, streaked).
- Checked: twelve presets from four sides close at the foot, ash and oak in wireframe, mango and ceiba feet, the
  line-ups and an impostor (scratchpad plants/v5). Not checked in the game: the game does not draw ez.rs trees yet.
- Open (Kobina, same evening): the foot as a half tube like the bole; neem's leaves from his three pictures.

## 11 Dec, late: the foot as a half tube, the neem's leaves, sizes, Save

- **The root base is a half tube like the bole** where the trunk is one (the Accra presets, `half` over the trunk's
  radius): `foot_half` in ez.rs lays its columns over the half the camera sees, and the vertex shader puts the lobes
  on in the turned frame (`aBase.x = 2`, `aFoot` = lobe height, its rise, the radius's rise, lobes; sharpness in
  `aBase.w`), with normals from the true surface and the span widened by the lobe so a fin's silhouette shows.
  Bark u follows the outline's length (`footU`), so it runs over the fins. A whole-tube trunk (EZ's presets) keeps
  the whole foot, eased to the trunk's polygon. Shots: scratchpad plants/v6/feet.jpg, fins.jpg.
  Open: a little stretch low on the sharpest fins (ceiba), a bright line on one fin edge at az 270 to check.
- **The neem's leaves** (Kobina: "the neem leaves aren't correct", three pictures of a pinnate leaf): a compound
  leaf made in `tools/veg/twigs.py` (`COMPOUND`, `twig:neem`): three leaflets cut from Poly Haven's
  pachira_aquatica_01 sheet (CC0) by stalk and tip, the upper two thirds kept, narrowed, re-profiled row by row to a
  lance (widest a third up), bent like a sickle to the tip, edges sawn with 22 forward-pointing teeth a side, recoloured
  to the neem's mean green; six subopposite pairs and a tip leaflet on a slightly arched rachis, left-hand ones
  mirrored. Cards made smaller and more of them (size 6.5 -> 4.2, count 9 -> 13): a compound leaf is ~30 cm on a
  ~60 cm trunk, and at 6.5 a leaflet was as wide as the trunk. Near rung 13,538 -> 17,378 tris (leaves 9,600 ->
  13,440). No neem photo on Commons is isolated on a plain ground (checked: Neem leaf photography.jpg, Neem
  leaves.JPG, Neem leaves images.jpg, Neem leaves photography.jpg); a scan would still be better than this composite.
- **Sizes**: each Accra species is now `accra_<species>_{large,medium,small}.json`, as EZ-Tree's own are; the
  old names were the large (renamed; an old name in a URL still opens its large). `tools/veg/plantsizes.py` makes
  medium and small from the large by EZ-Tree's own steps between its sizes (read off its ash/oak/pine/aspen;
  the table is in the file); a preset saved from the playground (`"edited": true`) is never overwritten.
  The panel picks a species, and a Large / Medium / Small toggle shows under it when it has sizes (EZ's ash, oak,
  pine, aspen too; bushes have none). First pass by rule: smalls keep the large's seed, and some come out one-sided
  (mango, almond) - a seed change and Save fixes one.
- **Save** (Kobina: "when a preset is edited, it can be saved. and the config on file updated accordingly"): Save
  changes / Revert in the panel's head, lit when the preset differs from the file; POST /plants-save/<preset> on the
  veg dev server (tools/vite.veg.config.ts, existing presets only, must parse with branch and leaves) writes it.
  On a large, "Remake medium, small" runs plantsizes.py through POST /plants-sizes/<species>. Checked by Playwright:
  edit -> "Save changes" enabled -> saved, file has the new seed and `edited: true` -> Revert -> Remake skipped the
  saved small and rewrote the medium.
- Still not in the game: the game's trees are the 11 Dec bake; the neem card is on the drive
  (/Volumes/Arx 1T/trees/textures/twigs/neem_*.png) for the playground only until the game's species are converted.

## 11 Dec, night: the base at the bole's count; trunk height

- Kobina: "the base and root lobs have a high poly count especially the base trunk it should count like the main
  bole". The foot was 16 rings x up to 64 sides (a half tube of ~28 columns), each root a whole 8-sided tube of 9
  rings: 760 to 2,016 triangles a tree. Now the foot is a half tube of the trunk's own columns and 4 to 6 rings (about
  two a trunk section it covers); its two edge vertices sit at the furthest any lobe reaches on that side (HALF_TUBE in
  plants.ts), so soft lobes still show in the outline, and their shading is per pixel (the lobe's normal at the pixel's
  true angle). Sharp lobes (sharpness 4 and over: the ceiba's buttresses) are wedges of their own (`fins`), two faces a
  fin, 4 triangles a fin a ring, bark over them at a fixed u a column (a u by each ring's width sheared the bark in a
  zigzag), the crest's normal the way out along the fin. Roots are half tubes of 3 across and 6 rings (16 triangles).
  A whole-tube foot (EZ presets) has the trunk's sides, more only for lobes (4 a lobe).
  Bark triangles, before -> after (playground read-out, same page): mango L 4,222 -> 2,646, S 1,996 -> 668; neem L
  3,938 -> 3,178; ceiba L 8,010 -> 6,474 (fins in), S 2,624 -> 1,392; flamboyant L 4,564 -> 2,616; raintree L 4,888
  -> 2,872; almond L 3,116 -> 1,984; broadleaf L 4,058 -> 2,946; oak L 13,062 -> 12,054; ash L 12,808 -> 11,880.
  Looked at: four species' feet from four sides, the ceiba from six, wire (scratchpad plants/v8). A one-pixel light
  rim shows down a fin's crest when the sun is behind it: the far face's sunlit edge seen edge-on (gone with the sun on
  the near side), kept.
- Kobina: "there isn't a way to set tree trunk height. like the height before the branches come". `trunk.clear` in a
  preset (ez.rs OPT_CLEAR, slot 70): the clear trunk in the tree's units along the trunk; the trunk's children start
  there in place of EZ-Tree's start for level 1 (a share of the trunk's length). 0 keeps the start; the panel's Trunk
  height (Tree group) shows the height as it is either way and sets it. plantsizes.py shortens it with the trunk.

## 11 Dec, night: the game's species converted to Eden Tree

- Kobina: "go ahead and convert the game's species". The bake (`node tools/veg/treebake.mjs`) now grows neem,
  Indian almond, ceiba, flamboyant, rain tree and mango from their large presets (`EDEN` in treebake.mjs: species.rs
  index -> preset), flattened by `tools/veg/plantopts.ts` (moved out of plants.ts: one flattening for the playground
  and the bake), scaled to the slot's height (species.rs), and written in the game's own forms by
  `wasm/accra-trees/src/eden.rs`. Khaya, orange, casuarina, masquerade and the palms have no preset and stay on the
  old generator. `--old` bakes everything the old way (the A/B).
- Crowns: a leaf a card, as the playground draws it, was 2,160 to 10,500 near cards a tree (13k to 63k triangles,
  over 16-bit indices for the ceiba) against the old ~300. Reshaped: **a card is a twig** (every leaf of Eden Tree
  grows on a terminal twig): its cell is the photo leaf laid out along a stem as ez.rs lays a twig's leaves (count from
  start, turned round, tilted by the leaf angle, sizes varied, one at the tip; the far side first and darker; the stem
  coded bare twig), `tools/veg/gametwigs.py`; the card spans the twig, sized by the stem's share of the cell, facing out
  of the crown. Near: each twig's card twice, crossed (where the preset crosses leaves), at most 320 twigs; mid and
  far: the old crowns' clumps of the near cards (a clump of two crossed cards a dozen twigs, 18 at least; and 6).
  Leaf triangles near / mid / far: neem 2,880 / 240 / 72, flamboyant 2,016 / 216 / 72, mango 3,936 (fruit in) / 216 /
  72, almond 1,440 / 216 / 72, ceiba 3,156 / 252 / 72, rain tree 2,520 / 216 / 72 (old: 1,560 to 4,584 / 252 to 372 /
  72). A first cut drew mid as a card a twig (720 to 1,578 triangles): I had read the old bake's report's mid and far
  columns as cards, they are triangles; measured +0.7 to +1.7 ms at the tree poses, reshaped.
- Atlas: the cells in the leaf shader's code (R light/shade from luminance, G which green from yellow-green, B a byte
  a leaflet, alpha; normals' slopes from the photo's GL normal map, B the light through); the clump a puff of the leaf
  kept inside its cell. The flowering cell under each twig is still the painted one (flowers on a share of
  flowering trees): no photo flowering twig yet.
- Bark: whole tubes at ez.rs's three levels (the game's bark shader has no half tube), the foot and roots with them
  (roots whole 5-sided where the trunk is whole), each vertex with its limb (ez SkBranch `limb`: the trunk's children
  1..30, its leader 31, carried to all on them) and its tube's tiles round (`wrap`) for the anti-tiling. The scans
  (Poly Haven, CC0) go in the species' tbark layer. The near rung leaves out the leaf-bearing twigs (their stems are
  on the cards) at three quarters of the sides; the far rung keeps the trunk and limbs over 0.35 of its radius, no
  lobes or roots. Bark triangles near / mid / far: neem 4,392 / 2,676 / 216, flamboyant 4,154 / 2,350 / 228, mango
  3,932 / 3,042 / 320, almond 1,590 / 1,488 / 120, ceiba 8,172 / 4,278 / 324, rain tree 4,194 / 2,966 / 284; over the
  six, near 26k against the old 61k, mid 16.8k against 16.5k, far 1.5k against 1.1k. (Every twig a tube made the near
  bark 1.27x the old: +0.5 to +0.9 ms where many near trees stand.)
- Pale bands round the neem's trunk in the game (none in the scan, none in the playground): the bark's u ran from
  -wraps/2 (ez.rs) and the game's bark shader wraps its hex cells' numbers with `%`, undefined in GLSL for a negative
  number. eden.rs moves u up a whole wrap and v up by one (the same bark); gone. Any other tube with negative bark
  coordinates would show the same in that shader.
- First look in the game's own draw (playground ?subject=game:1:<slot>) was much darker than the playground: the shade
  field was built from every leaf (thousands of points against the old ~300 tips) and buried every card. Built from the
  twigs' middles: near exposure means 0.89 to 0.98 against the old crowns' 0.79 to 0.92. What darkness is left is the
  game's leaf shading from its stand palette, as dark as the old trees were in the same view (scratchpad g4/oldnew.jpg).
- Files: twigs_col/nrm are lossless WebP now (the code's bytes exact; the PNGs went from 3.0 + 2.9 to 4.3 + 2.5 MB
  with photos, lossless WebP 1.9 + 2.1), tbark_nrm lossy at 90 (scans: 3.9 -> 0.74 MB). The tree files in all: 10.1 MB
  before, 7.9 after. veg.worker.ts loads the .webp names.
- The external drive gave one "broken data stream" reading a scan (exFAT); a rerun read it. gametwigs.py is plain
  PIL (no numpy here), ~20 s for six species.

## 11 Dec, late: flowering generic trees, Accra's blooms, canopy tops (Kobina's two asks)

Asks: "generic trees with spider bench bark and random leaves and colorful flowers that match spider bench for color
variety" and "fuller branch cover when looking from above ... and still maintain ground level naturalistic look"; then
"plants with yellow, red, white, orange, purple bloom flowers to enhance the naturalness".

- Four flowering generic trees grown by Eden (tools/veg/treebake.mjs GENERIC): gstreet (accra_broadleaf_medium, the
  neem's leaves), gpark (oak_large, the rain tree's), gelm (accra_raintree_large, the flamboyant's), gsmall
  (accra_broadleaf_medium at 7.6 m, the rain tree's; the almond's broad leaves left it with 62 cards). Barks: spiderbench's
  two lighter ones (tbark layers 12 and 13; its dark one, 59 of 255, read black). The atlas is full at twelve species,
  so they borrow their donor's cells.
- A street, park, umbrella or small tree in a tone 4 to 7 (the pipeline's yellow 3.5%, pink 2%, white 2%, red 1.2%
  umbrella only, unchanged) is drawn as slot 16 + its species (src/veg/species.ts vegSlot, accra-veg slot(), the
  vertex shader's vgM, collide.ts). Its leaflets are in bloom on 0.62 of the crown (VEG_FLOWER), the leaves green.
- Blooms (VEG_BLOOM), each tree picking by its seed within its tone, from Accra's own bloomers (Nero et al. 2018,
  Sustainability 10(10) 3417: Millingtonia hortensis the commonest street tree, Gliricidia sepium the commonest park
  tree; Senna siamea, Peltophorum, Cassia spectabilis, Plumeria, Newbouldia in the survey): yellow (Senna, Peltophorum)
  and orange (African tulip tree) in tone 4; pink (Tabebuia rosea), lilac (Gliricidia) and purple (Jacaranda,
  Lagerstroemia, Newbouldia) in 5; white (Millingtonia) and cream (Plumeria) in 6; scarlet and orange-red (flamboyant)
  in 7. Colours set by eye against the species, not sampled from photos.
- Canopy tops (mesh.rs canopy_cards, Quality.vegCanopy: Low 0, Medium/High/Ultra 1): the highest card in each square
  of the crown (a quarter of its radius near, half mid, all of it far) gets a clump card lying nearly level, 1.3 to 1.55
  squares wide, a fifth of a square down into the leaves. Near +17 to 29 cards, mid 45 to 55, far 17 to 19 a tree.
- Playground: ?subject=game:1:<16..19>:<tone 4..7>&field=3 shows a field of one flowering tree, each its own seed.

Perf (High, 1920x1080, M3 Pro, uncapped, tools/veg/prof.mjs, 3 x 240 frames a value, trees off -> on, two rounds of
Eden / Eden without tops / spiderbench interleaved; scratchpad ab6.log):

| pose | Eden frame, trees' cost | without tops | spiderbench |
|---|---|---|---|
| bench | 11.85, +0.15 | 11.76, +0.11 | 11.77, +0.13 |
| street | 11.68, +0.43 | 11.61, +0.40 | 11.59, +0.41 |
| legon-air | 11.89, +0.62 | 11.75, +0.56 | 11.44, +0.22 |
| achimota-air | 14.44, +0.35 | 14.23, +0.17 | 13.82, -0.21 |
| airport-res-low | 18.16, +2.12 | 17.90, +1.94 | 17.51, +1.56 |
| airport-res-eye | 13.57, +2.84 | 13.38, +2.87 | 13.02, +2.58 |
| legon-eye | 12.00, +3.54 | 11.84, +3.45 | 12.14, +3.73 |
| achimota-eye | 13.99, +5.68 | 13.50, +5.29 | 12.70, +4.32 |
| cantonments-eye | 13.00, +1.82 | 12.77, +2.02 | 12.37, +1.57 |

The tops cost 0.1 to 0.5 ms (achimota-eye 0.49). Eden against spiderbench: +1.3 ms at achimota-eye, +0.4 to +0.6 at
airport-res and cantonments, -0.14 at legon-eye. The blooms (a choice a vertex, the red trees on the generic model)
measured the same afterwards (achimota-eye +5.59, airport-res-eye +2.99, legon-eye +3.41, airport-res-low +2.05; another
run). The machine read slower this afternoon than the morning's runs (legon-eye trees off 8.5 against 7.7). Not
measured: Low, Medium, Ultra; other hardware.

Still wrong: from 25 m straight down the tops read as broad flat leaf sheets; eye-level crowns at achimota-eye are
smeared cards, thinner than spiderbench's; the twig picture repeats from above; the pale trunk at legon-road is
probably the ceiba's grey scan (not checked); the species' own flower cells are still painted. Spiderbench's barks
(not cleared, ATTRIBUTION.md) ship in tbark until original ones take layers 12 to 14.

## 11 Dec, night: where the trees' time goes (Kobina: "what techniques can we employ to reduce the timings")

`VEG_PORT=5231 node tools/veg/prof.mjs --q=high --poses=achimota-eye,airport-res-eye --rounds=3 --ablate=...`, M3 Pro,
1920x1080, High, uncapped; then the same at `qset=pixelRatioCap:0.5` (a quarter of the pixels). Trees' cost, and the
ablation (each part taken away after the ones above it):

| part | achimota-eye | airport-res-eye | achimota-eye, quarter pixels |
|---|---|---|---|
| all the trees | +5.80 | +3.05 | +2.40 |
| leaf cards (89 trees) | 3.53 | 1.60 | 0.75 (49 trees) |
| their trunks | 0.67 | 0.73 | 0.13 |
| mid crowns, far trunks (295) | 0.82 | 0.27 | 0.47 |
| far crowns (845) | 0.36 | 0.17 | 0.70 |
| impostors | 0.37 | 0.07 | 0.27 |
| shadow casters (340) | 0.06 | 0.00 | 0.21 |

Read: at achimota-eye about 4.5 ms of the 5.8 scales with pixels and about 1.3 ms does not (a quarter of the pixels
took 5.8 to 2.4). The leaf cards' pixels are most of it: alpha-tested, two-sided, full lighting with a normal map, light
through the leaf and up to three texture reads. On Apple's GPUs a shader that can discard defeats hidden-surface removal,
so every layer of leaves behind the front one is shaded too. Triangles are not the problem, so another mesh level would
buy little. What would: a depth pre-pass for the cards (shade each pixel once), a lighter leaf shader, and Eden's baked
impostors in place of the mid and far crowns. Nothing built yet.

Would another level help? Trees moved down a level by the preset's thresholds (one page a value, A B C A, 3 rounds x
240 frames, High 1920x1080). Trees' cost, ms: achimota-eye / airport-res-eye / legon-eye.
- vegCardPx 110 (as is): 5.79-5.45 / 2.88 / 3.26; again at the end: 5.70-5.51 / 2.92 / 3.42
- vegCardPx 160 (cards: achimota 89 -> 80 trees, airport 76 -> 56): 5.85-5.70 / 2.70 / 3.45 (legon: no tree moved)
- vegCrownPx 20 (mid crowns at airport 273 -> 131): 5.84-5.50 / 2.87 / 3.47
Nothing moved by more than the run's own spread (about 0.3 ms). The time is in the nearest, largest trees, which stay on
the near level whatever the thresholds; a level between near and the impostors would take only trees that cost little.
The baked impostor drops down the list for the same reason; the leaf cards' pixels (pre-pass, lighter shader) stay first.

## 11 Dec, night: the speed-ups and the impostors in the game (Kobina: "do the 5 things you listed ... and add the imposters and billboards")

- **Leaf cards in two passes** (Quality.vegPrepass: High/Ultra 1; src/render/vegetation.ts LeafPass): a mesh a model
  draws the cards' depth first (renderOrder -20, cut-out and the rung's fade, `return` after the alpha test, no
  colour), then the full leaf shader at depthFunc EQUAL with no discard. Both share the vertex code to the letter with
  `invariant gl_Position`. Trees knocked down (debris) keep the one-pass material (no depth of their own drawn first).
  Pictures at three eye poses the same as one pass (differences only wind, clouds, people).
  Measured A B A (High 1920x1080, 3 x 240 frames): trees' cost achimota-eye 5.86 -> 3.61 (5.78 again after), 
  airport-res-eye 2.91 -> 1.76, legon-eye 3.44 -> 2.71, airport-res-low 2.05 -> 1.70, bench 0.13 -> 0.17.
- **Leaf and bark normals by size** (tried as Quality.vegDetail, High 260 px, Ultra 200: the normal-map blocks skipped
  on trees small on screen): measured nothing (achimota-eye 4.27 with it, 3.92 without; the rest within 0.1 ms), so
  taken out again.
- **Baked impostors and billboards** (Quality.vegImpostor: Low 0 the ellipsoid, Medium 1 billboard, High/Ultra 2):
  `tools/veg/impbake.mjs` drives the playground's `bakeGameImpostor` (tools/veg/plants.ts): each of the 16 models as
  debris, the game's own materials made capturable (`capturable` in src/render/treeImpostor.ts: their shader then
  IMPOSTOR_OUT; nothing added to the game's materials), 8 x 8 directions, 48 px cells, the crown as the game draws it
  about 70 px tall, flowers off by share (uVegFlower 0; off by uVegFlowOn the tone would colour the crown). Outputs
  public/veg/timp_col.webp / timp_nrm.webp (16 layers of 384 px; normal alpha 1 leaves 0 wood) and
  src/veg/treeimp.gen.ts (spheres). The far material (one draw a block, as before) takes them under VEG_IMP: the quad
  round the baked sphere facing the camera in the tree's own frame (yaw undone, scale over the baked copy's), four
  cells blended, cover scaled up by the mip (far crowns kept full), leaves tinted by the tree's tone over the baked
  tone, blooms as clumps close and a tint far, normals blended toward the crown's round with the mip (a far pixel
  averages leaves turned every way: light flickered), the tree's own greens far off. Brightness matched to the
  ellipsoid's canopy at legon-air (sRGB mean of the far band 118,137,77 ellipsoid; 108,122,72 impostor). They stand in
  only where the ellipsoid did (under the far crowns): taking the far rung too would need 64 to 96 px cells.
- Impostor cost, found and cut: the first version (four pictures blended, eight reads a pixel, the quad the whole
  sphere) cost +1.3 ms at legon-air and +2.0 at achimota-air over the ellipsoid. One picture a pixel picked by a
  dither (two reads) saved ~0.2; the quad fitted to the tree's upright cylinder ~0.15. A flat colour in its place took
  the whole cost away, and a quarter of the pixels left +0.75: the cost goes with the number of tiny far trees, each
  reading its own corner of the 25 MB atlas, not with their pixels. So Quality.vegImpostorPx (High/Medium 22, Ultra
  16, the line moved by each tree's seed): smaller trees keep the ellipsoid. At 22 px: legon-air +0.2..0.3,
  achimota-air +0.4. Medium's billboard at 22 px: +0.1..0.4 from the air (Medium's frame 4 to 6 ms).
- vegCardPx (raise it, fewer trees on cards): not done; the level-shift run measured it as nothing.

Final, High 1920x1080, M3 Pro, trees' cost (trees on minus trees off), A B A B, 3 x 240 frames each, old =
vegPrepass 0 + vegImpostor 0, new = High's defaults:

| pose | old | new |
|---|---|---|
| achimota-eye | 6.09 / 6.09 | 3.83 / 3.95 |
| airport-res-eye | 3.03 / 3.07 | 1.93 / 1.93 |
| legon-eye | 3.34 / 3.56 | 2.89 / 3.04 |
| airport-res-low | 2.19 / 2.18 | 1.75 / 1.69 |
| legon-air | 0.19 / 0.42 | 0.91 / 0.73 |
| achimota-air | 0.38 / 0.34 | 0.83 / 0.81 |
| bench | 0.05 / 0.12 | 0.00 / 0.21 |

Memory: textures 115.3 -> 139.3 MB (the impostor atlases), models and lists 9.4 -> 11.2 MB (the pre-pass meshes'
lists). Draws +10 to +100 at eye level (each card mesh twice). Look ring (scratchpad, not in git): 25/60/150 m
straight down and a 30 m oblique over Achimota, four obliques from 220 m, far from 500 m, Legon 60/150 m down and
30 m oblique, four eye poses, old against new: the near trees the same; the far band at 22 px mostly the ellipsoid
still, impostors among the larger far trees.

Kobina, 11 Dec: "keep them and add a toggle for it". Debug panel, World: "Far tree impostors" beside Trees
(src/editor/ext/plants/ui.tsx ImpostorsSwitch; Vegetation.impostors / setImpostors flip the far material's uImpOn, live,
nothing compiled; host().veg() added in src/editor/host.ts and src/main.ts). Hidden where the preset has none (Low).
Checked on :5173: off -> impostors false and the button unlit, on -> true and lit; no console errors.
He said :5173 does not show the new trees: it serves this checkout (vite restarted 15:10), High, vegTrees 1, the tree
bake public/veg/trees.bin of 10:44 is newer than every preset saved in the playground (07:23) and than every
generator change committed; the Legon eye view on :5173 is the same row of Eden trees as the measuring page's.

## 11 Dec, evening: coloured twigs and a second picture (Kobina: "so we can make better branches")

- Why his close-up tree in the game was white and stippled: a flowering generic tree (slots 16 to 19) has 62% of its
  cards moved to the old painted flowering-twig cell (leafMaterial, `vMapUv += ...` for lk > 1.5) before the generic
  branch sets vFlower -2, whose per-leaflet test then reads that painted cell's B byte texel by texel. With the share at
  0 the same tree is a proper green crown. Not fixed yet: on hold for the photo flowering twigs below.
- Gathered, CC0, on the drive: Poly Haven flower scans (gazania, ursinia, empodium, stinkkruid, didelta, celandine,
  leipoldtia, periwinkle, sorrel) and ambientCG LeafSet027/028/021/008/007 (ATTRIBUTION.md).
- Kobina's own pictures (`/Volumes/Arx 1T/colored-leaves`): cut into twig cards by `tools/veg/twigs.py` FILES (a real
  cut-out, or a painted checkerboard keyed out by its lack of colour; a PNG Pillow refuses is read through sips).
  Used: red_compound, orange_branch, bougainvillea (not cleared: sources unknown). Not used: the yellow (Magnific
  watermark over its leaves), the variegated (Vecteezy watermark; its file damaged), the Pngtree maple (its file now
  only the top 40% of the picture, though it read whole an hour before), the Dreamstime green-yellow (watermarked
  preview), and the two painted ones.
- Eden Tree's second picture (playground only): `leaves.set2` and `leaves.share2` (plantopts.ts), ?leaf2= and ?share2=,
  "Second picture" and "Its share of the twigs" in Leaves. Each leaf's twig now comes out of the crate (ez.rs Out
  `twig`, web.rs `leaf_twig`); growGeo puts a twig's leaves in the second mesh when a hash of its number and the seed
  falls under the share, so a twig flowers as a whole and the same twigs at every rung (mid, far and the impostor
  carry it). One more draw (the read-out counts it), its own depth material for the shadow. Looked at: whole tree,
  near, inside the crown, from under and from the top, the line-up; bougainvillea at 0.3 and orange at 0.6.
- The game: nothing changed. Its atlas already has a flowering cell under each species' twig and the leaf shader
  already picks it per card (a card is a twig) by the tree's share: a photo flowering twig written there (coded petal
  against leaf, coloured by the tree's bloom tone) would cost no draw, texture or read more.

## 11 Dec, evening: photo flowering twigs in the game (Kobina: "Yes, do it")

- The flowering cell under each Eden species' second twig (paint.rs atlas; the shader moves a share of a flowering
  tree's twig cards onto it, `vFlower` 1) is now a photo, not the painted twig: the species' own first twig
  (gametwigs.py spray) with photo flower heads laid on its outer leaves (gametwigs.py `flowering`), their petals coded G
  0 with their light stretched over the flowers' own range, so the shader paints them in the tree's flowering tone.
  Heads are cut from a twig card by hue (`is_petal`: not a leaf's green, not a dull stem, not a leaf's cream edge).
  treebake.mjs FLOWERS: blue blossom (neem 4 heads, mango 3), hibiscus (flamboyant 6), apple blossom (Indian almond 3),
  orchid (ceiba 3), bougainvillea (rain tree 5). treebake.rs writes `<i>_flower` into the cell and grows both twig
  cells' outlines (octagons) over it.
- The generic flowering trees (slots 16 to 19) flower as the species do, through their donor's flowering twig. The
  per-texel bloom (`vFlower` -2) is gone: it read the painted cell's B byte texel by texel and drew the white sheets and
  speckle Kobina saw close up. Their share went 0.62 -> 0.85 (VEG_FLOWER), as a share of twigs now, not of leaflets.
- Playground: "the game's own" trees get an "In flower" picker (GAME_TONE, each species in its own tone by default;
  `game:1:<slot>:<tone>`), since in tone 0 nothing flowers: Kobina "can't see the new plants updated in the playground".
- New pictures (ATTRIBUTION.md, not cleared): hibiscus, apple blossom, orchid, blue blossom, red leaves cut by
  twigs.py FILES (white backgrounds keyed as the checkerboard). Left out: Vecteezy orange blossom, jacaranda and
  pomegranate (watermarks), the painted flamboyant flower.
- The drive: `twigs/bougainvillea_color.png`, written by twigs.py at ~16:00, read fine in the bake at ~17:20 and failed
  at ~18:30 with "unrecognized data stream" (same bytes three times). The maple and variegated pictures went the same
  way. Re-cut, all twig cards read again. The exFAT drive (USB) seems to damage files some time after they are written.

Perf (High, 1920x1080, M3 Pro, uncapped, tools/veg/prof.mjs, 3 x 240 frames, trees off -> on; bougainvillea heads,
before the per-species heads): the trees' cost before -> after: achimota-eye +4.03 -> +3.94, airport-res-eye +2.00 ->
+1.66, legon-eye +2.76 -> +2.85, cantonments-eye +2.19 -> +1.85: within the runs' noise (0.3 to 0.5 ms). The shader
lost a branch and gained nothing; no draws, textures or reads added. A third run (the old build again) was spoiled by
the machine (trees off 15 ms against 8.3) and is not used. Not measured: Low, Medium, Ultra; other hardware.
- Look (tools/veg/shots.mjs at Legon, ?vegslot&vegtone forcing every tree; 25/60/150 m down, a 30 m oblique, eye
  level, looking up into a crown; sheet in the session's scratchpad): hibiscus heads read as flowers in the
  flamboyant's crown up close, in the tone's colour, with their own shading; neem's blossom reads as white flecks over
  young trees (big for neem's tiny sprays); the ceiba's and mango's flowers hardly show from the ground. Still wrong
  and not from this change: the canopy-top cards read as pale flat sheets from above, and from 150 m the crowns are a
  carpet of like blobs. The forced tone in ?vegtone does not give the colour named (17 with 6 came out orange).
  Impostors are baked green, so no flowers beyond the cards' range.

## 11 Dec, night: the orange on Eden Tree, flowers in the playground

- Kobina, on three orange twig pictures: "these are leaf stalks for oranges. not what you have". The orange (species 8,
  slot 7) was still the old generator's painted twig. Now `accra_orange_large/medium/small` (from the mango's, a short
  trunk and a dense round crown; seed 7181), leaves `twig:orange_leaves`, the fruit card on 0.18 of the twigs as the
  second picture (playground only: the game keeps its mesh fruit, mesh.rs fruits, which the Eden bake draws too).
  treebake.mjs EDEN gets 8; its flowers apple blossom heads in white.
- "I can't see the new flower plants": the Eden presets had no flowers. The bake now also writes each flowering
  species' card for the playground, `twig:<species>_flowering` (gametwigs.py flowering_card: its own leaf card with the
  heads, petals in the game's colour), and the playground shows it on 0.3 of the twigs when a species opens (Flowers →
  In flower; `?flower=0` off), unless the preset has its own second picture (the orange's fruit). Not saved with the
  preset. Heads on thin cards (neem's one leaf) are placed with a looser fit (lay_heads).
- The drive: hibiscus_color.png read fine at ~18:35 and was broken at ~18:55: one 4-byte word (offset 411,656) differs
  from a fresh cut of the same picture, the file's size unchanged. So the exFAT drive (or its FSKit driver) changes
  files after they are written; earlier "bad reads" were likely the same. gametwigs.py reads a card again on a bad
  decode (steady_open), which helps only with passing errors. Re-cut, rebaked.
- The orange's greens in the game are its stand's ("small" street trees' tone table), as the old orange's were: a
  blue-green cast that the photo's own green does not change.
- Perf (High, 1920x1080, M3 Pro, uncapped, prof.mjs 3 x 240 frames, trees off -> on), the orange on Eden and the
  flowering cards: achimota-eye +4.04, airport-res-eye +2.09, legon-eye +2.74, cantonments-eye +1.95 ms (closing
  reference 8.20 -> 8.19: a clean run). The evening's earlier clean runs gave +4.03/+2.00/+2.76/+2.19 (before the
  flowers) and +3.94/+1.66/+2.85/+1.85 (with them): the same within noise. The old build's runs around it were
  disturbed by the machine (trees off 9.1 against 8.2; the last closing reference 17.5 ms) and are not used.
- Kobina again: "I can't see the new flower plants and all the new updates on http://127.0.0.1:5184/tools/veg/plants.html".
  That address opened the mango, whose flowers are tiny yellow sprays, and the In flower switch was far down the panel.
  Now the playground opens on the flamboyant, and Flowers (In flower | Leaves only) sits at the top beside Tree, Size
  and Show (shown for every species with a flowering twig). Checked at his address: flamboyant in red, leaves only,
  rain tree in pink.

## 11 Dec, night: trees of coloured leaves only (Kobina: "where are the pink, white, orange, purple, red yellow only leaves")

He had asked for plants made from his coloured leaves; I had only cut the cards. Now nine Eden trees in the playground,
group "Eden Tree · Coloured leaves" in the Tree list, each large/medium/small (`tools/veg/plants/presets/accra_colour_*`,
built from `accra_broadleaf_large` with their own seeds, `plantsizes.py` for the two smaller sizes; leaves tint white so
the photo's colour shows as it is):

| Tree | Leaf card | From |
|---|---|---|
| Red | `red_leaves` | his red autumn photo |
| Red maple | `red_maple` (new cut) | his Pngtree maple; read whole this time (the drive gave a cut-off copy before) |
| Copper | `red_compound` | his compound-leaf photo |
| Orange | `orange_branch` | his orange autumn photo |
| Bougainvillea | `bougainvillea` | his photo |
| Yellow | `yellow_leaves` | `orange_branch` recoloured, hue 50 (was `red_leaves` recoloured) |
| Pink, purple, white | `pink_leaves`, `purple_leaves`, `white_leaves` | `red_leaves` recoloured |

`tools/veg/twigs.py` RECOLOUR turns a card's hue in HSV and leaves its dull or dark parts (stems, veins) alone. His
yellow, white and green-yellow pictures carry stock watermarks across the leaves (Magnific, Vecteezy, Dreamstime), so
they are not used; his purple is a painting. Shown to him with crops of each watermark.

Seen in the playground (`127.0.0.1:5184`, each tree whole and from under the crown): all nine grow and show their
colour. What is off: the white reads grey-blue in its shade; the purple's shaded leaves go indigo; the yellow reads
yellow-green from afar (its shaded leaves olive); the pink's inside is dark maroon; all nine share the broadleaf's
form. Playground only: nothing of this is in the game, so no perf run.

The server on :5184 has hot reload off and did not see the new preset files until `plants.ts` was touched (the
`import.meta.glob` is fixed when the module is first transformed). New presets: touch `plants.ts`.

### The drive changes files: the cards moved to the Mac's disk (Kobina: "purple, and red maple leaves don't show")

The server sent his browser broken copies of `red_maple_color.png` and `red_leaves_color.png` (4 bytes changed; the
browser drew each card only down to the bad bytes), and it lets the browser keep a copy for an hour. My pane had good
copies cached from earlier, which is why I saw leaves and he did not. The drive is worse than bad reads:

- a CRC check of the 58 cards found 8 damaged, then 14 a few minutes later, a different set each time;
- `red_maple_color.png` read whole, then read broken 20 times running, at a different place;
- `polyhaven/tree_bark_03_diff_2k.jpg` and `_arm_2k.jpg` are now broken JPEGs (the colour shifts from a row down to the
  bottom), every read the same. They were whole at the 19:14 bake: the game's neem bark cell is clean, and the trunks in
  the 19:3x playground shots have no bands. So files on `/Volumes/Arx 1T` (exFAT, macOS's FSKit driver) change after
  they are written, or the driver hands back changed bytes for long stretches.

What changed:
- The twig cards now live in `tools/veg/cards/` (git-ignored, 63 MB): `twigs.py` OUT, `gametwigs.py` CARDS (it reads
  the cards and writes the playground's flowering cards there), and `plants.ts` lists them by `import.meta.glob`
  (`twigs.py` touches `plants.ts` after it writes, since the server's hot reload is off). 57 were copied over
  CRC-checked (read past the cache, `F_NOCACHE`, up to 12 tries); `bougainvillea` would not read whole, so it was cut
  again from his photo; the flowering cards were made again from the local cards (`treebake.mjs --cards`, new: only
  those cards, nothing for the game).
- `plants.ts` reads what it still loads from the drive (barks, Poly Haven leaves) with `cache: 'no-store'` until whole:
  a PNG by its chunks' CRCs, anything else by two reads that agree. That catches bad reads, not a file already changed
  on the drive (a JPEG has no checksum).
- Still broken: the playground's `tree_bark_03` (the neem's and every coloured-leaf tree's bark), banded. Needs a new
  copy from Poly Haven (CC0); asked Kobina. Anything else on the drive may be damaged the same way, and cannot be told
  without an original to compare.

Seen in the pane after a fresh load: the purple and red maple trees with their leaves, served from `tools/veg/cards`,
no console errors; their trunks show the bark's bands.

### His leaf photos brought into the project (Kobina: "bring the leaves files into the project directory")

`/Volumes/Arx 1T/colored-leaves` (226 files, 168 MB: his leaf and flower photos, the orange pictures, the zips and
PSDs) copied to `tools/veg/leaves/`, git-ignored (stock pictures, licences not cleared). The drive's copies are left as
they are. Every file was checked whole as it came over, reading past the Mac's cache:
- 220 at once: PNGs by their chunk CRCs, the rest by two reads that agree.
- 6 big ones never read the same twice (red maple PNG, bougainvillea JPG and PSD, three zips): each read several times
  and kept 64 kB block by block where most reads agree. Then the PNG passes its CRCs, the zips their own (`testzip`), and
  the bougainvillea JPG and PSD are byte for byte the files inside his zip.
- `twigs.py` now reads every photo from `tools/veg/leaves` (COLOURED, and the five flower shots it used to read from
  the drive's root, which are in the folder too). All 16 photo cards and recolours cut again from the copies came out
  byte for byte the same as the CRC-checked cards: every source the tool uses came over whole.

Still on the drive: the Poly Haven scans (leaves and barks, 671 MB), the EZ-Tree barks, ambientCG and the mango GLB.

### The white and yellow trees on his variegated photos (Kobina: "use them and attribute them")

He took the marks off the Vecteezy white-and-green and the Dreamstime 467549372 yellow-and-green branches himself.
Copied into `tools/veg/leaves/` (`*_mark-removed-by-kobina.*`), cut as `twig:white_variegated` and
`twig:yellow_variegated` (`twigs.py` FILES, CUT), and set on `accra_colour_white_*` and `accra_colour_yellow_*` (large,
then `plantsizes.py`). The recoloured `white_leaves` and `yellow_leaves` stay in the leaf list. Attributed in
ATTRIBUTION.md (sites, titles, Dreamstime's id; authors not recorded; licence not cleared). A faint ring of the old
Vecteezy mark is left on one white leaf, seen at full card size only, not on the tree. Seen in the playground after a
fresh load, whole and under the crown, no console errors.

### Yellow and green-and-yellow are two trees; the leaves folder pruned (Kobina: "green and yellow should be different from yellow ... WAGNI")

- `accra_colour_yellow_*` back on `twig:yellow_leaves` (his orange branch turned yellow); the variegated picture is its
  own tree, `accra_colour_green_and_yellow_*` ("Green and Yellow Leaves", seed 7371; PlantsPanel's `nice` keeps "and"
  small). White stays on his white-and-green picture. Both seen in the playground after a fresh load, no errors.
- `tools/veg/leaves` cut to the 14 photos `twigs.py` FILES reads (21 MB, was 228 files, 168 MB): the zips, PSDs, saved
  web page, duplicates and unused pictures removed (their originals are still on the drive). FILES lost the two entries
  nothing used (`variegated`, `yellow_branch`); `red_maple` added to CUT. All 18 photo cards and recolours cut again
  after the pruning came out byte for byte the same.


## 11 Dec, late night: every Eden tree in the game, spiderbench out (Kobina: "now let's get them in the game ... all eden trees as well as the ones from ez tree ... time to remove spiderbench trees from playground and game")

What is in the game now (`public/veg/eden.bin`, `tools/veg/treebake.mjs`):
- Every kind Eden Tree grows: Accra's (neem, Indian almond, ceiba, flamboyant, rain tree, mango, orange, broadleaf), the
  coloured-leaf trees (ten looks), EZ-Tree's presets (ash, aspen, oak, pine, three bushes), and our two palms: 115
  models over 70 geometries, 27 atlas blocks, 8 barks.
- Sizes change height as well as fullness (`tools/veg/plants/kinds.json`, `plantsizes.py`): extra small to extra large,
  e.g. neem 3.4 / 5.3 / 8.5 / 10.6 / 12.7 m, ceiba 5.6 to 20.4 m. The game's height classes still scale each one.
- `src/render/vegetation.ts` rewritten round them: one draw a part and rung for every model (WEBGL_multi_draw, a loop
  of draws where there is none), each instance's model in its scale's whole part, a model table texture (heights,
  crowns, atlas block, bark layer and tint, bloom, fruit, leaf colour, impostor layer, sphere, tint).

Faults found and fixed on the way:
- Five kinds (flamboyant, rain tree, mango, orange, broadleaf) drew their far crowns black: the bake's leaf colours
  (`leafmean.json`) were read from the atlas upside down (its blocks run from the bottom up, the image's rows from the
  top), so their blocks read as empty. The atlas itself was right.
- The canopy-top cards shone as pale plates over the crowns from the air (1.4 times the crown's light under them):
  now shaded as the crown's middle leaves (`vLeaf.x *= 0.45` for kind 4), 1.1 times.
- The twig atlas (4096 x 2048) went up in one call: 60 ms on the main thread while loading. Now three makes its
  storage and its rows go up 4 MB a frame (`STRIP_BYTES`), the mips made once at the end: the longest step 1.06 ms.
- Impostors baked again for Eden Tree (`tools/veg/impbake.mjs`, `window.__impModels`): a layer a kind from its large
  size in its first look, and the two palms: 18 layers, 28 MB on the GPU, 1.8 MB to download.

Removed: spiderbench's models and barks, the old trees (`trees.bin`, `twigs_*`, `tbark_*`), the palms' Sketchfab stems,
`src/veg/models.gen.ts`, `trees.gen.ts`, `tools/veg/bake.mjs`, `palms.mjs`, `palmpatch.mjs`, `trunkpatch.mjs`; the
slot tables in `src/veg/species.ts`; `Quality.vegTrees` and `vegPalm`. The playground's "Game today" and "Spiderbench"
groups are now "In the game · <kind>": each of the game's 115 models drawn by the game's own code (`game:<model>`).
Kept: `leaves_col/nrm.png` and `roofplants.webp` (the hedges and roof plants still use them; still spiderbench's, not
cleared), and `tools/spiderbench` (the people's gait bake reads it).

Perf (tools/veg/prof.mjs, M3 Pro, Chromium uncapped, 4 rounds x 240 frames a pose, the trees off and on interleaved
on one page; before = the old trees measured the same way earlier the same evening):

| High, 1920 x 1080 | trees' cost before | after |
|---|---|---|
| Achimota woods, eye level | +4.14 ms (8.21 -> 12.36) | +4.12 ms (8.18 -> 12.30) |
| the same, again at the end | +3.93 | +4.16 |
| Legon, eye level | +2.75 | +2.81 |
| Airport Residential, eye level | +1.87 | +1.92 |
| Labadi, eye level | +1.80 | +1.44 |
| a street | +0.25 | +0.50 |
| Legon from the air | +0.65 | +0.61 |
| the bench's aerial pose | +0.12 | +0.53 |

- GPU memory (High): textures 139 -> 170 MB (the 4096 x 2048 twig atlas, 45 MB with mips, and its normals), models
  and lists 11 -> 19 MB, chunks 18 -> 19 MB. Worker 1.91 ms a chunk (was 1.01). Triangles in the lists at Achimota
  888 k (were 686 k). Download about 11.0 MB of tree files (was about 12.1; from the files' sizes).
- Achimota at eye level is 12.3 ms on High with or without the change: over the 8.3 ms a frame of 120 Hz, and was
  before. Not made worse; not fixed either.

### The look check found the middle and far crowns wrong; remade as the playground's

The ring (Achimota and Legon: air, far, eye level along the paths, under the crowns, straight down from 25, 60 and 150
m, an oblique from 30 m) showed the woods from the air and from a few hundred metres as a field of pale round discs.
The near trees (leaf cards, within about 90 m and the 60 nearest on High) matched the playground; the rest did not: the
game's middle and far crowns were still the old trees' clumps (a round picture of a dozen twigs, two crossed, one facing
the sky; 18 to 27 a tree mid, 6 far), where the playground's LOD mid and far are leaves.

- `wasm/accra-trees/src/eden.rs`: mid and far are now built as the near crown is (`crown()`): one card on every third
  and every eighth of the near's twigs, larger by the root of the stride, with the canopy tops in their squares as
  before. Neem large: mid 324 -> 564 triangles, far 108 -> 216; the others alike (pine mid 240 -> 180). eden.bin 4624 ->
  4671 kB; nothing else baked changed.

### Game against playground, kind by kind; the pine; the woods past the shadow reach

Each kind shot in the plant playground twice, Eden's own drawing and the game's (`subject=eden:<kind>_large` and
`game:<model>`, Tree view, docs/screens/look/trees-pg/kinds, git-ignored). What differed:

- **The pine was bare in the game**: its twig picture is a long thin stem with a few tufts (EZ's pine twig is a whole
  limb; the bake log said "pine twig outline 9% of the square", every other kind 28 to 56%, its stem share 0.92). A
  card a twig drew a line. `eden.rs crown()`: a kind whose stem share is over 0.8 wears its clump picture (a sprig of its
  own needles) along each twig instead, up to four cards a twig, three times its leaves' mean length across.
- **Every kind is darker inside the crown in the game**: the game's leaf shader takes deep leaves to half their colour
  (`occ`, now the uniform `uVegOcc`, 0.5 as before) where the playground has only the sun's shadow. The aspen goes
  from yellow to brown low down.
- **From the air, a line across the woods** (Legon air_w, air_e): on High only the trees within 140 m of the camera (at
  most 400, Quality.vegShadowR / vegShadowMax) cast shadows, so only they shade themselves; every tree past that was in
  full sun on every leaf and read pale khaki. On Medium no tree casts, so all of them did. The old trees had the same
  line (the "before" shots). The leaves now shade themselves where the tree casts no shadow on itself (`vSelf`, the
  leaf vertex shader): the sun dimmed by how much of the crown lies between the card and the sun (a ray through the
  crown's ellipsoid, `uVegSelf` 2.6), a little more or less a card for the gaps. The worker reports the shadow reach in
  force (it shrinks in a dense wood to fit the cap: `H_SHADOW_R`, VEG_H.shadowR), and the shading comes in over the
  last 15% of it, so the two meet.

Results, 11 Dec 23:00 to 23:30:

- **Pine re-baked** (`node tools/veg/treebake.mjs`): large pine 501 cards (3,006 leaf triangles), mid 234, far 96; from
  326 cards (xsmall) to 628 (xlarge). Only the pine's lines changed in the bake log and in `src/veg/eden.gen.ts` (its
  crown centre and radii); the twig and bark atlases are byte for byte as before; eden.bin 4,671 to 4,850 kB. In the
  game (docs/screens/look/trees-lone-occ50/m108_pine_large.jpg) it is a full cone of needles to the ground, no bare
  limbs.
- **Impostors re-baked** (`VEG_PORT=5231 node tools/veg/impbake.mjs`) for the pine's new crown: of the 18 layers only
  layer 12 (model 108) changed, pixel for pixel; its sphere 8.99 to 9.00 m, centre 7.16 to 7.45 m up.
- **Self-shading strength**: Legon air_w, the woods past the shadow reach (top of the frame), mean colour RGB
  88/98/60 without, 83/93/56 at `uVegSelf` 1.7, 81/91/55 at 2.6, 79/89/54 at 3.6; the near woods inside the reach
  unchanged (48/59/36 in all four), as meant. 2.6 kept: the far crowns show their insides without going muddier than
  the near ones. A `Quality.vegSelfShade` switch (on for all four presets; off leaves the code out of the leaf shaders
  and their program key) so it can be measured on its own.
- **Ring, final build** (docs/screens/look/trees-<site>, 29 views a site): Achimota and Legon shot; Legon's aerials
  against the same views before the self-shading (trees-legon-crowns): the far woods now darker inside the crowns, the
  band at the shadow reach softer; canopy-top cards still read as pale discs from straight above (open). The airport
  set went black from far_se on (23:25) and all of Labadi with it, and on the second try Labadi from air_s on: both
  times the Claude app's GPU process crashed (new ones at 23:29 and 00:00, `--gpu-recent-crash-count=1`) during
  memory pressure (the kernel killing idle processes, 96 times in 12 minutes); the scene buffer then read exact zeros
  (not NaN) with the sky, ground and buildings black and only the impostors and the WebGPU sea drawn. Each site shot
  again on a fresh page came out whole (airport 29, Labadi 23 views, none dark). Not the trees' doing as far as can be
  told: the same views on a fresh page are clean.

Perf, the night's final (scratchpad ab_final.sh: `VEG_PORT=5231 node tools/veg/prof.mjs --q=<preset> --rounds=3
--poses=achimota-eye,legon-eye,airport-res-eye,legon-air,air`, one page load a run, the new eden.bin and the old (clump
crowns, before tonight) swapped in as new, old, new, old, then the new with `qset=vegSelfShade:0`; M3 Pro, Chromium
uncapped, 1920x1080, load average 2 to 3). The trees' cost is the frame with them less the frame without, interleaved
in the page; the frame without trees moved by up to 1.3 ms between page loads, so only these differences are compared:

| pose | High, old | High, new | Medium, old | Medium, new |
|---|---|---|---|---|
| achimota-eye (under the wood) | 4.30 | 4.53 (+0.23) | 1.51 | 2.42 (+0.91) |
| legon-eye | 2.94 | 3.02 (+0.08) | 1.23 | 1.32 (+0.09) |
| airport-res-eye | 2.00 | 2.06 (+0.06) | 1.32 | 1.49 (+0.17) |
| legon-air (the wood from 150 m) | 0.76 | 0.98 (+0.22) | 0.18 | 0.74 (+0.56) |
| air (the city from high up) | 0.32 | 0.31 | 0.08 | 0.07 |

- The new crowns' cost is the middle and far rungs: Medium draws no near cards, so it shows most; its tree list went
  from 166 to 238 thousand triangles at achimota-eye, 91 to 129 thousand at legon-air (same 178 mid and 570 far
  trees). Medium's whole frame there is 5.1 ms (gate 6.5 / 8.3). Worker 0.85 to 0.93 ms a chunk on Medium, 1.7 to 2.2
  on High, the same for both bins; GPU textures 169.7 MB High, 61.4 MB Medium, the same.
- The self-shading (on less off, one run off): High +0.12, +0.47, +0.04, -0.09, -0.22; Medium +0.03, +0.02, +0.09,
  +0.28, +0.01. Within the noise of one run (about 0.3 ms) except perhaps legon-eye on High.
- High's frame at achimota-eye is 12.8 to 14.0 ms with trees and 8.1 to 9.3 without: over the 8.3 ms of 120 Hz either
  way, as it was before tonight (old crowns 12.4 to 13.8). The trees are 4.3 to 4.5 ms of it.

Late fixes, 12 Dec 00:10:

- **A floor on the self-shading**: `0.3 + 0.7 * exp(...)`, a leaf never below 0.3 of the sun (a crown has gaps). And it
  waits for the sun: `dot(uVegSunDir, uVegSunDir) > 0.5`, so a page that never sets it (the plant playground) does
  not normalise a zero vector (NaN on this GPU). Legon air_w, far woods RGB: off 88.6/98.0/59.8, on (2.6, floored)
  83.2/93.1/56.5, 3.6 82.1/92.1/55.9, 5 81.2/91.3/55.4; near woods 47 to 48 in all. Kept at 2.6.
- **What it does not do**: the line across the woods is softer, not gone (docs/screens/look/trees-legon-floor). The
  near woods are dark mostly from the shadows the trees cast on the ground and on each other, which no shading of a
  crown by itself gives; the far woods stay paler. A cheap stand-in for those (a dark blob under each far tree, or the
  far trees' shadows in a coarse map) is the next step if he wants the line gone.
- **The playground's "game" subject does not run the self-shading** (it never sets the sun direction), so what it
  shows is the game's leaf shading alone. Its pine there is pale above and near black below with a hard line between
  (trees-pg/pine/p-1.jpg, floor.jpg, the same with and without the floor): that is the canopy-top cards (lit from
  above) against the twig cards' back faces and `occ` (0.5), not tonight's change. Open, with the darker-inside item.
- Medium's lone trees (trees-lone-med-*): drawn by their middle crowns (no cards on Medium), the pine a few sprigs on
  its stem; the first set after the page load came out wrong (the pine's camera not placed, the mango not drawn, the
  oak thinner; cause not looked into), so only the second set counts. The self-shading changes little there (the neem: 2.5% of pixels by more than 30).
- The perf above was taken before the floor and the sun check (two more operations a card corner, one branch on a
  uniform); not measured again.

## 12 Dec, early: the forest in the playground, leaves at 76° (Kobina: "let's make is possible to instance (adding a toggle for baked+not baked trees) 1.5m trees of different species and sizes. implementing the live LOD switching as in the game for me to see", "add a random toggle to the playground forest", "change the default leaves angle to 76deg"; "polish this in the playground then we transfer")

- **Leaves' angle 76°** in all 113 presets (`tools/veg/plants/presets/*.json`, `leaves.angle`; it was 10 to 55, most 40). In the
  playground only: `public/veg/eden.bin` is not baked again until the transfer, so the game and the "baked" forest still
  have the old angles. Neem, oak, pine and flamboyant shot at 76° (scratchpad forest/angle-sheet.jpg): whole, the pine's
  sprigs standing out further.
- **The forest** (`tools/veg/forest.ts`; the playground's Tree list, "Forest"; `?subject=forest&trees=N&baked=0&random=0&stream=1&fview=walk|canopy|air|edge|high`):
  up to 1.5 million trees on flat ground, a kind (one of the 16), then one of its looks at one of its sizes, from each
  tree's number; 1 in 8 of a flowering kind in flower. The palms are left out (not grown from presets, so the forest
  grown here could not have them). 500 m chunks of 4,096 plants (64 x 64, 7.8 m apart), the chunk builder's 20 bytes
  a plant, handed to the game's own `Vegetation` (`attach`, 8 chunks a frame, nearest first) and `update()` each frame:
  the game's worker chooses every rung. 4,096 a chunk fills a block of 16,384 impostors with four chunks; 1.5 million
  took 93 of the worker's 96 blocks (`MAX_BLOCKS`: at most 1,572,864 plants loaded at once), 122 MB of vertices.
  - Random placement: each tree anywhere in its own square and three quarters of a square into its neighbours'.
  - Baked: drawn by the game (eden.bin, High's settings, its shadow proxy in the page's one shadow map within ±150 m of the
    camera's target). Not baked: the worker's lists read after the game takes them (`onLists` wrapped from the page;
    `rungAt` read as it is), each tree placed on the rung its height on screen falls in (the line in force, no fade
    band: it pops), Eden Tree grown here from the presets at ez.rs's near/mid/far (10 ms of growing a frame, then the
    worker asked again), the playground's photo textures and shading, one instanced mesh a model and rung; the
    impostors stay the game's.
  - Load as the game streams: only chunks within 2,600 m + 350 (taken back past + 700). At the middle 458,752 loaded, 28
    blocks, 37 MB; 3 km east 442,368, 33 blocks (blocks half emptied are not shared beyond the 4 km span).
  - W A S D / Q E / Shift to move; views walk, canopy, air, edge, high.
- Read-outs (the page's own, not measurements: the pane and headless are held to the screen's rate), 1.5 million
  loaded, High: eye level in the wood: cards 66 to 80 trees with the line pushed from 110 px to 256 to 443 px by the
  cap (60), middle crowns over 85 to 128 px, far over 42 to 64 px: in a dense forest the caps, not the distances, set
  the rungs. Baked: 18 to 24 draws, 0.37 to 1.0 million list triangles. Grown here: 54 to 537 draws (a mesh a model and
  rung), 1.2 to 2.5 million. The worker's pass 0.4 to 1.3 ms (2.6 from 1,500 m), the page 0.04 ms an answer.
- Looked at (scratchpad forest/sheet.jpg, grid-sheet.jpg; baked and grown, canopy, eye level, 450 m; edge and 1,500 m in
  the pane): the wood whole at every view, rungs changing as the camera moves. Wrong or not checked:
  - From 450 m the middle and far crowns read near black against the impostors round them (both modes); the impostors are
    soft round blobs with a visible dither checker. Not the shadows: the same view with the trees' shadow proxy not
    casting, then with the sun casting nothing, is the same picture (scratchpad forest/dark-sheet.jpg). The game's own
    shots from above last night (trees-achimota-crowns air_n, down150; trees-legon-floor air_w, all under 150 m) have
    no black crowns, so it is the playground's light on the middle crowns (its hemisphere and sky colours, env 1) or a
    rung the game only shows from higher up; not found yet, not checked in the game from 450 m.
  - Grown here: the lighter playground shading against the game's; trees pop between rungs; its bark scans (2k, from the
    drive) are loaded a species at a time and not counted in any read-out.
  - Grid against random reads much the same at these views: the mix of kinds and sizes already hides the rows.
  - From 1,500 m the forest is a disc of 1,450 m (the game's radius at that height, `vegRadiusAt`).
- The before/after Kobina asked for, against spiderbench, from the numbers above (each its own interleaved run, on
  different builds and loads, so only roughly comparable; High, trees' cost in ms): achimota-eye spiderbench +4.32
  (11 Dec afternoon, ab6) -> Eden first in +5.68 -> with the pre-pass and impostors +3.83/3.95 -> every Eden tree +4.12 ->
  new crowns and self-shading +4.53; legon-eye +3.73 -> +3.54 -> +2.89/3.04 -> +2.81 -> +3.02; airport-res-eye +2.58 ->
  +2.84 -> +1.93 -> +1.92 -> +2.06; legon-air +0.22 -> +0.62 -> +0.91/0.73 -> +0.61 -> +0.98. Nothing in the game changed
  in this stretch (the playground and presets only), so there is no new game number.

## 12 Dec, night: impostors that look like the tree, the far trees' memory (Kobina: "the impostors should look like LOD 0 ... nearly indistinguishable from the original, while being cheap"; "why are imposters using more memory that actual trees?"; "the leaves texture seems heavily compressed in the forest view"; "remove the distance fog in the playground")

- **Why they looked torn apart.** The bake cut each picture's cover to dots (error diffusion), and the shader blended three
  pictures' dots that did not line up, then cut again at a half: thin crowns lost most of their leaves (the flamboyant's
  worst). Now the pictures keep their cover as it is in every mip, and the shader cuts against a noise fixed to the tree
  (`impCut`, src/render/treeImpostor.ts: cubes a texel of the mip read there across, the cut from 0.06 up so no specks),
  so the share drawn is the true cover at every distance and every blend. Line-up columns at 256 px cells: neem cover
  39.8% near / 43.7% impostor, oak 44.5 / 46.8, pine 21.8 / 23.8; luminance within 4 of the near tree.
- **Melting at close range**: the depth that carries a point to the tree's surface is read three mips coarser than the
  colour and never finer than a twelfth of a cell (the crown's shape, not each leaf's).
- **Lit as the cards are**: the sun's reach per texel, baked against the other 63 pictures' depths (least squares,
  `sunReach`, `public/veg/timp_vis.ktx2` at a quarter size, 1.8 MB) instead of a sphere's guess; the leaves' light
  through them and the GGX highlight of leafMaterial, roughness 0.75 leaves / 0.93 bark.
- **Leaves sharp in the forest**: the leaf cut-outs' mips keep their cover (`src/veg/coverMips.ts`: colour weighted by
  cover; the cover the plain mean scaled tile by tile so the texels over the shader's cut are as many as level 0's on
  the same ground, Castaño's coverage-preserving mips), in the playground and in the game's twig atlas (made in the veg
  worker, `flat()`, uploaded a level at a time). The plain mips averaged alpha away and the cut-out ate the leaves past
  a few metres (what looked like compression). Twig atlas, share over the cut by level: 16.9% at 4096, then 16.9, 17.0,
  17.3, 18.0, 17.2, 17.6, 17.0, 17.2 down to 16 px (162 ms for the 4096 x 2048 atlas, in the worker). The first version
  made the cover all or nothing by error diffusion: the far crowns showed it as hatching from the air.
- **The forest's fog** is gone (playground only), and the forest and plant pages now take `?qset=`.
- **No more candy balls**: under `vegImpostorPx` (22 px on Medium and High, 16 on Ultra) a far tree was the ellipsoid.
  Now it is the impostor too, reading one of its three nearest pictures a pixel (picked by a second noise on the same
  cubes) and no depth: 3 texture reads instead of 10 (`impSampleOne`). From the air the far field reads as trees
  (scratchpad game4/a against c).
- **The far trees' memory** (C4): every far tree's 20-byte record was copied into each of its 4 (or 8) vertices, 80 or
  160 bytes a tree: 122 MB for the forest's 1.5 million, 20.6 MB in the game at Legon. Now a block's records are two
  textures (2048 x 8, RGBA32F and RGBA8UI), a tree a texel, read in the vertex shader by `gl_VertexID >> 2`; the block's
  mesh has no vertex attributes, only the shared indices (wasm/accra-veg add_chunk writes one record a plant; the worker
  sends them; `onFar` puts them in by `texSubImage2D`, bound through three's state). Half a MB a block instead of 1.31;
  7.5 MB in the game at the same poses; the forest's 1.5 million 46 MB.
- Measured (High, 1920 x 1080, M3 Pro, tools/veg/prof.mjs, the trees off against on, 4 rounds x 240 frames, uncapped):

  | pose | ellipsoid under 22 (before) | three pictures everywhere | one picture under 22 (now) |
  |---|---|---|---|
  | legon-air | +0.93 / +0.92 | +2.13 / +2.08 | +1.69 / +1.75 |
  | achimota-air | +1.24 / +1.29 | +2.77 | +2.06 / +2.06 |
  | air (600 m) | +0.44 / +0.33 | +1.05 | +0.69 / +0.68 |
  | legon-eye | +3.11 / +2.99 | +3.30 | +3.13 |
  | achimota-eye | +4.34 / +4.51 | +4.76 | +4.67 |
  | airport-res-eye | +2.19 / +2.15 | +1.98 | +2.11 |

  (Two runs where there are two; "three pictures everywhere" is `vegImpostorPx:0` after the record change; the same
  before it, on the old blocks: +2.18, +2.57, +0.76, +3.26, +5.09. The load on the machine rose from 2.9 to 5.2 over
  the runs: differences under 0.3 ms are not real.)

### The forest from the air: black crowns and hatching (look check of the above)

- **Near-black crowns from above** in the playground's forest, green in the game at the same height (game4/d, 250 and
  450 m over Achimota). The game lights its trees with the sky as an environment map (src/render/sky.ts) and a fill of
  0.95 x 0.5 in its own colours; the playground had no environment and its own fill (1.15, darker ground colour). The
  forest now sets both as the game has them while it shows the game's trees, and puts the page's own back after
  (tools/veg/forest.ts `apply`, `stop`). Self-shading off changed nothing (checked).
- **Hatching** on crowns between two rungs and on the impostors, from the air: three ordered noises. The cover-mips'
  dither (above), the trees' cross-fade noise (`vegIGN`, interleaved gradient noise: diagonal order) and the impostors'
  cut hash (a float hash fed whole numbers: stripes). The two noises are integer hashes now (pcg2d of the pixel,
  pcg3d of the cube, Jarzynski and Olano 2020), with no order to show.

### The line-up again (Kobina: "what are these nasty looking imposters. what did I tell you?")

What his picture showed, found one cause at a time in the line-up (scratchpad imp9 to imp11):

- **A blur of magnified texels.** The line-up baked the game's 64 px pictures and drew them 200 to 300 px tall: five
  times magnified. The game never draws an impostor that large: its impostors are the trees under the far crowns'
  threshold in force, read from the selector at five poses on High: 35.8 px at achimota-eye, 29.9 legon-eye, 16
  airport-res-eye, 21.2 achimota-air, 15 legon-air (plus the 10% fade band). The line-up now bakes its impostor at 256 px
  (`impCell`, tools/veg/plants.ts) and says so on the label; the by-distance view keeps the game's 64; `?impcell=` any.
- **Square edges** where the picture is magnified: the cut's noise was made in cubes a texel across. Now a pixel across
  under magnification (`impLat`, from -4 levels).
- **A smear of three pictures.** The three nearest pictures were blended in every pixel; they do not line up at the
  scale of a leaf. Now each pixel reads one of them, picked by a noise fixed to the tree by the weights sharpened
  (`impPick`: w^4), so the nearest takes nearly every pixel; its own depth carries the point first (`impSampleD`). Four
  texture reads where there were ten; the small trees' path (`impSampleOne`) is the same with no depth, three.
- **LOD 0 thin and pale a few tens of metres off**, so the impostor (baked up close, every leaf) looked fuller than the
  tree: the leaf cut-outs were read with anisotropic filtering (8 in the playground, `texAniso` in the game), whose
  samples along a card seen aslant average the leaves with the gaps, under the cut. Proved in the line-up: with the
  leaves' anisotropy at 1 the near neem at 40 px went from thin grey-green to as full as its impostor. Now 1 on the
  cut-outs in both (`flat(name, srgb, cut)` in src/render/vegetation.ts for the leaf and twig atlases; `tex()` in the
  playground); their normal maps keep it. The cover mips hold the cover.
- Still different at game size (far line-ups, scratchpad imp11-far5.png): the mango's and the flamboyant's impostors
  lighter and yellower than their trees; the Eden mid and far rungs thinner than the near one at 40 px (the far one
  thin even up close) — the generator's leaf reduction, not the impostor.
- Measured after (High, 1920 x 1080, M3 Pro, tools/veg/prof.mjs, the trees off against on, 4 x 240 frames, uncapped;
  scratchpad perf5/F.txt; legon-air first and last within 0.1 ms; a run before it was thrown away, another session's
  game page drawing through it): legon-air +1.65 (+1.74 at the end), achimota-air +2.09, air +0.58, legon-eye +2.78,
  achimota-eye +4.66, airport-res-eye +2.02. Against the run before these changes (C/C2 above, another run, same way):
  +1.69, +2.06, +0.68, +3.13, +4.67, +2.11. The same within the noise, legon-eye perhaps 0.3 better: four reads instead
  of ten for the large impostors did not show, as the impostors' cost is per tree, not per pixel (11 Dec finding).
  Memory unchanged (veg chunks 7.5 MB).


- (Palms session, 12 Dec 2026, with this session's OK.) `src/render/vegetation.ts`, the leaf shader: a flat varying
  `vSolid` (1 where `aRank < 0`: the palms' stalks, crownshaft, knob and nuts, and the fruit spheres), and the edge-on
  thinning of a card (`tx.a *= smoothstep(0.12, 0.32, ...)`) skipped where it is set, so a round part's outline is
  no longer eaten into a dotted fringe. Also `wasm/accra-trees/src/bin/treebake.rs`'s palm branch: `palm::outward()`
  on the palm stem's tubes (mesh.rs `tubes()` winds rings inwards; the bark is one-sided, so palm stems were drawn
  inside out); mesh.rs itself untouched. Both are the palms session's hunks (docs/worklog/palms-session.md).

### Open: plants at the bare ground, not the ground as drawn (found by the palms session, 12 Dec, checked in the code)

The gen worker places every plant at `terrain.heightAt` (src/gen/vegetation.ts:88, src/gen/worldEditsPlants.ts:68), but
its TerrainSampler (src/workers/gen.worker.ts:492) never gets a RoadBed, so the height leaves out the ground laid flat
under the roads, which the terrain draws (main thread: src/main.ts:649 `terrain.bed = roadBed`; the sim and track
workers keep one too). The bed covers the 7.8 m cells under a road and eases back over one or two more (roads.ts
makeCtx), so every plant within about 8 to 16 m of a road whose surface is off the bare ground stands too low (bed
above) or floats (bed below): street trees, medians, paved squares. Palms session measured +3.4 to +7.6 cm on Black
Star Square, palms' bases 7 to 10 cm under the drawn ground. Not fixed yet. Simplest fix: in the base job, take the
chunk's own bed (`roadBed(p1, sl, centreC, chunkSize, terrain, block, blocksAround(...))`, as the collision part does)
into the worker's RoadBed before the plants are placed; its cost is worker time a chunk (to measure), nothing a frame.

Open (palms session's finding, 12 Dec, not checked here yet): from straight under a crown at noon the backlit leaves
wash out to near white: the leaf shader's light-through term (pow(vl, 4) * 1.6 + vl * 0.25, src/render/vegetation.ts),
shared by every tree; shows most under the palms, looked up through. The palms session listed it and left it to us.


## 12 Dec, day: trees hidden inside dense stands (Kobina: "Dense stands first", item 2 of "What else would make it cheap? Biggest first")

Built, measured, and switched off on every preset (`Quality.vegHide` 0): it hides nothing in this city.

What was built (uncommitted):
- `wasm/accra-veg` `hide()`: after the selector's first pass, a small view over the wide frustum (96 rows on High, 171
  x 96 cells) has the candidates' crown cores laid over it nearest first, binned by depth (8 bins an octave). Each core
  is 0.7 of the crown's fitted ellipsoid (`VEG_TREE_GEO`), shrunk by as far as the camera may move before the next
  selection (1 m at eye level standing still). It takes 60% of what is behind it (30% for a palm), and only where it
  covers a cell whole. Once less than 5% shows through a cell, that cell is hidden past the core's far side. A plant
  every cell of whose outline (an upright pill, grown by the same margin) lies behind is left off every list, as is a
  crown when only the trunk below it shows (`hid` 1 or 2; the crown-only case can put the tree on the far rung,
  `p[61]`, not set by the page). Tests: `a_stand_hides_what_is_behind_it_and_nothing_beside_it` (a stand of trees 3 m
  apart and 70 m deep; a thicket 2.5 m apart).
- The impostors: the same view, each cell taking the farthest of its neighbours as far as an impostor reaches, sent to
  the page after the lists (86 KB, `VEG_HIDE_W` x `VEG_HIDE_H` floats) and read once per impostor in the far vertex
  shader (`vegHidden()`, `#ifdef VEG_HIDE`).
- `tools/veg/prof.mjs --toggle=hide` (frame, and the worker's selection time with it off and on);
  `tools/veg/hidediff.mjs` (frames off, on, off with the scene's clock stopped, and what the view hid; scratchpad
  `diff.py` for the pixels that differ beyond the off/off noise).

Found on the way: three's texture update ranges assume four channels a texel (WebGLTextures, `componentStride = 4`);
on this one-channel texture a range of several rows went out as one row too wide and failed, so the impostors read the
first, empty view and every impostor more than 4 m off with a small enough outline was culled. That was the first
run's -0.34 and -0.41 ms at achimota-eye and legon-eye. Now the view is sent whole, and the gain went away with it.

Measured (High, 1920 x 1080, M3 Pro, one page, hiding off against on, 4 x 240 frames uncapped; scratchpad hide1/A.txt
before the fix, hide2/B.txt after; legon-air first and last within 0.3 ms):
- Hidden: 0 plants and 0 cells of the view at achimota-eye, legon-eye, airport-res-eye, cantonments-eye, shrub-eye,
  labadi-low (22 m), airport-res-low (35 m), and over Achimota at 16 and 24 m looking along the canopy.
- Frames off/on/off (hide2/*.png): the off/on difference is the size of the off/off difference everywhere (0.01 to
  0.21% of pixels, streaming and dithering). Nothing seen was removed.
- Frame: achimota-eye 13.77 -> 13.81, legon-eye 11.97 -> 12.20, airport-res-eye 12.70 -> 12.81 ms, all within the noise.
- Worker, a selection p50: achimota-eye 0.26 -> 1.72 ms, legon-eye 0.16 -> 1.04, airport-res-eye 0.07 -> 0.50
  (nothing above 60 m: off there).

Why nothing: at eye level the crowns stand on their trunks, so the band at the horizon where the trees behind show is
open between the trunks (hide2/sheet.jpg). The near crowns overhead cover only sky and their own branches. A line of
sight through the crowns crosses a core about every 60 m in these parks (trees 10 to 20 m apart), and four are needed
before nothing shows. From above, the trees behind are seen over the ones in front unless the eye is at the treetops.
What does hide trees here is low and solid: walls, buildings, the ground's shape, trunks, undergrowth. That is item 1
(the occlusion worker's walls) and the terrain, not the crowns.

Kept for item 1 if Kobina agrees: the candidate test against a depth view (`covered` in `hide()`), the list skip, the
impostors' test and its texture, the two tools. The crown cores, their table and the transmittance would go.

(Palms session, 12 Dec 11:21: impostors re-baked in full for the new palm kits; previous files in its scratchpad
impbake-backup; only the royal's sphere moved in treeimp.gen.ts. Its finding: drawn as impostors at ~50 px, the palms
lose their star and read as dark blobs, and leafy trees go rounder and lighter; fine under High's ~22 px. So the
impostor line is not to be raised for palms. docs/worklog/palms-session.md.)

### The crowns' part taken out (Kobina: "Yes, save and delete")

- Saved first as it stood: commit 02266ee on the branch `trees-stand-hiding` (made from a separate index with
  commit-tree and update-ref, so main and the shared checkout were not touched; the files also hold other sessions'
  uncommitted work and this session's of 11-12 Dec, so it is a copy, not a build).
- Gone: the crown table (`set_crowns`, the page's `hideCrowns`, the init message's `crowns`), the cores laid over the
  view, the share seen through a cell (`p[59]`), the depth bins, the crown-only case and the far-rung move (`p[61]`),
  their counters in the head (H_HIDE + 4, + 5) and in the stats. wasm 94 -> 76 KB.
- Kept for item 1: `hide()` now tests each candidate (an upright pill as tall as the plant, 0.6 of it out from the
  trunk, as pass 1's bounds take it) against a view of depths `hide_d` that something else fills, and returns at once
  while it is empty, which it is until buildings and hills fill it; the list skip; the impostors' joined view, its
  texture and `vegHidden()` in the far shader; `setHide`; `prof.mjs --toggle=hide`; `hidediff.mjs`. Test
  `what_stands_in_front_hides_what_is_behind_it` (a wall laid into the view by hand: the tree behind it hidden, the
  ones beside and in front not, the impostors' view past the wall plus the metre to move). `Quality.vegHide` 0 on
  every preset.
- Checked after (High, hidediff at achimota-eye, legon-eye, airport-res-eye, scratchpad hide3): the lists the same as
  before to the plant (72/236/818 and 940 k triangles; 72/278/818, 730 k; 72/278/818, 710 k); the frames differ from
  the earlier run's only by the wind's moment and the clouds (each run stops the clock at another time), the same trees
  in the same places (hide3/across-sheet.jpg).
