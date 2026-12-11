# Trees 01: how trees are generated, and how crowns avoid the blob

Research for our own offline tree generator: 15 to 25 Accra species, built at build time into packed geometry and
textures. Today's trees are borrowed models: a lumpy core with 118 to 240 alpha-tested cards round it and one shared
leaf atlas, so every crown reads as a rounded blob. 11 Dec 2026. Every claim links its source. Lines marked
**(ours)** are my inference or proposal, not something a source says.

Sibling notes in this folder cover leaf shading (02) and impostors and far LOD (03); this one stops at their edges.

## 1. How trees are generated

### Parametric recursion: Weber and Penn 1995 (Blender's Sapling)

- A tree is set by a few parameters per recursion level: **Levels** is "usually 3 or 4" (trunk, branches,
  sub-branches, then leaves), and willows need one more level
  ([Weber & Penn 1995](https://courses.cs.duke.edu/fall02/cps124/resources/p119-weber.pdf)).
- The crown shape comes from a **Shape** index that sets a branch's length by where it sits on the trunk: 0 conical,
  1 spherical, 2 hemispherical, 4 tapered cylinder, 5 flame, 6 inverse cone, 7 tend flame, 8 a custom **pruning
  envelope** with its own peak and upper and lower powers. **PruneRatio** between 0 and 1 gives partial pruning "to
  avoid artificially smooth boundaries" (same paper).
- Leaves per branch scale with branch length, which "has the natural effect of preferentially placing leaves near
  the outside of the tree". A negative Leaves value fans leaves at a branch's tip, as on palms. Leaves are then bent
  to face up and outward, which the paper says "greatly increase[s] the diffusive reflections" (same paper).
- The paper also degrades geometry by range: stems become lines and leaves become points, drawn in "masses" so detail
  falls away smoothly (same paper). Blender's bundled
  [Sapling Tree Gen](https://www.blender.org/manual/en/addons/add_curve/sapling.html) implements this model.
- **L-systems** (string rewriting) can be set up for monopodial or dichotomous branching (Weber & Penn's survey,
  above). Runions et al. note that methods built on recursion struggle with the irregular forms of real crowns
  ([Runions 2007](https://www.algorithmicbotany.org/papers/colonization.egwnp2007.pdf)).

### Space colonization: Runions, Lane and Prusinkiewicz 2007

([paper](https://www.algorithmicbotany.org/papers/colonization.egwnp2007.pdf))

- The crown envelope is seeded with N attraction points ("usually hundreds or thousands"). Each tip grows a step D
  toward the mean direction of the points within its radius of influence d_i. A point is removed once a node comes
  within the kill distance d_k. An optional vector g adds tropism and the branch's weight.
- **Knobs:** N = 12000 with d_k = 2D gives a dense crown; N = 375 with d_k = 20D gives a sparse one. Few points make
  irregular branches, and a large d_k makes smooth curves. d_i = 17D, against infinity, changes a shrub's form.
  Putting the points only near the envelope gives a hollow shrub. Radii follow the pipe model rⁿ = r₁ⁿ + r₂ⁿ, with
  n between 2 and 3.
- **Why it matters for us:** "branch intersections are prevented by the nature of the algorithm", and the bare
  skeletons look plausible without leaves to hide their faults. Competition for space leaves natural gaps.
- **Speed:** "a few seconds and a few minutes" a tree on a 3 GHz CPU in 2007, depending mostly on D.

### Self-organizing trees: Pałubicki et al. 2009

([paper](https://www.algorithmicbotany.org/papers/selforg.sig2009.small.pdf))

- **How it grows:** buds compete for light, and an internal signal shares out the resource. Light comes from
  **shadow propagation**: each bud adds Δs = a·b^(−q) to the voxels in a pyramid below it, q up to q_max = 4 to 8
  layers, on a grid of typically 200³ voxels with a cell about one internode long. A bud's exposure is
  Q = max(C − s + a, 0).
- **Apical control:** the extended Borchert-Honda model splits the resource between the main axis and the laterals
  by λ. Going from λ = 0.46 to 0.54 (with α = 2) takes a tree from a spreading, many-stemmed crown to one dominant
  stem. Tropism η and the pull toward light ξ bend the shoots.
- **Speed and ease:** 700,000 internodes took 82 s and 225,000 took 21 s on a 2.4 GHz Pentium 4. Space colonization
  at the same size was about 3 times slower. The authors found it "remarkably easy to control the form".
- **Later work:** Synthetic Silviculture builds plants from reusable branch modules, for ecosystems of up to 90K
  plants ([Makowski 2019](https://research.google/pubs/synthetic-silviculture-multi-scale-modeling-of-plant-ecosystems/)).
  Inverse procedural modelling fits a compact parametric model to example trees with MCMC
  ([Stava 2014](https://cs.purdue.edu/cgvlab/www/publications/Stava14CFG)). Strand-based volumetric trees came in
  2024 ([Li 2024](https://www.cs.purdue.edu/cgvlab/www/publications/Li24ToG)).

### Production tools

**SpeedTree** builds a tree from a chain of generators.
- **Leaf types:** the Card generator makes camera-facing leaves. Leaf meshes stand in for cards where cards fail
  (fruit, vines, long stringy leaves); they can face the camera too, with geometry trimmed to cut overdraw
  ([leaf mesh](https://docs.unity.com/en-us/speedtree-modeler/10/leaf-mesh-generator-properties)). The Cutout Editor
  fits a tight mesh to a material's opacity channel. Mesh Anchors set where children attach, and cluster materials
  with cutouts can make up most of a low-poly tree, or a bush with no branches at all
  ([meshes](https://docs.unity.com/en-us/speedtree-modeler/10/meshes)).
- **Runtime LOD** ([LOD](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/level-of-detail)): each branch vertex
  carries a second "LOD position" and is lerped toward it, so wispy outer branches shrink into their centre line.
  For leaves, some cards shrink away while the rest grow, ending in fewer, bigger cards. The tree then cross-fades
  into a billboard picked by azimuth, plus a horizontal billboard for views from above.
- **Advice:** 3 to 5 unique models a species, randomly scaled and rotated, "go a long way". Trim as many interior
  leaf triangles as possible, draw front to back, and consider a depth pre-pass
  ([GPU performance](https://docs.unity.com/en-us/speedtree-runtime-sdk/10/gpu-performance)).

**Houdini Labs Tree tools** chain a controller, trunk generator, branch generator, branch placer and leaf generator.
The Labs MapsBaker bakes a finished branch, or a whole tree, to a texture
([SideFX](https://www.sidefx.com/tutorials/tree-generator); [Labs](https://sidefxlabs.artstation.com/projects/PoLJlo)).

**Unreal 5.7** has two pieces, both experimental.
- **Procedural Vegetation Editor:** a PCG graph built on species presets ("Megaplants") that outputs Nanite skeletal
  assemblies ([PVE](https://dev.epicgames.com/documentation/en-us/unreal-engine/procedural-vegetation-editor-in-unreal-engine)).
- **Nanite Foliage:** builds a tree from instanced parts. The demo tree had 41 M triangles, 12 part types and 2,160
  instances, and its asset fell from about 3.5 GB to about 29 MB. Far clusters turn into voxels instead of
  billboards ([Nanite foliage](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-foliage)). This
  path is not open to WebGL2, but the idea of instanced parts carries over: one twig made once, placed many times.

**Open code worth studying**
- **EZ-Tree** (MIT, three.js): parameters per level (taper, gnarliness, twist, children, angle, start, length), a
  growth force that bends thin branches more, and leaves as single or crossed double quads. Its LODs cut triangles to
  about 40% and 20% ([repo](https://github.com/dgreenheck/ez-tree);
  [article](https://tympanus.net/codrops/2025/01/27/fractals-to-forests-creating-realistic-3d-trees-with-three-js/)).
- **three.js TreeGenerator**: pipe-model forks, parallel-transport frames, children spread by the golden angle, a
  flared root, gravity droop, and a seed for repeatable output
  ([docs](https://threejs.org/docs/pages/TreeGenerator.html)).
- **Others:** MTree (node-based, MIT core) ([extension](https://extensions.blender.org/add-ons/modular-tree/)); The
  Grove, which grows a tree year by year and then instances "twigs" carrying the leaves, flowers and fruit
  ([CG Channel](https://www.cgchannel.com/2026/02/f12-releases-the-grove-2-3-for-blender-and-houdini/)); and proctree's
  C++ port (BSD) ([ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Fjarikomppa%2Fproctree)).

### Which approach

**(ours)** Pure recursion (Weber-Penn, EZ-Tree) is fast and easy to tune, but it gives regular, evenly filled crowns:
the same fault as today's blobs. Growth by competition (space colonization, shadow propagation) gives gaps, no branch
intersections and believable irregularity with few parameters. Pałubicki's 2009 run times on a 2009 CPU say a
few-thousand-node game tree is well under a second in Rust.

The best fit is a hybrid:
- a parametric scaffold for the trunk and main limbs, so each species keeps its known architecture (tiers, umbrella,
  drooping), then
- space colonization inside a species envelope for the fine branches and twig sites, with N, d_k and the pruning
  power set per species to control how sparse the crown is.

Neither half needs a voxel light model. The envelope plus d_k already gives the shell-and-gaps character.

## 2. How AAA crowns avoid reading as blobs

**What studios have published**
- **Rockstar** has published nothing primary on GTA V or RDR2 trees. The only claims are fan inference that the
  output looks like SpeedTree's ([unofficial page](https://rockstar-files.pages.dev/reports/04_technical/0328_Speedtree_Vegetation.html)).
- **The Witcher 3** built all its foliage in SpeedTree
  ([80.lv](https://80.lv/articles/the-witcher-3-interview-a-deeper-look-into-redengine-3/)).
- **Horizon Zero Dawn** worked across Maya, Photoshop and SpeedTree. A "speed model" fixes scale and density and
  usually becomes the lowest LOD. High-resolution meshes are then baked into the UV layout already proven on it
  ([80.lv](https://80.lv/articles/horizon-zero-dawn-interview-with-the-team)).
- **Ghost of Tsushima** gave artists separate controls for trunks and branches
  ([PlayStation Blog](https://blog.playstation.com/2020/07/09/crafting-the-world-of-tsushima/)).

**Rules the sources support**

1. **Cards sit on real branch structure, not round a core.** SpeedTree's "cluster" is an orthographic render of a
   modelled branch with its twigs and leaves. Leaves face the camera with unified normals, and overlapping leaves are
   removed before export. It is then cut with a tight mesh
   ([clusters](https://docs.unity.com/en-us/speedtree-modeler/10/clusters)). Artists bake high-poly clusters into
   low-poly cards, often taking "3 shots of the same high-poly branch" so a crossed set still reads as round
   ([80.lv oak](https://80.lv/articles/how-to-create-realistic-3d-oak-tree/)).
2. **Leaves go where the light is: at branch ends and on the outside.** Weber-Penn's leaf density puts leaves outside
   (above). Real crowns differ by architecture. *Terminalia* stacks tiers with a leaf area index of about 2 each.
   *Manilkara* holds its leaves in an outer shell with an index of about 4 and an almost empty interior
   ([Aubréville's model](https://en.wikipedia.org/wiki/Aubreville%27s_model)). A uniform cloud of cards round a core
   matches neither.
3. **Leave gaps and negative space.** Space colonization's N and d_k set the gaps directly (above). One developer
   calls foliage textures "90% silhouette", and advises clustering boldly while leaving other parts nearly bare
   ([Eastshade dev](https://www.gamedeveloper.com/art/art-tips-for-building-forests)).
4. **Bend normals toward the crown's volume, in a measured blend.** DreamWorks' aggregate normals capture the
   canopy's shape and are blended with each leaf's own normal before shading
   ([Peterson & Lee 2006](https://history.siggraph.org/learning/simplified-tree-lighting-using-aggregate-normals-by-peterson-and-lee)).
   SpeedTree blends between "global" normals (pointing from a reference position to the leaf: smooth light) and
   "local" ones (from the leaf's attachment point on its parent: a staggered gradation)
   ([leaf generator](https://docs.unity.com/en-us/speedtree-modeler/10/leaf-generator-properties)). Horizon lights
   foliage with a canopy-based normal, and flattens card normals or takes their absolute value so none faces away
   ([talk notes](https://www.cnblogs.com/cainiao001/p/10635721.html); talk on
   [GDC Vault](https://www.gdcvault.com/play/1025530)). **(ours)** Measure the global normals from each lobe's own
   centre (the scaffold limb the cluster hangs from), not the tree's single centre: one sphere shades the whole crown
   as one ball, while one centre per lobe shades the lobes apart.
5. **Alpha.**
   - **Alpha test with a depth pre-pass.** Horizon runs the costly alpha test in a depth-only pass, then shades with
     a cheap depth-equal test ([80.lv](https://80.lv/articles/horizon-zero-dawn-interview-with-the-team)). Its notes
     call alpha test "incredibly expensive"; vegetation was about 10% of the frame and its shadows about 9%
     ([talk notes](https://www.cnblogs.com/cainiao001/p/10635721.html)).
   - **Alpha-to-coverage** is order-independent, cuts shimmer in wind and can cross-fade LODs
     ([GPU Gems 3 ch. 4](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering)).
     In three.js it needs MSAA ([Material](https://threejs.org/docs/pages/Material.html)). Our High and Ultra use
     FXAA with no MSAA canvas (`src/core/quality.ts` `aa: 'fxaa'`), so alpha-to-coverage does nothing there unless
     the scene buffer is MSAA.
   - **Keeping thin cards in the distance.** Plain mips make thin leaves vanish. Scaling alpha by about
     1 + 0.25·mip helps, but a max-downsampled distance field kept shapes best
     ([lisyarus](https://lisyarus.github.io/blog/posts/exploring-ways-to-mipmap-alpha-tested-textures.html)). Hashed
     alpha with TAA is another route ([Wyman 2017](https://research.nvidia.com/sites/default/files/pubs/2017-02_Hashed-Alpha-Testing/Wyman2017Hashed.pdf)).
6. **Overdraw and triangle counts.** Cut every card to the outline of what it carries, and trim interior leaves
   (SpeedTree, above).
   - **Published counts are rare.** One developer's ~2k triangles at LOD0 is an anecdote
     ([Polycount](https://polycount.com/discussion/comment/2652143)).
   - **Scanned trees are far larger:** Megascans European Beech runs about 2.29 M vertices at LOD0 down to about 99k
     at LOD5, over 9 LODs ([listing](https://api.unrealengine.com/marketplace/en-US/product/megascans-trees-european-beech-early-access)).
     The Witcher 4 demo used 1 to 10 M polygons a tree on Nanite (Nanite foliage, above).
   - **(ours)** None of these numbers transfer to WebGL2 at 120 fps. Our budget comes from `perf-gate` and a
     measurement, not from them.
7. **Shadows and wind cost little in this design.** Horizon gives each object a fixed LOD per shadow cascade (so
   shadows do not pop), and uses cheaper shadow proxies without wind. Its vertex colours hold branch stiffness, a
   per-leaf phase and baked AO in alpha (talk notes, above). Crysis uses red for edge stiffness, green for phase,
   blue for overall stiffness and alpha for AO
   ([GPU Gems 3 ch. 16](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html)). SpeedTree turns cards
   toward the light in the shadow pass and refreshes cascades 1, 2 and 3 every 1, 2 and 4 frames (GPU Gems 3 ch. 4).
8. **Far LOD that keeps leaves.** BroadLeaf simplifies each leaf to a quad, then merges quads by position and
   orientation into a hierarchy with baked textures. Its foliage took 2.5 ms against Nanite's 5.7 ms in one test
   scene on an RTX 3090
   ([80.lv](https://80.lv/articles/broadleaf-developing-a-real-time-solution-for-rendering-trees/)). This is the
   same idea as SpeedTree's "fewer, bigger cards" and suits a generator that knows every leaf's position.

## 3. Leaf and twig textures

**Three ways to make them**
- **Scanned:** photometric stereo for normals, a light pad for translucency, cross-polarised photos for albedo
  ([seller's notes](https://cubebrush.co/baldinoboy3d/products/ihjzhq/rhododendron-atlas-01)).
- **Painted.**
- **Rendered from a 3D twig to a card:** SpeedTree's cluster export writes every map
  ([clusters](https://docs.unity.com/en-us/speedtree-modeler/10/clusters)); Houdini has its MapsBaker (above);
  Blender bakes are another route ([80.lv](https://80.lv/articles/paying-tribute-to-swedish-nature-with-a-detailed-witch-s-hut-scene)).

**(ours)** Rendering our own procedural twig is the only route that is ours from end to end, licence-clean, and
able to make many species from one tool.

**Channels**
- **SpeedTree's set:** colour, opacity, normal, gloss, specular, metallic, subsurface colour, subsurface amount, AO
  (multiplied by vertex AO, so keep it mostly white) and height
  ([materials](https://docs.unity.com/en-us/speedtree-modeler/10/materials-and-maps)).
- **A scanned spruce atlas:** albedo, height, normal, roughness, translucency and alpha, 16-bit except roughness and
  alpha ([Textures.com](https://www.textures.com/download/3d-scanned-nested-spruce-branch-atlas-01b/132911)).
- **Crysis** painted a thickness map that can be low-resolution (128² in the example)
  ([GPU Gems 3 ch. 16](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html)).
- **SpeedTree** gives each leaf a coarse V-shaped normal map, so the two halves catch light apart, and shifts
  backlit leaves toward yellow ([GPU Gems 3 ch. 4](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering)).
- **Horizon** averages base colour to one value per asset, except grass, and blends in a precomputed translucency
  texture ([talk notes](https://www.cnblogs.com/cainiao001/p/10635721.html)).

**Variants:** 3 to 5 models a species (SpeedTree, above). Start with as few as you can get away with and test them in
a real forest (Eastshade, above). The sources give no general atlas resolution.

**Leaf shape drives the card design.** Sizes and counts:

| Species | Leaf | Card form **(ours)** |
|---|---|---|
| Neem (*Azadirachta indica*) | pinnate, 20–40 cm, 20–30 leaflets of 3–8 cm, crown 20–25 m across ([Wikipedia](https://en.wikipedia.org/wiki/Azadirachta_indica)) | twig card of whole leaves |
| Flamboyant (*Delonix regia*) | bipinnate, 30–50 cm, 20–40 pinna pairs × 10–20 leaflet pairs ([Wikipedia](https://en.wikipedia.org/wiki/Gulmohur)); leaflets 8–10 × 3–4 mm ([NParks](https://www.nparks.gov.sg/florafaunaweb/flora/2/8/2838)) | feathery twig card; leaflets only at texture scale |
| Indian almond (*Terminalia catappa*) | 15–25 × 10–14 cm, glossy; tiered branches; red or yellow-brown before falling ([Wikipedia](https://en.wikipedia.org/wiki/Terminalia_catappa)) | rosettes at shoot tips on tiers; few big leaves a card, or leaf meshes near |
| Teak (*Tectona grandis*) | 15–45 × 8–23 cm ([Wikipedia](https://en.wikipedia.org/wiki/Teak)) | single-leaf cutout meshes |
| Mango (*Mangifera indica*) | 15–35 × 6–16 cm; new flushes orange-pink, then red, then green ([Wikipedia](https://en.wikipedia.org/wiki/Mango)) | dense dome of leaf clusters; a flush tint per cluster |
| Casuarina (*C. equisetifolia*) | drooping branchlets up to 30 cm; segments 5–13 × 0.5–1 mm; scale leaves in whorls of 7–8 ([Wikipedia](https://en.wikipedia.org/wiki/Casuarina_equisetifolia)) | strand cards of hanging branchlet bundles |

**Architecture.** Hallé and Oldeman's tree architecture classes (about 23) give each species its scaffold rules
([IRD](https://horizon.documentation.ird.fr/exl-doc/pleins_textes/divers20-09/09318.pdf)). Aubréville's model is one
trunk that sends out a ring of horizontal branches at each growth burst, producing tiers
([Wikipedia](https://en.wikipedia.org/wiki/Aubreville%27s_model)). Palms are a separate case: Hallé describes them as
trees without reiteration ([Arnoldia](https://arboretum.harvard.edu/arnoldia-stories/the-strangeness-of-trees/)).
**(ours)** Our existing palm generator (`tools/veg/palms.mjs`) stays separate.

## 4. Root flares and tree bases

- **Flares in the cross-section.** SpeedTree's (deprecated) Subdivision generator set flare count, balance (even or
  random spacing), width, length, height, pinch, twist and seed. Roots are ordinary branch generators placed between
  "First" and "Last" on the parent
  ([subdiv](https://docs.unity3d.com/speedtree-modeler/manual/subdiv-generator-properties.html);
  [branch](https://docs.unity3d.com/speedtree-modeler/manual/branch-generator.html)). three.js's TreeGenerator
  builds a flared root into the trunk sweep (above). Varadarajan models trunk-root junctions as an astroid
  cross-section that eases into an ellipse up the trunk
  ([GRAPP 2011](https://www.scitepress.org/Papers/2011/33249/33249.pdf)).
- **Root systems** that grow with the shoot and adapt to soil exist in research
  ([Rhizomorph 2023](https://www.cs.purdue.edu/homes/bbenes/papers/Li23ToG.pdf)). They are overkill for us.
- **Blending into the ground.**
  - **Bottom material:** Unigine gives the lowest part of the trunk its own material with a terrain lerp
    ([Unigine](https://developer.unigine.com/docs/future/content/tutorials/vegetation)), and offers decals that
    replace the terrain beneath them
    ([decal](https://developer.unigine.com/en/docs/1.0/content/materials/decal_terrain_base/?rlang=cpp)).
  - **Stitched blend band:** SpeedTree blends a scanned trunk into a generated one over a band whose height you set
    ([stitch](https://docs.unity3d.com/speedtree-modeler/manual/extend-a-scanned-trunk-with-texture-blending.html)).
  - **Where to spend effort:** "Put extra love near the base of the trunk", where eyes fall
    ([Eastshade](https://www.gamedeveloper.com/art/art-tips-for-building-forests)).
- **(ours) Cheap options, in order of cost:**
  1. Lobed cross-section from the generator: 3 to 8 lobes whose depth fades with height. This costs no extra
     vertices beyond a few more trunk rings at the bottom.
  2. Buttress fins for silk-cotton (*Ceiba*) or old fig: a flattened "root" branch kind.
  3. A trunk-bottom blend toward the ground colour by height above terrain.
  4. A dirt and leaf-litter ring through the ground decal and leaf systems we already have.
  5. Sinking the base 10 to 30 cm into the ground so it never floats.

## 5. Recommendation

**Approach (ours):** a Rust offline tool (it can share code with `wasm/` later) that grows a species-parametric
scaffold, colonises it, bakes twig cards from its own twig models, and writes packed LODs and impostors. Build no
voxel light simulation and no Nanite-style dense geometry.

**Steps**
1. **Species sheet** (JSON, one a species):
   - architecture class and tier rule
   - per-level scaffold parameters (Weber-Penn style: count, angle, start, length, taper, curve)
   - envelope (Shape index or custom profile, with prune powers)
   - colonization settings (N, d_k/D, d_i/D, tropism)
   - leaf spec (simple or pinnate or bipinnate or needle strands, size range, leaflet counts from the table above)
   - colours (dry and wet season, flush and flower tints)
   - bark set
   - flare (lobes, height, fin count)
   - 3 to 5 variant seeds
2. **Twig generator:** build each species' twig in 3D from the leaf spec, so pinnate leaves come from their real
   counts. Bake it orthographically to an atlas holding albedo, opacity with a distance-field alpha, normal,
   translucency or thickness, and AO. Cut each card to its opacity with a tight outline.
3. **Scaffold, then colonization**, both seeded. Radii follow the pipe model (n ≈ 2.5). Mark the end of each scaffold
   limb as the centre of a crown lobe.
4. **Card placement:** clusters only at twig sites that colonization produced, faced up and outward, overlapping
   cards culled. Cards stay off the bare interior, except on shell species such as mango.
5. **Per-vertex data** (Horizon and Crysis style): branch stiffness, phase, AO, and the normal blended toward the
   lobe centre with a weight per species. Each vertex also gets a LOD position (SpeedTree's lerp) and a per-card
   shrink-or-grow rank for leaf LOD.
6. **LODs:** 3 mesh levels plus an impostor (see 03). A shadow proxy without wind, its LOD fixed per cascade.
7. **Base:** lobed flare, fins where the species has them, and a ground blend band.
8. **Gates before it ships:** `perf-gate`, with triangle and card budgets per preset measured on the benchmark
   flight, and a `Quality` field for each feature. A `look-check` of every species from every side against Street
   View pictures of Accra trees.

**Data format note (ours):** today's placement uses a 3-bit species id (`src/veg/species.ts`, `VEG_SPECIES`).
25 species needs 5 bits, so the placement format and the `wasm/accra-veg` selector must widen together.
