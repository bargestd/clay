# How engines and tools make one garment fit many bodies and ages

Researched 21 Nov 2026 from public pages, for the Wardrobe (PROMPT.md). Nothing was downloaded or signed up for.
Forum sources are marked *(forum)*; **UNCONFIRMED** means no primary source was found.

## The short answer

Three ways of making a garment follow a body exist, and most systems combine two of them:

1. **Bind the garment to a body with shared topology.** Each garment point is tied to body triangles. Daz, Character
   Creator, MakeHuman's `.mhclo`, Unreal Mutable's Mesh Reshape, The Sims 4's deformer maps and Roblox's cages all
   work this way.
2. **Deform by skeleton only.** UMA and Second Life's fitted mesh do this.
3. **Author several sizes and warp from the nearest one.** MetaHuman's outfits do this.

Every system pairs fitting with **masks that hide covered skin**. **None of them shrinks one adult garment onto a
toddler.** Where ages differ a lot, they either author separate assets or ship fixes for a child morph that keeps
breaking.

## What each one does

| System | How a garment follows the body | Children | Source |
|---|---|---|---|
| Daz Genesis 8/9 | Transfer Utility projects weights, morphs and bones from a template. Auto-follow copies the nearest figure vertex's displacement into morphs made on demand. A Smoothing and Collision modifier relaxes the result and pushes it out. Rigidity groups protect buttons and buckles | No child base. "Growing Up" morphs (age 5 to adult) ship a "Clothing Support" morph to fix garments. Daz's own guide uses a child morph breaking a cap brim as its failure example; the fix is a hand-made morph | [Transfer Utility](https://docs.daz3d.com/public/software/dazstudio/4/referenceguide/scripting/api_reference/object_index/transferutility_dz), [adjusting auto morphs](https://docs.daz3d.com/public/publishing/adjust_autogen_morphs/start), [Growing Up](https://www.daz3d.com/growing-up-for-genesis-8-male-s), auto-follow *(forum)* |
| Character Creator 4 | Transfer Skin Weights from a preset or garment, layer numbers for stacking, and Auto Hide Mesh: a ray from each vertex's bone hides what lies between it and the outer mesh, always skipping wrists, neck, head and shoulders | No child base (sliders, or marketplace bases). Morph-follow algorithm **UNCONFIRMED** | [layers](https://manual.reallusion.com/Character-Creator-4/Content/ENU/4.0/08_Cloth/Customizing_Clothing_Layers.htm), [auto hide](https://manual.reallusion.com/character-creator-4/content/enu/4.0/08_Cloth/Automatically_Hiding_Inner_Meshes.htm) |
| MetaHuman / UE 5.6+ | **An outfit stores several source sizes.** The nearest source by body measurements is warped by the bodies' difference. Epic's advice for a bad fit is to author another size. Resizing overwrites custom weights with a simple transfer, which can tear armpits. A hidden-face map in the body's UVs deletes covered faces | No official child bodies | [tailoring](https://dev.epicgames.com/documentation/metahuman/tailoring-your-own-wardrobe-items), [testing](https://dev.epicgames.com/documentation/metahuman/testing-and-configuring-your-parametric-outfit-asset), [parametric clothing](https://dev.epicgames.com/documentation/unreal-engine/getting-started-with-parametric-clothing) |
| Unreal Mutable | **Mesh Reshape** binds garment vertices to a base shape's faces and moves them with the target's matching faces. It offers Laplacian smoothing after, a per-vertex mask, and rigid clusters. **Clip Morph** tucks trousers into boots. **Clip With Mesh** removes faces inside a volume | n/a | [Mesh Reshape](https://github-wiki-see.page/m/anticto/Mutable-Documentation/wiki/Node-Mesh-Reshape-(v5.5)), [Clip Morph](https://github-wiki-see.page/m/anticto/Mutable-Documentation/wiki/Node-Clip-Mesh-With-Plane-and-Morph-(v5.5)) |
| Roblox layered clothing | Inner and outer **cages**, matched by UV and with a fixed vertex count. A garment's inner cage is the body's outer cage. In 2025 they dropped one RBF for every layer because it overshot (flared hems, bulky stacks). Now a linear deformer places each layer's cage, the stack is "compressed", and an RBF fits only the render mesh. Hidden-surface removal is precomputed | Any avatar | [cages](https://create.roblox.com/docs/art/modeling/cage-meshes), [2025 fit change](https://devforum.roblox.com/t/coming-soon-improved-layered-clothing-fit/3550013) |
| The Sims 4 | Morph targets, bones and texture **deformation maps** looked up through a second UV set. Vertex paint picks a "skin-tight" or a "robe" dataset. Pairing rules decide which part draws over which | **Teen to elder share adult clothes. Child and toddler have their own rigs and their own garments**; EA's 2026 base layers shipped 8 adult, 4 child and 2 toddler items | [GDC 2015](https://www.gdcvault.com/play/1022085/contactUs), [EA](https://www.ea.com/ar/games/the-sims/the-sims-4/news/laundry-list-may-5-2026), uv_1 *(forum)* |
| Cyberpunk 2077 | **Garment support**: each garment carries a shape shrink-wrapped to the body, blended in when a higher-scored garment is worn over it (scores from the component's prefix and its tag). The squish can be painted per vertex | Adults only | [modding wiki](https://wiki.redmodding.org/cyberpunk-2077-modding/for-mod-creators-theory/3d-modelling/garment-support-how-does-it-work) (not CDPR's own) |
| GTA V | Body split into component slots. A garment **replaces** its slot's drawable rather than layering over it | n/a | [component docs](https://www.lcpdfr.com/wiki/lspdfr/04/modding/doc/component/) *(community)* |
| UMA (Unity) | Bones only: anything skinned to the base takes the body's shape. **Mesh Hide Assets** are per-slot triangle masks, found by raycast or read from a UV image | No official child race (**UNCONFIRMED**) | [wiki](https://github.com/umasteeringgroup/UMA/wiki/Advanced-Mesh-Hiding) |
| Second Life | Rigged to "collision volume" bones that the shape sliders scale. Alpha masks hide skin | n/a | [fitted mesh](https://wiki.secondlife.com/wiki/Mesh/Rigging_Fitted_Mesh) |
| MakeHuman `.mhclo` | Each garment vertex has 3 base vertices, weights and an offset, scaled per axis by one distance ratio for the whole garment. Binding to fewer vertices makes a part stiffer. The chosen scale reference matters: Head instead of Torso makes a medallion bigger on a baby. Delete groups remove covered skin | Fits MakeHuman's whole age range, with that one scale | [formats](https://static.makehumancommunity.org/oldsite/documentation/file_formats_and_extensions.html), [vertex groups](https://static.makehumancommunity.org/assets/creatingassets/makeclothes/controlling_the_result_with_vertex_groups.html) |
| Blender | Surface Deform (bind to faces; artifacts grow with distance), Mesh Deform (harmonic cage, slow bind), Data Transfer (nearest face or normal projection) | n/a | [manual](https://docs.blender.org/manual/en/latest/modeling/modifiers/deform/surface_deform.html) |
| CLO / Marvelous Designer | Auto Fitting refits the **2D patterns** to an avatar and re-simulates. **Grading** uses size groups and grade points, still largely manual | Graded patterns | [grading](https://support.clo3d.com/hc/en-us/articles/360000742668-Grading) |

## Research and real grading

- **Weights.** Abdrashitov et al. 2023, "Robust Skin Weights Transfer via Weight Inpainting"
  ([project](https://www.dgp.toronto.edu/~rinat/projects/RobustSkinWeightsTransfer/index.html),
  [code](https://github.com/rin-23/RobustSkinWeightsTransferCode)). It copies a weight only when the closest point is
  within 0.05 of the target's bounding-box diagonal and the normals differ by 30° or less. It inpaints the rest,
  minimising −L + L·M⁻¹·L with the copied weights fixed. Epic ships the same idea as "Inpaint Weights"
  ([Epic](https://dev.epicgames.com/documentation/unreal-engine/create-an-action-utility-for-transferring-skin-weights-in-unreal-engine)).
  The Wardrobe's W4 already chooses it.
- **Grading.** Brouet et al. 2012 turned professional grading rules into constraints
  ([SIGGRAPH](https://history.siggraph.org/?p=110515)). Huang et al. 2025 (NYU and Roblox) shrink the avatar onto its
  skeleton, then grow it back inside the garment with a contact barrier ([project](https://huangzizhou.github.io/research/cloth.html)).
- **Children's clothes are not scaled adult clothes.**
  - Pattern makers grade by height and use separate blocks for baby (0–2), child (2–12) and teen (12–16)
    ([London Pattern Cutter](https://thelondonpatterncutter.co.uk/how-to-grade-childrenswear-patterns/)).
  - Between sizes, height grows 6 cm and chest 3 cm, while the neck width moves only 4.5 mm and the pocket moves down
    ([Müller & Sohn](https://www.muellerundsohn.com/en/allgemein/grading-a-childrens-coat-pattern/)).
  - The head is about 25% of body length at birth and 15% in adults
    ([LibreTexts](https://socialsci.libretexts.org/Courses/Long_Beach_City_College/Child_Growth_and_Development/04%3A_Physical_Development_in_Infancy_and_Toddlerhood/4.02%3A_Proportions_of_the_Body)),
    which constrains neck openings.
  - Toddlers have a protruding tummy ([Modeliste](https://modelistecreative.com/2018/05/16/ease-in-childrens-blocks-and-patterns-how-much/)).
  - US rules treat hood and neck drawstrings in sizes 2T–12 as a hazard, so children's garments use snaps, buttons or
    elastic instead ([CPSC](https://www.cpsc.gov/FAQ/Drawstrings-in-Children%E2%80%99s-Upper-Outerwear)).
  - An adult garment fitted perfectly to a 2-year-old still puts the waist, hem, sleeve length and crotch depth in the
    wrong places, and shrinks collars, plackets and pockets that real grading changes by millimetres.

## What this means for the Wardrobe

Our probe (`phase-0.md`) agrees with all of this.

1. **Keep the binding the prompt already specifies** (§7.1–7.3: local-frame offsets on our own topology, several
   anchors, two-scale detail). It is Mutable's Mesh Reshape and MakeHuman's binding, without MakeHuman's
   one-scale-per-garment limit.
2. **Per-age-band sources, as MetaHuman stores sizes.** A garment is authored or graded on each age band it supports
   (infant, child, teen, adult: W11's bands). At runtime it fits from its band's source, never from the adult one.
   Our probe's fit onto a band's reference body is the automatic first pass of grading, cleaned up per band. Some
   garments simply have no infant variant.
3. **Detail sizes by band, not by proportion.** Buttons, collars, plackets, pockets and logos are rigid groups. Their
   place follows the body and their size comes from a per-band table. Fabric weave and stitch textures stay in world
   units, so they never miniaturise.
4. **Layering.** Every garment gets a layer score and a compressed shape for when it is covered (Cyberpunk), and
   cages pushed out by each layer's thickness (Roblox). Tuck rules follow Mutable's Clip Morph. The base layer is
   always the bottom of the stack (W12).
5. **Hidden skin.** Each garment stores a precomputed face mask on hm08 (MetaHuman, UMA, `.mhclo` delete groups).
   The worn garments' masks are OR-ed together, with a band at the openings that is never hidden, as CC4 always
   skips wrists and neck.
6. **Street.** Each person's body and outfit is baked into one mesh with the hidden faces removed (Mutable, UMA). Far
   levels replace a region with the garment rather than layering over it (GTA V).
7. **Avoid** nearest-vertex projection without smoothing (Daz's zigzags), one RBF for every layer (Roblox's
   overshoot), and simulation-driven fitting as the main path.
