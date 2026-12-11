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
