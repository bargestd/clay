# Trees 00: the plan

11 Dec 2026. Kobina's eleven asks on the trees, the research behind each answer (01 to 05 in this folder), and the
plan that follows from them. His decision the same day: **the generator is our own, in Rust**. We learn from
EZ-Tree (MIT, its latest source studied at `dcf309b`, 16 Jul 2026) and do not build on it.

## Where we start (measured 11 Dec, High, 1920x1080, M3 Pro)

| | |
|---|---|
| Trees | 2.05 M placed; 5 forest models borrowed from spiderbench (licence not cleared), 2 palms of ours, 32 shrubs of ours |
| Ladder | leaf cards (836–1,062 tris + trunk) → solid crown (240–400) → far crown (60–100) → a 2-triangle ellipsoid impostor |
| From the air | +0.1 ms (legon-air +0.08 to +0.13, high +0.07, achimota-air −0.27) |
| At eye level among trees | **+1.8 to +4.4 ms** (airport-res-eye +1.82, legon-eye +3.27, labadi-eye +4.36, achimota-eye +6.1 with the machine jumping) |
| Why | screen area under shaders that `discard` (cut-out cards, and the dithered cross-fade in every vegetation material): Apple's GPU then cannot drop hidden pixels before shading them |

(Machine busy: Spotlight was indexing, and the reference pose moved 0.36 ms between start and end, over the 0.3 limit.
The numbers above show where the cost is; the before/after for each phase is taken again on a quiet machine.)

What the pictures show (`legon-eye`, `airport-res-low`, `labadi-eye`): from the middle distance the solid crowns are
smooth domes, which is the blob he named; every species has the same leaf; the palms are flat bright green with straight
leaflets.

## His asks and the answers

