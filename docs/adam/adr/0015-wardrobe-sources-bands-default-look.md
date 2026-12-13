# ADR-0015: The Wardrobe's sources, one source per age band, and the default look

Status: proposed (Wardrobe Phase 0), for Kobina's review at task 0.8. 21 Nov 2026. His answers at 0.8, the same day,
are folded in. Reversible: it is policy and data
(`docs/adam/wardrobe/sources/*.json`, `tools/human/sources.py`), and no shipped code depends on it yet. Clay is
read, never written.

## Context

- **Kobina, 21 Nov 2026:** "People in africa dress like everywhere else in the world and add African clothing as and
  when necessary. let's start from general causal clothing, then official then traditional."
  - Clothing must fit the human at any age, as Daz Genesis clothing does.
  - He has Sketchfab models on his drive, and has since confirmed he bought the paid ones.
  - He approved downloading MakeHuman's free clothing packs and the free Poly Haven and ambientCG fabrics.
- **PROMPT.md W15** routes "wax prints (`clothLook.ts`)" into the colouring of imported garments.
- **The recon** (`wardrobe/00-recon.md` §2.4) found that Clay's default street look puts about 1 woman in 5 and 1 man
  in 25 in wax, kente or adinkra. 70% of those picks are wax. The shares are set in Clay's `clothing.ts` and `ped.rs`.
- **The research** (`wardrobe/research.md`): no engine shrinks one adult garment onto a toddler.
  - MetaHuman stores several sizes and warps from the nearest.
  - The Sims gives children and toddlers their own garments.
  - Pattern makers grade separate blocks for babies, children and teens.
- **The probe** (`wardrobe/phase-0.md` §3) showed the same: binding carries a garment from age 1 to 90, but an adult
  tee on a 1-year-old is a little dress.

## Decision

### The default look is everyday clothing

- **Order of work:** casual, then office and formal, then traditional. Each order is a category in the catalogue
  (`wardrobe/catalogue.md`).
- **Traditional wear is a category, not a palette.** That covers wax print, kente, the kaftan, the kaba and slit, and
  every other country's traditional dress. It is worn when an outfit, a scene or a person's settings call for it.
- **W15 is read this way:** an imported garment's tint slots take the street's colour palettes (`clothing.ts`). A wax
  print or other pattern is a property of a traditional garment's own material. It is never applied to casual or
  formal garments by the street's colouring.
- **The amendment to W15's text belongs to Phase A.** That phase owns the format and its registries.
- **Print shares: 1 in 40, on the Wardrobe's path** (Kobina at 0.8). When the Wardrobe dresses the street, 1 man in
  40 and 1 woman in 40 wear a print outfit (wax, kente, adinkra, smock, kaba). That includes the print chance inside
  other outfits, such as the kaftan's and the beach shirt's.
  - Clay's own shares (`clothing.ts`, `ped.rs`; the recon lists the lines) stay as they are. He chose not to edit
    Clay for this.

### One source per age band

- A garment declares the bands it supports (W11):
  - infant, 0 to under 3 (reference body: 1 year);
  - child, 3 to under 10 (6 years);
  - teen, 10 to under 18 (14 years);
  - adult, 18 and over (30 years).
- **PROMPT.md §5 gives the bands in whole years; DNA age is continuous.** So each band runs up to, not including, the
  next band's first year, and 2.5 is an infant (`wardrobe::AgeBand::of`, with cargo tests).
- **A garment carries one source mesh per band, authored or graded on that band's reference body.**
  - At fit time the character's band picks the source. An adult source is never fitted to a child.
  - A band's source can start as an automatic fit onto the band's body (the probe), then be graded by hand: hem,
    sleeve and crotch moved, ease set.
  - **A garment without a source for a band does not exist in that band.** The Wardrobe hides it there.
- **Detail sizes come from a per-band table, not from body proportions**: buttons, brims, collars, plackets and
  pockets. `BAND_DETAIL` in `test_garments.mjs` and the authoring guide §7 hold it. Fabric weave stays in world units
  (real-scale UVs, 1 UV unit = 1 m).
- **The minors safeguard is unchanged** (W12, ADR-0012). The base layer is mandatory under 18.
  `wardrobe::base_layer_required` treats a NaN age as a minor.
  - `src/human/contract.ts`'s `baseLayerRequired(NaN)` returns false. That fails open; Phase A3 should fix it, since
    it owns `Outfit` validation.

### Sources, in order

1. **MakeHuman's clothing packs** (`makehuman-clothes-cc0`, `makehuman-clothes-ccby`), plus the 20 clothes in the
   system assets.
   - They are made on hm08, our base mesh, so they need no aligning.
   - **The licence of record is the pack page's per-asset table, not the zip's name or the file header.**
     `underwear02_cc0.zip` holds 28 CC-BY assets. 49 `.mhclo` headers still say AGPL3, from before MakeHuman's 2020
     relicensing, while their pages say CC0 or CC-BY.
   - Every CC-BY asset that is packed gets its line in `ATTRIBUTION.md`, with its author from the page.
2. **Kobina's Sketchfab models, all bought** (21 Nov 2026).
   - That includes the four listed "not for sale" and the five with no page found: at 0.8 he said they were bought,
     and to use them all.
   - A Standard-licence model is used only as processed garment data inside the game, never redistributed as the
     original files.
3. **CC-BY models on the drive**, credited.
4. **Our own garments**, where nothing above fits:
   - children's garments by band;
   - basics made from the body, as the base layer is;
   - garments authored on the reference bodies.
5. **Fabrics: CC0 tiling materials** from Poly Haven (42) and ambientCG (140), with their real-world sizes
   (`sources/fabrics.json`). The look comes from fabric × tint.
   - 106 ambientCG materials give no size. Each one is sized by eye before use.

### Never used

- **Other people's characters and slogans:** Marvel, Evangelion, Death Note, El Chapulín Colorado, Yoko Tsuno,
  Michael Jackson's look, Sonic, and political slogan hats. This applies whatever the licence. The catalogue marks
  these assets `never`.
- **Brand shoes are used now; their branding goes later** (Kobina at 0.8): Nike Air Max, Converse, Crocs, Vans and
  Puma. Their logos and distinctive design are removed before anything ships, and the catalogue flags each one.
- **Lingerie and "adult-only underwear"** are never offered to a body under 18. They are not in v1 at all.

### Storage

- The downloads are large (10.7 GB), and the internal disk had 16 GiB free. They live on Kobina's external drive
  under `/Volumes/Arx 1T/clothing/_sources/<id>/download/`, and `.cache/sources/<id>` is a symlink to that folder.
- `sources.py --check` needs the drive mounted.
- Nothing from them is in git. Packed garments will carry only processed data.

## Consequences

- An infant's or child's version of a garment costs authoring or grading time. Some garments will be adult and teen
  only, and the Wardrobe says so rather than shrinking them.
- The first casual and formal sets come mostly from MakeHuman: adult and teen, after alignment checks. Children's
  sets come from our own or graded sources.
- Traditional wear has almost no free source: MakeHuman has 5 items (kimono, qipao ×2, Norwegian sweater, sarong) and
  nothing West African. It will be authored or bought, in its turn.

## Open

- **16 zips on the drive are empty** (failed downloads). Kobina will download them again (`catalogue.md` §3).
- Whether the base layer's look (vest and shorts) should become a choice of plain underwear garments by band. It
  stays mandatory either way.
