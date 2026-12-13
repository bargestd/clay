# Wardrobe Phase 0: the assets, a fit probe, and the plan for casual clothing

21 Nov 2026. This document answers Kobina's questions about clothing for Adam: can his Sketchfab models be used,
should we make our own, mix them, or take free ones, given that clothing must fit the human at any age? It records
what was measured to answer them.

It is Phase 0's record. §1–§5 are the assets and the probe; §6 is the rest of the phase, and §7 Kobina's answers at
0.8. The other documents:

- `00-recon.md`: Clay's clothes code, and what can be reused (0.1, 0.2);
- `research.md`: how other engines and tools fit clothing to any body;
- `catalogue.md`: every source sorted into casual, formal and traditional, and which models test each category (0.5);
- `authoring-guide.md` and `reference-bodies/`: for garment artists (0.7);
- ADR-0015 (sources, bands and the default look), ADR-0016 (the kernel) and ADR-0017 (the importer's readers and
  Blender's role) (0.6).

**Order of work, at Kobina's word: casual first, then official (office and formal), then traditional.** People in
Accra dress like people anywhere. Wax print and other African wear is a category of its own, worn when called for,
never the default look of a crowd or a palette. PROMPT.md's W15 routes "wax prints (`clothLook.ts`)" into the street's
colouring. That line is to be read this way and amended at Phase A.

## 1. What is on the clothing drive

`/Volumes/Arx 1T/clothing` holds Apparel, Shoes, Accesories and Fabric. Every non-empty zip was unzipped in place,
into a folder beside it with the zip's name. Nothing was copied into the repo.

- **16 zips are empty** (22 bytes, failed downloads). They are Men Basic Hooded Jacket, Men Fashion Sweatshirt, and 14
  of the 21 "Seamless Fabric Texture" zips (FLEECE ×3, INTERLOCK, JACQUARD 00856 and 03245, JERSEY 00451 and 00854,
  PLAIN 03794, 03795, 2775 and 2781, POPLIN 02812, RIB 00428). *Downloaded again on 21 Nov, all whole, and unzipped in place
  (catalogue.md).*
- **The "Fabric" zips are not textures.** Each is a 41k-vertex OBJ (a fabric swatch model), and their pages list them
  as paid.
- **Every model has its own units and place.** The units seen are inches (the BINARYCLOTH garments), centimetres, and
  sizes of 0.002 or 1,000 units. All stand where their maker's avatar stood. Each needs scaling and placing on our
  body before it can be bound (§3).
- Sizes, from `tools/human/wardrobe/probe_fit.py`'s reader:
  - tops and trousers: 3.5k–75k triangles;
  - the hoodie: 735k;
  - the Air Max pack: 607k;
  - the Tennis Converse: 219k.
- `Croc.rar` (inside `crocs.zip`) was not opened: no rar tool here, and `crocs.glb` holds the same model.

## 2. Licences: most of the Sketchfab files cannot be used as they are

A sub-agent read each model's Sketchfab page through Sketchfab's public API. Nothing was downloaded and nobody logged
in.

- **The OBJ zips don't match what Sketchfab's download gives.** Sketchfab offers the original upload or glTF, GLB or
  USDZ ([help](https://help.sketchfab.com/en/articles/16152669-gltf-glb-and-usdz)). These zips are `model_N.obj`
  files with channel-split textures. Their pages list most of them as **paid "Standard" licence** models or as **not
  for sale**.
  - Standard licence means commercial use is allowed, but only after buying.
  - The BINARYCLOTH items are $8–19 each, the Air Max pack $100 and the Tennis Converse $50.
  - Unless Kobina bought them, we have no rights to them. **He said on 21 Nov 2026 that he bought them**, the four
    listed "not for sale" and the five with no page included (§7).
- **Usable with credit (CC-BY-4.0):**

  | File | Author | Triangles | Note |
  |---|---|---|---|
  | `Apparel/men_regular_apparel_fit_sporty_t-shirt.glb` | BINARYCLOTH | 29,678 | the licence is in the GLB |
  | `Apparel/women_fashionable_woven_pant.glb` | BINARYCLOTH | 19,519 | the licence is in the GLB |
  | `Apparel/tank_top.glb` | Shift4cube | 21,346 | the licence is in the GLB |
  | `Apparel/brown_dress_and_skirt.glb` | GangsterKitty (Stacy-Cola-P51) | 8,230 | the licence is in the GLB |
  | `Apparel/Cap_5_MB` | ahmagh2e | 4,267 | from the page |
  | `Apparel/skirts` | naira001 | 160,688 | "likely" match (86.9k vertices against 85.4k on the page); needs remeshing |
  | `Shoes/sneaker_shoe.glb` | Nelesh_surve | 27,904 | |
  | `Shoes/vans.glb` | PlatonDebik | 4,846 | **Vans** brand: logos must go |
  | `Shoes/puma_shoe_purple_3d_scan.glb` | grafi | 80,080 | **Puma** brand: logos must go |
  | `Shoes/crocs.glb` | Faceroblox | 67,400 | **Crocs** trade dress |
  | `Accesories/Delicate rings for woman - classic pack` | Smolastty | | |
  | `Accesories/Pack of rings - Jewellery - by smakologg` | smakologg | | |

- **The 504 other BINARYCLOTH models are paid.** Only 4 of the author's 514 are CC-BY, and two of those are here.
- `sunglasses_pack.glb` is a Standard-licence GLB (assetfactory). A GLB with that licence comes from a purchase, and
  Kobina says he bought it.
- **Mixamo's Ch01 and Ch22** are royalty-free in games, but Adobe forbids distributing the raw files. Cutting their
  clothes off for another body isn't addressed by Adobe: **UNCONFIRMED**, so they are left out.

## 3. The probe: one garment, bound once, refit to every age

`tools/human/wardrobe/probe_fit.py` is a numpy stand-in for PROMPT.md §7.1–7.4, written to make this decision. It is
not the product; the kernel is Rust (W14). It covers:

- local-frame offsets on four body triangles per garment vertex, blended by distance;
- the garment's fine detail kept per anchor;
- ease and folds scaled by a smoothed field of the body's local size, while the cloth's own 4 mm thickness keeps its
  length;
- the push-out from the skin, then over the base layer.

The bodies come from `wasm/accra-human/examples/wardrobe_bodies.rs`. It writes the four band references (infant 1,
child 6, teen 14, adult 30), the §14 test matrix and age sweeps at both sexes.

**Every body in every picture wears the base layer**, as every minor must (W12, ADR-0012). Run it with
`node tools/py.mjs tools/human/wardrobe/probe_fit.py`. Its outputs are in `phase-0/`: `probe-summary.png`, the per-garment sheets
over age and build, and `probe-fit.json`.

| Garment | Vertices | Bind | Fit, per body | Under the skin after the push | Under the base layer before its push |
|---|---|---|---|---|---|
| MakeHuman `male_casualsuit01` (CC0) | 8,426 | 147 ms | 52–60 ms | 0% | 6.5–10.7% |
| MakeHuman `female_casualsuit01` (CC0) | 2,197 | 45 ms | 22–25 ms | 0% | 42–49% |
| BINARYCLOTH sporty T-shirt (CC-BY) | 15,000 | 277 ms | 86–96 ms | 0% | 36–49% |
| BINARYCLOTH woven pant (CC-BY) | 10,299 | 188 ms | 75–87 ms | ≤ 0.74% | 5.7–6.7% |

The fit times are numpy's. §13.1's budget for the Rust kernel in the worker is 8 ms a garment.

What the pictures show:

1. **Binding to our own topology carries a garment from age 1 to 90 and across builds.** It follows the toddler's
   tummy, the teen's narrow shoulders and the old man's posture. Nothing is authored per body.
2. **MakeHuman's 20 CC0 garments are made on hm08, our own base mesh.** They need no scaling or placing; only their
   reference body has to be found. The male suit sits outside "adult average M" (5.4% of its vertices inside, against
   13–17% for the other candidates), the female suit outside "adult average F". They are already in
   `.cache/sources/makehuman-system-assets/x/clothes/`:
   - 7 casual suits, 2 elegant (formal) suits, a work suit and a sports suit;
   - 6 pairs of shoes and 2 fedoras.
3. **A downloaded garment needs its maker's avatar matched first.** The BINARYCLOTH T-shirt was made on an avatar
   with its arms 31–32° lower than ours. Bound as it was, its sleeves fell inside our arms. The probe:
   - scales the garment by its opening's height over the floor (the neck, or the waist);
   - puts the middle of its torso on ours;
   - turns our reference body's arms to the sleeves (skin-weighted, about the shoulder) and binds there.

   Fitted onto our rest bodies, the sleeves then follow the arms into our A-pose. This is W1's "fitting converts to
   the rig's rest pose", and the importer's align step (H2) needs it for every garment not made on our bodies.
4. **An adult garment on a child is a scaled adult garment, not a child's garment.** The research says the same. The
   tee is a little dress on the 1-year-old. The wide-leg pant balloons over the toddler's hips. The adult folds crumple
   on the baby. Real children's clothes use other blocks, with other hem and crotch places and millimetre-sized
   collars and buttons.
5. **Layering is not optional, even for the base layer.** Before the push over the knit, 36–49% of the close-fitting
   garments' vertices were under it, and it showed through in white patches. The probe's push hides it. The real fix
   is §8's cages, with each garment fitted over the layer below.
6. **Seams.** CLO and Marvelous exports are separate pattern pieces whose seams don't share vertices. The welding
   joins them where they meet within 0.1 mm. The importer needs a seam weld with a tolerance, or the pieces must be
   bound together.

## 4. The remesh tool

`~/WebstormProjects/remesh`'s core (`npm run test:core -- tee.obj out 6000 1024 tris`) took the CC-BY T-shirt from
29,678 to 6,000 triangles in 49 ms:

- mean deviation 0.14 mm, worst 1.06 mm;
- its openings kept;
- a 1024 bake in 248 ms.

§13.1's editor budget for a top is 12k triangles, so it does the job. **But it makes new UVs and bakes the textures
onto them.** A garment's fabric is a tiling material with tint slots (W15), so new UVs would freeze it into one
texture. So:

- **Shoes, hats, jewellery and other rigid pieces:** the tool as it is, bake included.
- **Garments:** decimation that keeps the original UVs, with UV seams and openings as constraints. This is a small
  addition to the remesh core: a "keep UVs, no bake" mode. It is proposed, not done.

## 5. The plan this leads to

**Sources, mixed:**

1. **MakeHuman's CC0 clothes first.** They are made on our base mesh.
   - The 20 garments already downloaded.
   - MakeHuman's CC0 clothing packs: Shirts 01, Pants 01, Dress 01, Skirts 01, Shoes 01, Suits 01, 02 and 05, Gloves
     01, and Underwear 01 and 04 ([asset packs](https://static.makehumancommunity.org/assets/assetpacks/index.html)).
   - The CC-BY packs, with credit.
   - MakeHuman's forum and repository went offline on 21 Oct 2026, but the packs can still be downloaded.
   - **Downloaded on 21 Nov 2026, at Kobina's go-ahead:** 34 packs, 17 CC0 and 17 CC-BY, 2.4 GB and 429 assets. They
     are sorted in `catalogue.md` §1 and listed in `sources/makehuman-clothes.json`.
2. **The CC-BY files on the drive** (§2), credited in `ATTRIBUTION.md` when packed. Brand logos are removed from the
   shoes.
3. **Our own, where nothing free fits.**
   - Children's garments per age band.
   - Basics that are better made from the body itself, as the base layer is: leggings, socks, a plain tee's
     template.
   - Garments authored on our reference bodies (W1), in Blender or CLO/Marvelous with our bodies exported (task 0.7).
4. **Fabrics: CC0 tiling materials** rather than baked textures.
   - Poly Haven ([licence](https://polyhaven.com/license)): denim 01–06, cotton jersey, jersey melange, poly wool
     herringbone, caban, stretch poplin, rough linen, waffle piqué, leathers.
   - ambientCG ([licence](https://docs.ambientcg.com/license/)): 90 fabrics, 50 leathers.
   - **Poly Haven's 42 and ambientCG's 140 were downloaded on 21 Nov 2026** at 2K (4.6 GB), and are listed with their
     real sizes in `sources/fabrics.json`.
   - texturecan.com ([terms](https://www.texturecan.com/terms/), CC0): mostly tartan, burlap, upholstery and leather.

   A garment gets its look from fabric × tint. That is where casual and office variety comes from without new
   meshes.
5. **Kobina's paid models, which he says he bought.** They come in through the importer like any other, as processed
   data only. The brands' shoes lose their logos and distinctive design.

**How a garment fits any age, from the research and the probe:**

- **Binding**, as §7.1–7.3 specify, measured working here.
- **One source per age band.**
  - A garment carries a source for each band it supports (infant 0–2, child 3–9, teen 10–17, adult 18+). The band's
    source is fitted to the character, never the adult's.
  - A band's source starts as the probe's fit onto that band's reference body and is then graded: hem, sleeve and
    crotch moved, ease set, detail sizes from a band table.
  - Not every garment has every band.
  - This is how MetaHuman stores sizes, and it is what the Sims and pattern grading do.
- **Detail sizes by band**: rigid groups placed by the body and sized by the band. Fabric weave stays in world units.
- **Layer stack with cages and compression**, the base layer always at the bottom.
- **Per-garment hide masks on hm08**, OR-ed together, with a band at the openings that is never hidden.

**The casual set, first.** This is a proposal for v1; each item's source is from §2 or MakeHuman:

| Category | Items |
|---|---|
| Tops | crew T-shirt, tank top, polo, short-sleeve button shirt, sweatshirt or hoodie |
| Bottoms | jeans, chinos, shorts, joggers, leggings, skirt, sundress |
| Shoes | sneakers, slides or sandals, canvas shoes |
| Head | cap |

## 6. The rest of Phase 0

- **The crate's `wardrobe` module (0.3)** (`wasm/accra-human/src/wardrobe/mod.rs`): `GEN_VERSION`, the `AgeBand`
  type with W11's bands and their reference ages, and `base_layer_required`, which treats a NaN age as a minor. Three
  wasm exports and 4 cargo tests. The files later phases add are listed in its header.
- **The check runner (0.3)**, `node tools/human/wardrobe/check.mjs`. It writes `phase-0/check.json` and the pictures
  below, and its OBJs and manifests to `.cache/human/wardrobe/test-garments/<band>/`. **139 checks, 0 failed**, in
  5–8 s.
- **The procedural test garments (0.5)**, `tools/human/wardrobe/test_garments.mjs`, made from each band's reference
  body:

  | Garment | Category | Adult vertices | What it tests |
  |---|---|---|---|
  | vest, tee, three-quarter | top | 2,692–4,208 | three sleeve lengths, shells with thickness |
  | shirt | top | 4,780 | buttons as small rigid pieces: 6 on the adult, 3 on the infant |
  | shorts, trousers | bottom | 1,858, 3,346 | the legs separate below the crotch |
  | cap | hat | 532 | a crown with a separate rigid brim |
  | glasses | eyewear | 110 | a front and two hinged temples, 3 rigid groups |
  | shoes | footwear | 2,088 | a toe box, a separate sole and a 4 cm heel |

  Every one is closed, and none has a vertex inside its body. The closest is the adult's glasses, 2.6 mm off the
  face; the closest cloth is the infant's tops, 2.9 mm off the skin.
  Openings, pieces, buttons, the legs' gap, the heel on the ground and the eyewear's groups are checked per band.
  `test-garments-<band>.png` shows each garment front and turned; `test-outfits.png` shows a shirt, trousers, cap,
  glasses and shoes on all four bodies. Every body wears the base layer.
- **The reference bodies (0.7)**, `reference-bodies/<band>.glb`, by `tools/human/wardrobe/export_refs.mjs`: the body,
  the base layer and the 37 landmarks as empty nodes, in metres, +Y up, facing +Z. 546 KB each.
- **Not needed: 0.4's stub body.** Adam's core exists.

## 7. Kobina's answers at 0.8 (21 Nov 2026)

1. **Print shares: 1 in 40, on the Wardrobe's path.** When the Wardrobe dresses the street, 1 man in 40 and 1 woman
   in 40 wear a print outfit. Clay's own shares (`clothing.ts`, `ped.rs`) stay as they are; he chose not to edit Clay
   for this. ADR-0015, PROMPT W15.
2. **Every model on the drive was bought; use them all.** That includes the four listed "not for sale" and the five
   with no page. Brand shoes are used now, with their branding removed later. The 16 empty zips are listed in
   `catalogue.md` §3, for him to download again.
3. **The Wardrobe is a dock tab in the Adam window, in the bottom-left group** (beside Presets), not in the
   People window's Clothes mode. PROMPT §12.
4. **Hats: hide inside, keep below.** Hair inside a hat's crown is hidden and drawn as the scalp map. Hair below the
   rim stays, pressed down at the rim, so anyone can wear a hat. PROMPT Q3 and G5, `authoring-guide.md` §10.
5. **The remesh tool's keep-UV mode: yes.** It is being built in its own session in `~/WebstormProjects/remesh`.
6. **`contract.ts`'s `baseLayerRequired(NaN)`: fixed in Phase A3**, as its task now says.

## Credits (pictures in `phase-0/`)

- "Men Regular Apparel Fit Sporty T-Shirt" and "Women Fashionable Woven Pant" by BINARYCLOTH
  (sketchfab.com/binaryclothofficial), CC-BY-4.0.
- MakeHuman `male_casualsuit01` and `female_casualsuit01`, CC0 (Data Collection AB, Joel Palmius, Jonas Hauquier).
- The test garments are ours, made by `test_garments.mjs`.