| # | Ask | Answer | Research |
|---|---|---|---|
| 1 | Leaf cards make a blob | Cards placed on the tips of a grown branch structure, not round a core. The crown is grown into a lobed outline with gaps (space colonization, per-species sparseness), and leaves are lit by normals bent towards each **lobe's** centre, not the tree's. The solid-crown rungs, which are the blobs in the middle distance, are retired: impostors replace them | 01 §1–2 |
| 2 | All the same leaves | One leaf model per species, rendered by the generator into twig cards (neem's pinnate leaves, flamboyant's feathers, almond's big rosettes, casuarina's hanging strands, mango's dark lances) | 01 §3, 04 |
| 3 | No light through leaves, no veins | Transmission map per leaf with its veins (in the normal map's blue channel: no extra texture read), Frostbite's back-light lobe, a yellow-green shift of transmitted light, gloss per species (mango and almond shine) | 02 |
| 4 | Few barks and tree types | 20+ species (list in 04), 3 to 5 grown variants each; bark per species from the generator's bark painter (smooth grey, fissured, plated, peeling, spiny silk cotton, ringed palm), drawn through `antiTile.ts` | 04, 01 |
| 5 | No flowers | Flowers are part of each species' twig atlas, in their own layer, shown by the placement's tone and the season: flamboyant red, cassia and tulip tree, frangipani, jacaranda, bougainvillea | 04 |
| 6 | Bases all the same | The trunk's cross-section is lobed near the ground per species; buttresses for silk cotton and ficus; surface roots; a ground band of dark soil and litter | 01 §4 |
| 7 | Branches cannot break | Every vertex carries its limb's id (up to 31 a model); a limb hit hard enough is hidden in the vertex shader and flies off as a body | 05 |
| 8 | Trunks cannot break | Cut at the height hit: the same model drawn twice, stump and fallen top, folded flat past the cut, a splinter cap on each side; strength from green wood's modulus of rupture times diameter cubed, so a car snaps a sapling and stops at a mahogany | 05 |
| 9 | No fruit but coconuts | Fruit sites grown with the tree; mango on long stalks, oranges among the leaves, pawpaw on the trunk, banana bunch with its bell, coconuts; swinging on their stalks; falling ones from a fixed pool | 05, 04 |
| 10 | Not ours; palms toy-like; plantain dances | Every tree, palm and plantain grown by our generator. Palms: curved ringed trunks, 25–35 fronds with dead brown ones hanging, leaflets that droop. Plantain: torn leaves on a rigid hinge at the stalk, heavy slow swing, flutter only at the torn strips | 04, 02 §4 |
| 11 | Faster, impostors from every angle, farther | Hemi-octahedral impostors (a picture of each tree from every direction above the ground, three nearest blended), lit with stored normals so they match under a moving sun; a canopy layer in the terrain past them to the fog. Range per preset below | 03 |

## The generator (Rust)

A new crate, **`wasm/accra-trees`**: a library built two ways.

- a native command (`cargo run --release --bin treebake`) that bakes every species into the game's files, and
- a wasm build for the editor's tree window later, where a species' numbers are changed and the tree regrows live.

What EZ-Tree gets right and we keep: the skeleton grown once and meshed many times (one skeleton, every level of
detail); a growth force that bends thin branches more than thick ones; twist and gnarl falling with thickness.
What it lacks and we add: competition for space (so crowns have gaps instead of being evenly full), species
architecture (tiers, umbrellas, domes), leaves placed where the light is, lobe normals, limb ids, fruit and flower
sites, the root flare, quaternions in place of Euler angles, and no allocation per section (it builds a new
`Vector3` and `Quaternion` for every step of every branch).

How a tree grows:

1. **Scaffold.** The trunk and main limbs from the species' architecture (Hallé and Oldeman's models: Aubréville tiers
   for the almond, Leeuwenberg forks for the frangipani, Troll arching for the flamboyant and the rain tree, a single
   leader for the mast tree). Per level: count, angle, phyllotaxis, length, taper, gnarl, tropism.
2. **Crown.** The species' outline as lobes (an ellipsoid each, about the scaffold limbs, with noise), seeded with
   attraction points; space colonization grows the fine branches into it. Point count and kill distance set how dense
   or open the crown is. Radii by the pipe model.
3. **Twigs and leaves.** At the tips, outside first: twig cards (from the species' atlas) set along the shoot, facing
   out and up, cut to an 8-sided outline of their leaves (about half of a square card's area, half the pixels that
   `discard`).
4. **Per-vertex data.** Limb id, wind pivot and stiffness (Pivot Painter's idea), crown depth for ambient occlusion,
   a rank for continuous detail, lobe centre for the normals.
5. **Detail levels from the one skeleton.** Near: every card, full bark. Middle: cards merged into fewer, larger ones
   (SpeedTree's way). Far: the impostor. Trunk rings reduced with distance.
6. **Textures**, painted by the same crate, in software: the leaf from its outline, midrib and veins (albedo, normal,
   transmission with the veins in it, gloss); twig cards by laying the leaves on a shoot; flowers and fruit the same
   way; bark from noise and crack fields per bark kind.
7. **Impostors**, rendered in a browser with the game's own leaf and bark materials in a bake mode (unlit colour,
   normal, depth), so a far tree is the near tree's picture exactly.

Output: one `public/veg/trees.bin` (models by species and variant, packed as today's int16 positions and byte
normals), texture arrays for leaves, bark and impostors (compressed), and `src/veg/trees.gen.ts` with each model's
measures for the selector and the impostor-only preset.

## Rendering

**The ladder, per tree, by height on screen:** cards (near) → merged cards (middle) → impostor → canopy layer.
The solid crowns go. One leaf material and one bark material for every species; the species picks its texture layer.

**Cutting the eye-level cost.** What the frame pays for today is the screen area trees cover through `discard`. In
order of expected gain, each to be measured on its own:

1. cards cut to their leaves' outline (about half the pixels);
2. the dithered cross-fade's `discard` compiled out of the plants that are not fading (the selector knows which);
3. impostors in two draws: an opaque centre with no `discard`, and only the ragged rim cut out;
4. a depth pre-pass for the cards, shaded with depth-equal (Horizon's way), A/B against the above.

**Leaf light** (`Quality.leafLight`, 0 to 3): Low the back light per vertex; Medium the per-pixel lobe with the veins
and gloss; High also tint and roughness by side; Ultra also the crown's depth towards the sun.

**Wind** (`Quality.leafWind`, 0 to 3), vertex shader only: the trunk bends keeping its length and leans downwind;
limbs turn about their own pivots; leaves ripple. Big leaves (plantain, banana, palm fronds) swing stiffly on their
stalks, bend along the midrib, and only the torn strips flutter. Nothing moves by `sin(t + height)`, which is what
makes the plantain dance now.

## Per preset (targets, each to be measured)

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Near cards | none | none | > 110 px | > 80 px |
| Middle (merged cards) | none | > 60 px | 110–40 px | 80–30 px |
| Impostor | single frame, 8x8 views, 64 px | 3 views blended, 8x8, 96 px | 3 views + parallax, 8x8, 128 px | 12x12, 128 px |
| Per-tree range | 1.2 km | 2.4 km | 3.6 km | 4.5 km |
| Canopy layer | to 6 km | to 10 km | to the fog | to the fog |
| Leaf light / wind | 1 / 1 | 2 / 2 | 3 / 3 | 3 / 3 |
| Fruit drawn | none (in the impostor) | 30 m | 60 m | 90 m |
| Broken trees, flying limbs | 8, none | 16, 8 | 32, 24 | 32, 48 |
| Eye-level target | +0.0 ms | ≤ +0.4 | ≤ +1.5 (from +1.8 to +4.4) | ≤ +3 |

Impostor memory: one impostor per species (variants differ by tint, mirror and scale at that distance), about 22
slices; at 8x8 views of 128 px with colour and normal-depth, compressed, about 2 MB a slice, 45 MB on High.

## Phases

Each phase ends with the perf report (perf-gate) and a look check in the game (look-check), before the next starts.

1. **The generator and its viewer.** `wasm/accra-trees`, the bake command, a viewer page that shows one species at
   every detail level beside reference photos. First species: neem (the commonest street tree), then mango and
   almond (three architectures). Nothing in the game changes.
2. **In the game**: the new models replace the borrowed five for those species; the new leaf material and wind. A/B
   against today at the eye-level poses.
3. **All species**: the placement gets its species bits (the 8 spare bits of the 6-byte record: no bigger packs), the
   pipeline deals species by place (street, compound, campus, forest, coast).
4. **Impostors and range**: the bake, the new far material, the solid crowns retired, the canopy layer.
5. **Palms and plantain** grown by the generator, with their own wind.
6. **Flowers and fruit.**
7. **Breaking**: cut at height, limbs, fruit falling.
8. **Bases**: flares, buttresses, roots, the ground band.

## Models on hand (checked 11 Dec, his external drive `Arx 1T/trees` and flight-sim)

None is placed as a tree: all are far too heavy (50k to 244k triangles) or crude, and the trees are to be ours. What
they give is leaf pictures for our cards and references for the look check.

- **Mango Tree** (stealth86, CC BY 4.0, `mango_tree.glb`): 130,451 tris, 6.7 m, 8,008 leaf cards, 132 fruit pieces.
  Its leaf texture has no alpha (cards draw as black squares); its trunk colour is a broken bake. Use: its 1024 px
  leaf-spray photo, cut out, for the mango card; fruit and forked trunk as reference.
- **Banana Tree Asset 03** (no licence file): two clumps, 87,673 and 63,554 tris; a 1024 px RGBA photo atlas of torn,
  yellowing and dead leaves, sheaths and stem, with normal and roughness. The best texture of all; needs its source and
  licence first.
- **Banana plantation** (no licence file): a kit of parts (leaf clumps, stems with bunch stalks), 49k to 150k tris a
  file, stray vertices; 4096 px atlases with the purple bell, bracts and green bunches. Reference for bell and bunch.
- **Tropical Vegetation.zip**: banana, palm, fern atlases; not opened. **Tender Coconut.zip**: 42k tris, the zip has
  a bad checksum. **Green coconut** (RWA, CC BY 4.0, 1,244 tris): a coconut fruit for our fruit set.
- **flight-sim palms** (all CC BY 4.0): evolveduk coconut palm 6,630 tris, Pixel_Monster 1,412, 00amza 320,
  PlantCatalog royal palms 210,860 and 243,968. Their bark and crownshaft textures are already in the game; the rest is
  reference.

What stays as it is: the placement pipeline, the selector in Rust in its worker, the impostor blocks and multi-draw,
the struck-and-sway and knocked-down trees of the game (they carry over to the new models), the shrubs.
