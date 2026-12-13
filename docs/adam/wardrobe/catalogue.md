# The Wardrobe's catalogue: sources, categories and test models

21 Nov 2026. This lists every garment source the Wardrobe has, and what it is good for. The order of work is
**casual, then office and formal, then traditional** (ADR-0015).

The machine-readable lists:

- `sources/makehuman-clothes.json`: all 429 MakeHuman assets, each with its pack, licence and author (from the pack
  page, the licence of record), triangle count, tags and use.
- `sources/fabrics.json`: 182 CC0 fabrics and leathers, each with its real-world tile size where the source gives one.

The raw downloads are on the external drive (`tools/human/sources.py`, ADR-0015 §Storage). Nothing here is packed yet.
Packing is the importer's job (Phase H), with an `ATTRIBUTION.md` line for every CC-BY asset.

## 1. MakeHuman's clothing packs, sorted

The 34 packs were downloaded on 21 Nov 2026. They hold 429 garments, shoes and accessories, all made on hm08 (our
base mesh). Under 18, only the categories marked "yes" are offered.

| Use | Assets | CC0 | CC-BY | Under 18 |
|---|---|---|---|---|
| casual | 123 | 37 | 86 | yes |
| formal (office, evening) | 39 | 13 | 26 | yes |
| traditional | 5 | 1 | 4 | yes |
| sport | 17 | 1 | 16 | yes |
| work (uniforms, overalls) | 6 | 0 | 6 | yes |
| accessory (glasses, gloves, jewellery) | 55 | 22 | 33 | yes |
| base (plain underwear, socks) | 9 | 6 | 3 | over the base layer |
| swim | 22 | 0 | 22 | no, not in v1 |
| adult-only underwear (lingerie, stockings) | 36 | 17 | 19 | **never** |
| costume (superhero, fantasy, sci-fi, historical, disco) | 101 | 51 | 50 | not in v1 |
| military | 7 | 2 | 5 | not in v1 |
| **never** (others' characters, slogans) | 9 | 6 | 3 | never |

**Licences.** Use the pack page's per-asset licence, not the zip's name or the file header:

- `underwear02_cc0.zip` holds 28 CC-BY assets, so it is filed under the CC-BY source.
- 49 `.mhclo` headers still say AGPL3, from before MakeHuman's 2020 relicensing. Their pages say CC0 or CC-BY. The
  JSON notes each one.

**Never** (whatever the licence):

- MAGA-Hat (political slogan);
- Spider Gwen and doc_ock_glasses (Marvel);
- Rei_Ayanami (Evangelion);
- Deathnote;
- chapulin_colorado (El Chapulín Colorado);
- Yoko_Tsuno (a comic character);
- MJ-Shoes (Michael Jackson);
- mariaskirt (tagged as a Sonic character).

**Age.** Every MakeHuman garment is made on an adult body. For the teen band they are graded down. Infant and child
garments come from our own or graded sources (ADR-0015).

## 2. The first sets

Each candidate's triangles are those of its OBJ. Over §13.1's budget means it is remeshed, with the keep-UV mode for
cloth. "Drive" items are Kobina's own (§3).

### Casual (first)

| Category | Candidates |
|---|---|
| T-shirt, polo | `T-shirt_basic_tucked` (CC0, 1,350), `Polo t-shirt` (CC0, 2,053), `mens_teeshirt1j` (CC-BY, 10,281), `crude_male_shirt` and `CrudeFemaleTshirt` (CC0); drive: BINARYCLOTH sporty tee (CC-BY), Men Color Block Tee, Men Tie-Dye T-Shirt, Women Classic Fashion Top |
| Tank, vest | `Tank_Keyhole_Neck` (CC0), `mens_tanks_elv1f` (CC-BY), `Tank_Top_01` (CC-BY); drive: `tank_top.glb` (CC-BY), Jazz Tank Top, MEN Relaxed Fit sports vest |
| Shirt (short sleeve, open) | `mens_shirt_untuck_elvbhp1f` (CC-BY); drive: Men Short Sleeve Oversized Retro Shirt, Men Floral Printed Beach Shirt, Men Hawaiian AOP Shirt |
| Sweatshirt, hoodie, sweater | `ladieshoodiedown1` (CC-BY, 9,787), `Worn out sweater` (CC-BY), `Knitted_Sweater_01` and `_02` (CC-BY), `Sweater_Fisherman` (CC0); drive: Men Color Block Sweatshirt, Zip-up Hoodie Unzipped (191k triangles: remesh) |
| Jeans, trousers | `male-classic-jeans` (CC-BY, 2,295), `Tightjeans`, `F_Trousers_01` and `M_Trousers_01` (CC-BY), `cargo_pants` (CC0, only 196 triangles), `Pants_Wool` (CC0); drive: Black Baggy Jeans, `women_fashionable_woven_pant.glb` (CC-BY) |
| Shorts | `jean_shorts` (CC0), `ShortJeans` and `elvs_male_shorts1` (CC-BY); drive: Men's Cargo Shorts, Men Basic Cargo Short, Men Basketball Shorts, Men Gym Shorts |
| Skirt, dress | `Skirt_Full_Long` and `Mini_Skirt_01` (CC0), `JeansSkirt` and `miniskirt` (CC-BY), `Dress_Knee_Halter` (CC0), `F_Dress_02` and `F_Dress_11` (CC-BY), `elv_simple_fashiondress1a` (CC-BY); drive: `brown_dress_and_skirt.glb` (CC-BY), Women Classic Solid Mini Skirt, Female Lace Trim Slit Skirt |
| Shoes | `sneakers` (CC-BY, 9,042), `Sneakers` (CC-BY, 778), `maleflipflops1` (CC-BY), `DUDoc_sandals1` (CC-BY), `Flats_ballet` and `Boots_Ankle` (CC0); drive: `sneaker_shoe.glb` (CC-BY), Slide Sandals Unisex, Women's Flip Flops, Mary Janes flats |
| Socks | `CrudeLowSocks` and `CrudeHighSocks` (CC0) |
| Head | `newsboy_cap` (CC0), `elvs_beanie_slouch` (CC-BY), `Fishing_Hat_01` (CC-BY, a bucket hat), `elvs_male_flat_cap1` (CC-BY); drive: `Cap_5_MB` (CC-BY) |
| Eyewear | `Sagerfrog's Glasses 01`–`04` and `m_opticals01` (CC0), `Sport-Sunglasses` and `ladies_sunglass1` (CC-BY); drive: `sunglasses_pack.glb` |

### Office and formal (second)

| Category | Candidates |
|---|---|
| Suits (jacket, shirt and tie, trousers) | `Suit3`, `Suit_Double_Breasted`, `Jacket_Tie_Pants`, `Fem_Suit`, `Fem_Suit2`, `Fem_Suit_Double_Breasted` (all CC0, suits01); `M_Suit_01` (CC-BY); the system assets' 2 elegant suits (CC0) |
| Shirts and trousers | `mens_shirt_tie_tuck_elv1f`, `mens_trouser_f_elv1` (CC-BY) |
| Jackets | drive: Men Classic Houndstooth Blazer (75k triangles: remesh) |
| Dresses, skirts | `F_Dress_01`, `_03`–`_10` (CC-BY, tagged elegant), `Dress_Shift` and `Dress_Midi_Halter` (CC0), `Cocktaildress`, `EveningGown`, `elvs_gored_midiskirt1`, `Coat` (CC-BY) |
| Shoes | `Shoes_Oxford_male` and `_female`, `Shoes_Monk_Strap_male` and `_female` (CC-BY); drive: High Heel Shoes |
| Hats | `m_trilby_hat`, `cl_bowler_hat` (CC-BY); the system assets' 2 fedoras (CC0) |

### Traditional (third)

- MakeHuman has 5 traditional items, none from West Africa:
  - `F_Kimono` (CC0);
  - `Qipao` and `westernized_quipoa` (CC-BY);
  - `F_Lusekofta`, a Norwegian sweater (CC-BY);
  - `sarong_coverup1` (CC-BY).
- Ghanaian and other West African wear will be authored on the reference bodies, or bought, in its turn: kente, kaba
  and slit, batakari (fugu), agbada, kaftan. Their prints are the garment's own material, never the street's palette
  (ADR-0015).
- On the Wardrobe's street path, 1 man in 40 and 1 woman in 40 wear a print outfit (Kobina at 0.8).

## 3. Kobina's drive (`/Volumes/Arx 1T/clothing`)

**Every model on the drive was bought, and all of them are used** (Kobina, 21 Nov 2026, at 0.8). That includes the
four listed "not for sale" on Sketchfab (`MASTER_SKIRT_SLIT_TAIL`, Original Czech Cebo Shoes, Pandan Themed Crocs,
Striped Shoe) and the five with no page found (`Shoes/Shoes`, `Shoes/crocs.zip`, Bucket Hat, Piercings, Rings Pack).

- A Standard licence allows use in a game after purchase, as processed garment data, never as the original files.
- CC-BY models are credited in `ATTRIBUTION.md` when packed (`phase-0.md` §2 lists their authors).
- **Brand shoes are used now, and their branding is removed later**, before anything ships:
  - Airmax - Nike Low Poly (Pack of 10);
  - Tennis Convers;
  - `crocs.glb` and Pandan Themed Crocs;
  - `vans.glb`;
  - `puma_shoe_purple_3d_scan.glb`.
- **The "Fabric" zips** are 41k-vertex swatch models, not tiling textures. The CC0 fabrics (§4) are used for cloth.

**Empty zips, 22 bytes each (failed downloads), for Kobina to download again.** *Downloaded again on 21 Nov and
unzipped in place, each into its own folder: the hooded jacket under its own name (`Men Basic Hooded Jacket/`, an OBJ
of 69,545 triangles, 25 × 31 × 14 units: inches, so remesh and convert at import), the rest beside the empty zips with
a ` (1)` suffix (`Men Fashion Sweatshirt (1)/`, an OBJ of 23,161 triangles in centimetres; each fabric a 41k-vertex
swatch OBJ, as before). The empty originals are left where they are.*

| Folder | File |
|---|---|
| Apparel | `Men Basic Hooded Jacket.zip` |
| Apparel | `Men Fashion Sweatshirt.zip` |
| Fabric | `FLEECE Seamless Fabric Texture_BCKFLE00662.zip` |
| Fabric | `FLEECE Seamless Fabric Texture_BCKFLE03059.zip` |
| Fabric | `FLEECE Seamless Fabric Texture_BCKFLE03065.zip` |
| Fabric | `INTERLOCK Seamless Fabric Texture_BCKINT03526.zip` |
| Fabric | `JACQUARD Seamless Fabric Texture_BCKJAC00856.zip` |
| Fabric | `JACQUARD Seamless Fabric Texture_BCKJAC03245.zip` |
| Fabric | `JERSEY Seamless Fabric Texture_BCKJER00451.zip` |
| Fabric | `JERSEY Seamless Fabric Texture_BCKJER00854.zip` |
| Fabric | `PLAIN Seamless Fabric Texture_BCWPLA03794.zip` |
| Fabric | `PLAIN Seamless Fabric Texture_BCWPLA03795.zip` |
| Fabric | `PLAIN Seamless Fabric Texture_BCWPLA2775.zip` |
| Fabric | `PLAIN Seamless Fabric Texture_BCWPLA2781.zip` |
| Fabric | `POPLIN Seamless Fabric Texture_BCWPOP02812.zip` |
| Fabric | `RIB Seamless Fabric Texture_BCKRIB00428.zip` |

### The Apparel replicas (27 Nov 2026)

The Sketchfab apparel in `Apparel/` is not packed as it is. Each garment is made again from our recipes, 23 variants in
`tools/human/bespoke/recipes/variants/` (Kobina: "replicate them with our recipes"):

- **Tops:** the sweatshirts (mint, two banded, teal jacquard), the tees (two yokes, tie-dye), the diagonal polo, the
  check, retro and ginkgo shirts, the bomber jacket, and the tanks (men's sporty mesh; women's brushstroke, two sporty
  and a yoga tank).
- **Bodycon:** two mini skirts (leather, white), the polka-dot mini, and the bodycon dresses at hip, knee and full
  length. Each dress's hem moves both ways from its length (`hemLength`).
  - The bodycon taper (`hang.ts BODYCON_TAPER`) reaches only to the crotch; below it, the pencil's `TAPER` applies.
  - The knee dress's hem sits 3 cm up, at the top of the knee, and it has no back vent.
  - The full-length dress has no side slit.
  - These three were made for one fault in the editor's live cloth, fixed on 28 Nov (`runtime/live.ts`). A garment's
    inside follows its outside, found along the skin's normal. Between the legs the nearest skin is an inner calf,
    facing across, so the inside there was left hanging, held only round the hem. It fell under a long tight hem as a
    tab, kicked forward in front of the shins as a flap, or crumpled into shards by a slit. The inside now finds its
    outside along its own normal where the skin's misses. A pencil or a bodycon dress lengthened to mid-calf is level
    within 0.6 cm, and the knee dress with its back vent and the full length with a side slit hang clean. The game
    has no live cloth and was never affected.

Their useful fabrics were cut from the models' own textures into the library as `sketchfab:sf_*`
(`tools/human/bespoke/sketchfab.mjs`):

- They are marked not free and are packed only in their replicas (Kobina's answer), like Binary Cloth.
- A roughness map that comes blank is treated as missing: `ROUGH_BLANK`. Otherwise the cloth glints like plastic.
- Logos are left off.

Some things are only approximated:

- The colour blocks (yokes, bands, diagonals, side panels) are drawn by the editor over the cloth
  (`wardrobe/recolour.ts`), not cut as panels. The street draws the main colour alone.
- The tanks' halters are made as thin straps.
- The men's sporty tank has its dark yoke on the back only. The reference's front shoulder panels are not made.
- The women's sporty tanks are made in cotton jersey. In the library's melange jersey (roughness 0.56), a dark tint
  read as wet and glossy.
- There are no raglan sleeves.

The four women's tank replicas are packed for teens and adults. The adult band first failed the QA at 2.92 %
(the limit is 2 %), at the elbows: the arm swung forward through the armhole binding, as the base `women-tank`'s
does. The adult packs pass at 0.94–1.09 % with the packer's armhole correctives baked with the arms swung forward
too: the fix on `claude/amazing-meitner-53db03` (ADR-0030 amended there), which made them.

## 4. Fabrics

All are CC0, downloaded 21 Nov 2026, at 2K.

- **Poly Haven, 42 fabrics and leathers.** Each comes with colour, OpenGL normal, roughness, AO and displacement maps.
  Every one has a real size, 0.1–0.6 m a tile. They include:
  - denim ×6, cotton jersey, jersey melange, jogging melange;
  - stretch poplin, rough linen, waffle piqué;
  - poly wool herringbone, caban, corduroy, terry, velour;
  - fleeces;
  - 7 leathers and suede.

  Five of them (`book_pattern`, `fabric_pattern_05` and `_07`, `leather_red_02` and `_03`) come in colour variants
  instead of one diffuse map.
- **ambientCG, 90 fabrics and 50 leathers** (2K-JPG zips).
  - 34 give a real size, mostly 0.3–0.45 m.
  - **106 give none.** Each is sized by eye against a known weave before use.

## 5. Which models test each category

§14 asks for two models per category: one procedural fixture and one artist-made sample. The procedural fixtures are
`test_garments.mjs`'s, on all four bands. All 139 checks pass (`phase-0/check.json`). Each artist sample is chosen
because it tests something different.

| Category | Procedural fixture | Artist samples, and what each tests |
|---|---|---|
| `top.shortSleeve` | `tee` | `T-shirt_basic_tucked` (CC0, made on hm08: binding alone); BINARYCLOTH sporty tee (CC-BY, another avatar's pose and inches: the align step) |
| `top.longSleeve` | `shirt` (6 buttons on an adult, 3 on an infant), `three-quarter` | `mens_shirt_tie_tuck_elv1f` (CC-BY: tie and tuck, Q7); Zip-up Hoodie (drive: 191k triangles, the budget and remesh) |
| `top.sleeveless` | `vest` | `tank_top.glb` (CC-BY, Shift4cube); `Tank_Keyhole_Neck` (CC0) |
| `bottom.shorts` | `shorts` (legs separate below the crotch) | `jean_shorts` (CC0); Men's Cargo Shorts (drive) |
| `bottom.trousers` | `trousers` | `male-classic-jeans` (CC-BY); `women_fashionable_woven_pant.glb` (CC-BY: inches, another avatar) |
| `headwear.hat` | `cap` (crown with a separate brim) | `Cap_5_MB` (CC-BY); `Fishing_Hat_01` (CC-BY: a brimmed hat over hair, Q3) |
| `eyewear` | `glasses` (front and two hinged temples) | `Sagerfrog's Glasses 01` (CC0); `sunglasses_pack.glb` (drive: 876k triangles in 33 meshes, the split and the budget) |
| `footwear` | `shoes` (toe box, separate sole, 4 cm heel) | `Shoes_Oxford_male` (CC-BY: a dress shoe's heel); `sneakers` (CC-BY); High Heel Shoes (drive: the heel solver at its limit) |
| Layering (§8) | the test outfit (shirt, trousers, cap, glasses, shoes) | the suits01 suits (jacket over shirt over base layer) |
| Children's grading | every fixture on the infant and child bodies | none free. The first artist-made infant and child garments are ours |
