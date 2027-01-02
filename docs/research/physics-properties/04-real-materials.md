# 04. What Accra is made of, in measured numbers

Read on 27 Dec 2026. The same figures as data: [materials-measured.json](materials-measured.json).

**How to read it**

- A link beside a number means that page, paper or abstract was opened. Links to `doi.org` for block weights and laboratory
  sandcrete were read as open full text; the steel-on-concrete, laterite block, fibre cement, foam, Kaduna, Abuja, bottle,
  skull, goat and road barrier figures were read as **abstracts only**.
- *Stand-in* means nothing was found for that material and the nearest measured thing is used. "Derived" is our sum.
- Where a source gives a range, the table shows the range and the JSON holds its middle.
- "How it goes" and any sound word without a link are common knowledge: **unverified**.
- **Grip belongs to a pair.** Each grip cell names both sides where it is not the material on concrete. Tyre and rubber
  figures are for the ground, not for a crate sliding over it.
- **Bounce belongs to a pair too**, and falls with speed and size. The rock figures come from rockfall design tables, the
  ball figures from an [informal school test](https://hypertextbook.com/facts/2006/restitution.shtml) dropped 92 cm.

## The short of it

1. **Walls here are far weaker than concrete.** Factory blocks in Kano averaged 0.43 MPa
   ([study](https://zenodo.org/records/5555723/files/D6744049420.pdf)), against 20 to 40 for concrete
   ([table](https://www.engineeringtoolbox.com/concrete-properties-d_1223.html)). A wall should crumble where a column stands.
2. **Ghanaian blocks look close to solid.** 125 and 150 mm blocks weigh 25.4 and 30.3 kg and the usual size is given as
   225 × 450 mm ([study](https://doi.org/10.3390/ijerph22111689)): about 2000 kg/m³ of outside volume, derived.
3. **How long a thing rings separates materials best.** Struck plates lose energy in the order steel, glass, wood,
   plexiglass, and are heard for at least 0.98 s, 0.47 to 0.98 or more, 0.16 to 0.30 and 0.10 to 0.17 s. The paper cut every
   recording at 1 s, so 0.98 is a floor and steel rings for longer
   ([Giordano and McAdams](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)).
4. **A breakaway street light costs a car about 18 to 34 kJ**, derived from pendulum tests; one bad test took nearly all
   the pendulum had ([FHWA 1977](https://rosap.ntl.bts.gov/view/dot/67566/dot_67566_DS1.pdf)).
5. **No strength or friction test from Accra itself was found.** Ghana gives us one laboratory mix and the block weights.

## 1. Walls and structures

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Sandcrete block, as sold | about 2000, derived from Ghanaian block weights ([source](https://doi.org/10.3390/ijerph22111689)) | *stand-in:* 0.6 to 0.7, masonry on brick ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | *stand-in:* 0.432, mean of Kano factories ([source](https://zenodo.org/records/5555723/files/D6744049420.pdf)), compressive | *stand-in:* dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | cracks and crumbles to lumps and sand |
| Sandcrete, laboratory 1:6 mix | 2268 ([source](https://doi.org/10.1038/s41598-024-55031-7)) | *stand-in:* 0.6 to 0.7, masonry on brick ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | 12.14 ([source](https://doi.org/10.1038/s41598-024-55031-7)), compressive | *stand-in:* dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | cracks, then breaks in lumps |
| Reinforced concrete | 2240 to 2400 ([source](https://www.engineeringtoolbox.com/concrete-properties-d_1223.html)) | 0.6 to 0.85, rubber on it ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | 0.45 to 0.75, rubber on it ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | 20 to 40 ([source](https://www.engineeringtoolbox.com/concrete-properties-d_1223.html)), compressive | dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | cracks and spalls; the bars bend and hold it |
| Cement render | *stand-in:* 2268, laboratory sandcrete ([source](https://doi.org/10.1038/s41598-024-55031-7)) | *stand-in:* 0.6 to 0.7, masonry on brick ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | *stand-in:* 12.14, laboratory sandcrete ([source](https://doi.org/10.1038/s41598-024-55031-7)), compressive | *stand-in:* dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | cracks and falls off in flakes |
| Laterite or earth wall | 1600, rammed earth ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.6 to 0.7, masonry on brick ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.30 to 0.33, rock on firm soil ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | 1.35, stabilised laterite block ([source](https://doi.org/10.5937/grmk2600021f)), compressive | not found | crumbles to dust and clods |
| Burnt brick wall | 1600, brickwork in mortar ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | 0.6 to 0.7, masonry on brick ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | 7, common brickwork ([source](https://www.engineeringtoolbox.com/compression-tension-strength-d_1352.html)), compressive | *stand-in:* dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | splits along joints; bricks snap |
| Natural stone (granite) | 2650 to 2750 ([source](https://en.wikipedia.org/wiki/Granite)) | *stand-in:* 0.6 to 0.7, masonry on brick ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | 0.53, rock on clean hard bedrock ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | 130 (another source: above 200) ([source](https://www.engineeringtoolbox.com/compression-tension-strength-d_1352.html)), compressive | not found | chips, splits when hit very hard |
| Precast kerb | 2300 ([source](https://media.marshalls.co.uk/image/upload/v1523958001/Charnwood_125_x_255_Kerb_French_Grey_Datasheet.pdf)) | 0.6 to 0.85, rubber on it ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | 0.45 to 0.75, rubber on it ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | 3.5 ([source](https://media.marshalls.co.uk/image/upload/v1523958001/Charnwood_125_x_255_Kerb_French_Grey_Datasheet.pdf)), flexural | *stand-in:* dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | chips at the edge, snaps across |
| Jersey barrier | *stand-in:* 2240 to 2400, concrete ([source](https://www.engineeringtoolbox.com/concrete-properties-d_1223.html)) | 0.6 to 0.85, rubber on it ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | 0.45 to 0.75, rubber on it ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | *stand-in:* 20 to 40, concrete ([source](https://www.engineeringtoolbox.com/concrete-properties-d_1223.html)), compressive | *stand-in:* dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | slides and tips first; corners spall |
| Ceramic (porcelain) tile | 2258 ([source](https://cdn.shopify.com/s/files/1/0535/4871/2136/files/Porcelain_Tile_Technical_Data_Sheet.pdf)) | not found | not found | 0.57 ([source](https://cdn.shopify.com/s/files/1/0535/4871/2136/files/Porcelain_Tile_Technical_Data_Sheet.pdf)) | 52.89 ([source](https://cdn.shopify.com/s/files/1/0535/4871/2136/files/Porcelain_Tile_Technical_Data_Sheet.pdf)), flexural | not found | shatters into sharp shards |
| Terrazzo | 2400 to 2600 ([source](https://worktoplibrary.co.uk/wp-content/uploads/2023/01/Agglotech-terrazzo-marble-cement-Technical-Datasheet.pdf)) | *stand-in:* 0.75, rubber heel on marble ([source](https://nvlpubs.nist.gov/nistpubs/jres/40/jresv40n5p339_A1b.pdf)) | not found | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | above 8 ([source](https://worktoplibrary.co.uk/wp-content/uploads/2023/01/Agglotech-terrazzo-marble-cement-Technical-Datasheet.pdf)), flexural | *stand-in:* dull, very short: loss factor 0.02 to 0.05 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | cracks and chips |

**The spread in sandcrete is the finding.** Pick by quality of building, not one number.

| Where | Compressive strength, MPa |
|---|---|
| Kaduna, Nigeria | 0.21 to 0.62, at 1286 to 1537 kg/m³ ([abstract](https://doi.org/10.4314/njt.v43i4.3)) |
| Kano, Nigeria | 0.287 to 0.488, mean 0.432 ([study](https://zenodo.org/records/5555723/files/D6744049420.pdf)) |
| Isoko, Nigeria | 0.653 to 1.203 ([study](https://dergipark.org.tr/en/download/article-file/1090891)) |
| Kaura, Abuja | 0.68 to 3.06, ten factories ([abstract](https://azojete.com.ng/index.php/azojete/article/download/1019/588)) |
| Warri, Nigeria | 0.76 to 3.42, ten producers ([study](https://dergipark.org.tr/en/download/article-file/3532961)) |
| Ghana, laboratory 1:6 mix | 12.14 ([study](https://doi.org/10.1038/s41598-024-55031-7)) |
| Ghana Standard GS 766, minimum | 2.8 ([same study](https://doi.org/10.1038/s41598-024-55031-7)) |

Kumasi blocks were tested in 2004 and quality was found to vary by maker
([abstract](https://doi.org/10.1061/(ASCE)1076-0431%282004%2910:2%2853%29)); its strength figures were not readable.

Other useful figures:

- Concrete in tension holds only 2 to 5 MPa ([table](https://www.engineeringtoolbox.com/concrete-properties-d_1223.html)), and
  its resistance to a running crack is 0.2 to 1.4 MPa·√m ([table](https://en.wikipedia.org/wiki/Fracture_toughness)).
- A 125 × 255 mm kerb unit weighs 69 kg ([maker](https://media.marshalls.co.uk/image/upload/v1523958001/Charnwood_125_x_255_Kerb_French_Grey_Datasheet.pdf)).
- A 9.1 m road barrier section weighs 6205 kg ([abstract](https://rosap.ntl.bts.gov/view/dot/87468/dot_87468_DS1.pdf)): about 680 kg
  a metre, derived. It is the American F shape, a stand-in for Accra's.
- Hollow blocks are about one third empty ([Wikipedia](https://en.wikipedia.org/wiki/Sandcrete)).
- Energy to knock down a sandcrete wall: not found.

## 2. Roofs and sheet

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Aluzinc roofing sheet | *stand-in:* 7820 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | not found | 550, G550 grade ([source](https://www.globalroofs.co.za/_files/ugd/5265be_a3d31204398a48529911788c8ece2b27.pdf)), yield | *stand-in:* rings long: loss factor 0.0003 to 0.001 on struck plates ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | dents, creases, tears at the screws |
| Aluminium roofing sheet | 2800 ([source](https://archive.nptel.ac.in/content/storage2/courses/112104040/lecture9/9_6.htm)) | *stand-in:* 0.61, aluminium on mild steel ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | not found | 110 ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), tensile | can ring long: loss factor 0.0001 to 0.02 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | dents easily, creases, tears |
| Corrugated galvanised iron ("zinc") | *stand-in:* 7820 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | not found | *stand-in:* 250, structural steel ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), yield | *stand-in:* rings long: loss factor 0.0003 to 0.001 on struck plates ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | dents, creases, tears where rusted |
| Asbestos or fibre cement sheet | *stand-in:* 1019 to 1963, laboratory fibre cement ([source](https://doi.org/10.34118/jbms.v8i2.1333)) | not found | not found | not found | *stand-in:* 22.37, best laboratory mix ([source](https://doi.org/10.34118/jbms.v8i2.1333)), flexural | not found | snaps suddenly; a person can fall through |
| Clay or concrete roof tile | *stand-in:* 2000, hard brick ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.6 to 0.7, masonry on brick ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.37 to 0.42, rock on smooth hard surfaces ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | *stand-in:* 2.8, hard brick ([source](https://www.engineeringtoolbox.com/compression-tension-strength-d_1352.html)), tensile | not found | snaps and shatters |
| Polycarbonate sheet | 1200 to 1220 ([source](https://en.wikipedia.org/wiki/Polycarbonate)) | not found | not found | not found | 55 to 75 ([source](https://en.wikipedia.org/wiki/Polycarbonate)), tensile | *stand-in:* dull click: loss factor 0.025 to 0.041 (plexiglass) ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | bends and dents, very hard to break |

- **One Ghanaian roofing paper is not usable as printed.** It gives sheet strengths of 27 to 50 MPa
  ([paper](https://www.djes.info/index.php/djes/article/download/958/812)); steel sheet is in the hundreds
  ([G550 data](https://www.globalroofs.co.za/_files/ugd/5265be_a3d31204398a48529911788c8ece2b27.pdf)). Left out.
- Fibre cement roofs are safety tested by dropping a 45 kg bag on them
  ([maker](https://cdn.shopify.com/s/files/1/0653/7461/7853/files/FF_Fibre_Cement_Datasheet.pdf)). Asbestos cement sheets are 4.5 to
  6 mm thick ([Wikipedia](https://en.wikipedia.org/wiki/Asbestos_cement)). Strength of old Accra sheets: not found.
- The ring figures are for thick plates. A screwed, overlapped, rusty roof rattles and dies sooner; not measured.

## 3. Timber and light build

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Wawa | 380 ([source](https://www.wood-database.com/obeche/)) | 0.62, wood on concrete ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.2, wet wood on wood ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.603, wooden ball on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 59.8 ([source](https://www.wood-database.com/obeche/)), flexural | *stand-in:* knock, short: loss factor 0.018 to 0.022 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | dents easily, snaps with splinters |
| Odum (iroko) | 660 ([source](https://www.wood-database.com/iroko/)) | 0.62, wood on concrete ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.2, wet wood on wood ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.603, wooden ball on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 97.1 ([source](https://www.wood-database.com/iroko/)), flexural | *stand-in:* knock, short: loss factor 0.018 to 0.022 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | cracks along the grain, splinters |
| Plywood | 400 to 600 ([source](https://www.engineeringtoolbox.com/timber-mechanical-properties-d_1789.html)) | 0.62, wood on concrete ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.2, wet wood on wood ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.603, wooden ball on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 34 to 43 ([source](https://www.engineeringtoolbox.com/timber-mechanical-properties-d_1789.html)), flexural | *stand-in:* knock, short: loss factor 0.018 to 0.022 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | bends, then tears in layers |
| Bamboo | 500 to 850 ([source](https://www.wood-database.com/bamboo/)) | *stand-in:* 0.62, wood on concrete ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.2, wet wood on wood ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.603, wooden ball on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 76 to 168.6 ([source](https://www.wood-database.com/bamboo/)), flexural | *stand-in:* knock, short: loss factor 0.018 to 0.022 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | bends far, then splits lengthways |
| Thatch | *stand-in:* about 75, derived from UK roofs ([source](https://www.thatchadvicecentre.co.uk/?p=185)) | not found | not found | not found | not found | not found | pulls apart, scatters, burns |
| Shipping container steel | *stand-in:* 7820 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | not found | 340 ([source](https://en.wikipedia.org/wiki/Weathering_steel)), yield | *stand-in:* rings long: loss factor 0.0003 to 0.001 on struck plates ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | dents and creases, rarely tears |
| Kiosk metal sheet | *stand-in:* 7820 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | not found | *stand-in:* 250 ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), yield | *stand-in:* rings long: loss factor 0.0003 to 0.001 on struck plates ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | dents, buckles, seams open |

- Hardness (force to press a steel ball in): wawa 1960 N ([source](https://www.wood-database.com/obeche/)), odum 5310 N
  ([source](https://www.wood-database.com/iroko/)).
- Thatch weight is a UK roof's: about 34 kg/m² ([source](https://www.thatchadvicecentre.co.uk/?p=185)) over 450 mm of straw
  ([source](https://eamta.co.uk/media/xudi45kv/backup-of-build-norfolk-leaflet2-copy.pdf)).

## 4. Ground

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Asphalt | 2360 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | 0.75, tyre sliding (peak 0.80 to 0.90) ([source](https://hpwizard.com/tire-friction-coefficient.html)) | 0.45 to 0.60, tyre sliding ([source](https://hpwizard.com/tire-friction-coefficient.html)) | 0.40, rock ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | scrapes; breaks up at the edges |
| Laterite road | *stand-in:* 1600, rammed earth ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.65, tyre sliding on earth road ([source](https://hpwizard.com/tire-friction-coefficient.html)) | *stand-in:* 0.40 to 0.50, tyre on wet earth road ([source](https://hpwizard.com/tire-friction-coefficient.html)) | *stand-in:* 0.30 to 0.33, rock on firm soil ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | ruts, dusts when dry, slicks when wet |
| Sand, dry | 1555 ([source](https://www.engineeringtoolbox.com/dirt-mud-densities-d_1727.html)) | *stand-in:* 0.36 to 0.44, sealed road with sand on it ([source](https://repository.up.ac.za/handle/2263/32259?show=full)) | not found | *stand-in:* 0.28 to 0.30, rock on soft soil ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | gives way and flows |
| Sand, wet | 1905 ([source](https://www.engineeringtoolbox.com/dirt-mud-densities-d_1727.html)) | not found | not found | *stand-in:* 0.28 to 0.30, rock on soft soil ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | packs, holds a print |
| Clay soil | 1600 (wet 1760) ([source](https://www.engineeringtoolbox.com/dirt-mud-densities-d_1727.html)) | *stand-in:* 0.65, tyre sliding on earth road ([source](https://hpwizard.com/tire-friction-coefficient.html)) | *stand-in:* 0.40 to 0.50, tyre on wet earth road ([source](https://hpwizard.com/tire-friction-coefficient.html)) | *stand-in:* 0.28 to 0.30, rock on soft soil ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | clods when dry, smears when wet |
| Grass | *stand-in:* 1280, loam ([source](https://www.engineeringtoolbox.com/dirt-mud-densities-d_1727.html)) | 0.35, car tyre ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | 0.25, rock on soil with plants ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | tears up in turf |
| Gravel | 1680 (wet 2000) ([source](https://www.engineeringtoolbox.com/dirt-mud-densities-d_1727.html)) | 0.55, tyre sliding (peak 0.60) ([source](https://hpwizard.com/tire-friction-coefficient.html)) | not found | *stand-in:* 0.28 to 0.30, rock on soft soil ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | scatters |
| Mud | 1730 flowing, 1840 steady ([source](https://www.engineeringtoolbox.com/dirt-mud-densities-d_1727.html)) | not found | *stand-in:* 0.40 to 0.50, tyre on wet earth road ([source](https://hpwizard.com/tire-friction-coefficient.html)) | *stand-in:* 0.28 to 0.30, rock on soft soil ([source](https://www.rocscience.com/help/rocfall/documentation/slope/materials/reference-tables/rocscience-coefficient-of-restitution-table-in-rocfall)) | not found | not found | splashes and sticks |

| Tyre on | Dry, peak / sliding | Wet, peak / sliding | Rolling drag |
|---|---|---|---|
| Asphalt | 0.80 to 0.90 / 0.75 | 0.50 to 0.70 / 0.45 to 0.60 | 0.013 |
| Concrete | 0.80 to 0.90 / 0.75 | 0.80 / 0.70 | 0.013 |
| Gravel | 0.60 / 0.55 | not found | 0.02 rolled |
| Earth road | 0.68 / 0.65 | 0.55 / 0.40 to 0.50 | 0.05 unpaved |
| Sand | not found | not found | 0.30 |

All from [one tyre table](https://hpwizard.com/tire-friction-coefficient.html). Checks against it:

- South African dry gravel roads measured 0.53 to 0.63; a sealed road with sand on it 0.36 to 0.44
  ([abstract](https://repository.up.ac.za/handle/2263/32259?show=full)). No laterite road test was found.
- Another table gives rubber on wet asphalt as low as 0.25 ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)).
- **Shoes**, heel on dry marble: rubber 0.81 down to 0.75, leather 0.46 down to 0.35 as the load rises
  ([NBS 1948](https://nvlpubs.nist.gov/nistpubs/jres/40/jresv40n5p339_A1b.pdf)). The paper says many floors turn hazardous when wet.
  Shoes on laterite, sand and mud: not found.
- **Heaps** settle at 35° for dry sand, 40° for gravel, 45° for clay ([table](https://www.engineeringtoolbox.com/dumping-angles-d_1531.html)).

## 5. Metals and street things

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Mild steel | 7820 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.597, steel ball on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 250 ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), yield | rings long: loss factor 0.0003 to 0.001 on struck plates ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | dents and bends, tears last |
| Cast iron | 7200 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.597, steel ball on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 200 ([source](https://en.wikipedia.org/wiki/Tensile_strength)), tensile | duller than steel: loss factor about 0.01 ([source](https://archive.nptel.ac.in/content/storage2/courses/112104040/lecture9/9_6.htm)) | cracks and snaps, does not bend |
| Galvanised steel pole | *stand-in:* 7820 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | not found | *stand-in:* 250 ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), yield | *stand-in:* rings long: loss factor 0.0003 to 0.001 on struck plates ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | bends at the base or shears its bolts |
| Aluminium | 2800 ([source](https://archive.nptel.ac.in/content/storage2/courses/112104040/lecture9/9_6.htm)) | *stand-in:* 0.61, aluminium on mild steel ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | not found | 110 ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), tensile | can ring long: loss factor 0.0001 to 0.02 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | dents and bends, then tears |
| Chain-link fence | *stand-in:* 7820 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.57, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | *stand-in:* 0.65, steel on concrete ([source](https://doi.org/10.1061/%28ASCE%290733-9445%281985%29111:3%28505%29)) | not found | *stand-in:* 250 ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), yield | *stand-in:* rings long: loss factor 0.0003 to 0.001 on struck plates ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | stretches and sags, wires part |

**Poles hit in crash tests** (energies derived from the speeds; they include crushing the pendulum's nose and moving the pole)

| Pole | Result |
|---|---|
| 10.7 m steel, 168 kg, slip base; about 1 t pendulum at 9.3 m/s | leaves at 5.0 to 7.1 m/s: about 18 to 34 kJ lost ([FHWA 1977](https://rosap.ntl.bts.gov/view/dot/67566/dot_67566_DS1.pdf)) |
| The same type, worst test | 9.4 down to 0.8 m/s: about 45 kJ ([same](https://rosap.ntl.bts.gov/view/dot/67566/dot_67566_DS1.pdf)) |
| Aluminium pole on a cast transformer base, car test | push of 1420 and 2020 lb-s, 6.3 and 9.0 kN·s ([FHWA](https://rosap.ntl.bts.gov/view/dot/67565/dot_67565_DS1.pdf)) |
| 44 breakaway devices, 1800 lb car | only 10 met the limit on lost speed; 25 lost the car over 7.6 m/s ([summary](https://rosap.ntl.bts.gov/view/dot/68316/dot_68316_DS1.pdf)) |

These are American poles built to break away. **For Accra's fixed steel and concrete poles, and for wooden utility poles, no
breaking energy was found.** A fixed pole should stop the car.

## 6. Glass and plastics

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Window glass (annealed) | 2520 ([source](https://en.wikipedia.org/wiki/Soda%E2%80%93lime_glass)) | *stand-in:* 0.5 to 0.7, glass on metal ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.658, marble on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 41 (14 to 175 across glasses) ([source](https://en.wikipedia.org/wiki/Tensile_strength)), tensile | clear, medium ring: loss factor 0.0015 to 0.0045 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | breaks into long sharp shards ([source](https://en.wikipedia.org/wiki/Toughened_glass)) |
| Tempered glass | *stand-in:* 2520, ordinary glass ([source](https://en.wikipedia.org/wiki/Soda%E2%80%93lime_glass)) | *stand-in:* 0.5 to 0.7, glass on metal ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.658, marble on concrete ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | at least 69 ([source](https://en.wikipedia.org/wiki/Toughened_glass)), surface compression | clear, medium ring: loss factor 0.0015 to 0.0045 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | bursts whole into small blunt lumps ([source](https://en.wikipedia.org/wiki/Toughened_glass)) |
| Laminated windscreen | *stand-in:* 2520, ordinary glass ([source](https://en.wikipedia.org/wiki/Soda%E2%80%93lime_glass)) | *stand-in:* 0.5 to 0.7, glass on metal ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | not found | *stand-in:* 41, annealed glass ([source](https://en.wikipedia.org/wiki/Tensile_strength)), tensile | *stand-in:* clear, medium ring: loss factor 0.0015 to 0.0045 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | cracks like a web, stays in one piece ([source](https://en.wikipedia.org/wiki/Laminated_glass)) |
| PET bottle | 1380 ([source](https://en.wikipedia.org/wiki/Polyethylene_terephthalate)) | not found | not found | not found | 55 to 75 ([source](https://en.wikipedia.org/wiki/Polyethylene_terephthalate)), tensile | *stand-in:* dull click: loss factor 0.025 to 0.041 (plexiglass) ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | crumples; splits only from a high drop |
| HDPE jerrycan (Kufuor gallon) | 930 to 970 ([source](https://en.wikipedia.org/wiki/High-density_polyethylene)) | *stand-in:* 0.2, polyethylene on steel ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.688, hard hollow plastic ball ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 38 (another source: 15) ([source](https://en.wikipedia.org/wiki/High-density_polyethylene)), tensile | *stand-in:* dull click: loss factor 0.025 to 0.041 (plexiglass) ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | dents and springs back, splits at a seam |
| Polytank (rotomoulded polyethylene) | 938 ([source](https://www.scgchemicals.com/uploads/tds/TDS_SCGC_LLDPE_M3804RW_Mar_2026.pdf)) | *stand-in:* 0.2, polyethylene on steel ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | not found | 20 ([source](https://www.scgchemicals.com/uploads/tds/TDS_SCGC_LLDPE_M3804RW_Mar_2026.pdf)), yield | *stand-in:* dull click: loss factor 0.025 to 0.041 (plexiglass) ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | bulges and dents, stretches, splits late |
| Plastic chair (polypropylene) | 895 to 930 ([source](https://en.wikipedia.org/wiki/Polypropylene)) | *stand-in:* 0.2, polyethylene on steel ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 0.688, hard hollow plastic ball ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 28 to 36 ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), tensile | *stand-in:* dull click: loss factor 0.025 to 0.041 (plexiglass) ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | legs bend, turn white, then snap |
| Water sachet film | *stand-in:* 910, LDPE ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | *stand-in:* 0.2, polyethylene on steel ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | not found | *stand-in:* 21, LDPE ([source](https://en.wikipedia.org/wiki/High-density_polyethylene)), tensile | not found | bursts at the seal and splashes |
| Rubber | 1100 to 1200 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | 0.6 to 0.85 ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | 0.45 to 0.75 ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.828, rubber-band ball ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | 16, uncited there ([source](https://en.wikipedia.org/wiki/Tensile_strength)), tensile | thud, no ring: loss factor 0.05 to 2 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | squashes and springs back, tears late |
| Tyre | *stand-in:* 1100 to 1200, rubber ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | 0.75 sliding, on concrete ([source](https://hpwizard.com/tire-friction-coefficient.html)) | 0.70 sliding, on concrete ([source](https://hpwizard.com/tire-friction-coefficient.html)) | *stand-in:* 0.828, rubber-band ball ([source](https://hypertextbook.com/facts/2006/restitution.shtml)) | *stand-in:* 16, rubber ([source](https://en.wikipedia.org/wiki/Tensile_strength)), tensile | thud, no ring: loss factor 0.05 to 2 ([source](https://www.comsol.com/blogs/damping-in-structural-dynamics-theory-and-sources/?setlang=1)) | bounces, rolls, punctures |
| Foam (mattress) | 30 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | not found | not found | not found | *stand-in:* 0.22, a 71 kg/m³ foam ([source](https://doi.org/10.71148/tjoc/v1i1.5)), tensile | not found | squashes, springs back, tears |

- Full bottles dropped to failure: PET 4.53 ± 0.41 m, HDPE 4.65 ± 0.81 m
  ([abstract](https://li01.tci-thaijo.org/index.php/anres/article/download/245384/167768)). A dropped bottle should rarely burst.
- A steel air-gun pellet broke glass at 1.5 to 4.6 J, from no damage to right through
  ([abstract](https://academicworks.cuny.edu/context/jj_etds/article/1172/viewcontent/JJBeach_Final_Thesis.pdf)). A small hard point needs little.
- Windscreen head tests use a 4.8 kg head at 35 km/h ([study](https://europepmc.org/article/PMC/PMC8471221)), about 227 J, derived.
- Tank plastic can stretch to nine times its length before it parts
  ([800 % elongation at break](https://www.scgchemicals.com/uploads/tds/TDS_SCGC_LLDPE_M3804RW_Mar_2026.pdf)).
- Sachets hold 500 ml ([Wikipedia](https://en.wikipedia.org/wiki/Water_sachet)). Film thickness and bursting force: not found.

## 7. Goods and organic

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Cardboard | not found | *stand-in:* 0.5 to 0.8, rubber on cardboard ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | not found | not found | not found | crushes, creases, tears; soft when wet |
| Paper | 700 to 1150 ([source](https://www.engineeringtoolbox.com/density-solids-d_1265.html)) | not found | not found | not found | not found | not found | tears, flutters |
| Fabric | not found | not found | not found | not found | not found | not found | drapes, tears |
| Yam | not found | not found | not found | not found | not found | not found | snaps across, bruises |
| Plantain | not found | not found | not found | not found | not found | not found | bends, splits, mashes |
| Tomato | not found | not found | not found | not found | not found | not found | bruises, bursts and splashes |
| Coconut | not found | not found | not found | not found | 48.5, mature shell ([source](https://bioinspired.mech.utah.edu/wp-content/uploads/sites/25/2018/06/15-Gludovatz-B.-JMBBM-2017.pdf)), tensile | not found | husk dents; the shell cracks and spills |
| Charcoal | 591, dense tropical woods ([source](https://www.scielo.br/j/aa/a/rTRdyjnRkqZy8vHwQrKHgxn)) | not found | not found | not found | not found | not found | breaks into brittle bits and black dust |
| Fish | *stand-in:* 1059, the human figure ([source](https://gwern.net/doc/biology/1977-donoghue.pdf)) | not found | not found | not found | not found | not found | flops, slaps, slides |
| Meat | *stand-in:* 1059, the human figure ([source](https://gwern.net/doc/biology/1977-donoghue.pdf)) | not found | not found | not found | not found | not found | flops, cuts, does not shatter |
| Tree trunk (green wood) | not found | *stand-in:* 0.62, wood on concrete ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.2, wet wood on wood ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 59.8, dry wawa ([source](https://www.wood-database.com/obeche/)), flexural | *stand-in:* knock, short: loss factor 0.018 to 0.022 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | bends, then breaks in long splinters or uproots |
| Palm trunk | *stand-in:* 970, black palm ([source](https://www.wood-database.com/black-palm/)) | *stand-in:* 0.62, wood on concrete ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | *stand-in:* 0.2, wet wood on wood ([source](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)) | not found | *stand-in:* 137.6, black palm ([source](https://www.wood-database.com/black-palm/)), flexural | *stand-in:* knock, short: loss factor 0.018 to 0.022 ([source](https://brungio.github.io/BLG_SMC_2006_JASA.pdf)) | frays into long fibres |

- A full coconut weighs about 1.44 kg ([source](https://en.wikipedia.org/wiki/Death_by_coconut)).
- Yam: one Nigerian abstract gives 1333 to 1990 "g/mm³" across root crops
  ([abstract](https://doi.org/10.18488/jftr.v11i2.3741)). The unit is misprinted and the top figure is hard to believe. Left out.
- Tomatoes were impact tested at 0.125 to 0.5 J ([abstract](https://doi.org/10.25081/jaa.2024.v10.8944)); no bursting figure was readable.
- Fresh wood is heavier and weaker than dry (unverified), so the tree row errs strong.

## 8. Living

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Human body | 1021 to 1097, lungs nearly empty ([source](https://gwern.net/doc/biology/1977-donoghue.pdf)) | not found | not found | not found | 170, compact bone ([source](https://www.engineeringtoolbox.com/young-modulus-d_417.html)), compressive | not found | goes limp; bruises, bones break |
| Dog | *stand-in:* 1059, the human figure ([source](https://gwern.net/doc/biology/1977-donoghue.pdf)) | not found | not found | not found | not found | not found | goes limp |
| Goat | *stand-in:* 1059, the human figure ([source](https://gwern.net/doc/biology/1977-donoghue.pdf)) | not found | not found | not found | not found | not found | goes limp |
| Cow | *stand-in:* 1059, the human figure ([source](https://gwern.net/doc/biology/1977-donoghue.pdf)) | not found | not found | not found | not found | not found | goes limp |
| Chicken | *stand-in:* 1059, the human figure ([source](https://gwern.net/doc/biology/1977-donoghue.pdf)) | not found | not found | not found | not found | not found | goes limp |

| Animal | Weight |
|---|---|
| Dog, clinic dogs in Accra | 28.8 ± 10 kg, 10 to 50 ([study](https://saa.rovedar.com/index.php/SAA/article/download/21/45)); street dogs are likely lighter (unverified) |
| Goat, West African Dwarf | 18 to 25 kg grown ([Wikipedia](https://en.wikipedia.org/wiki/West_African_Dwarf_goat)); 5 to 30 across ages in Nigeria ([abstract](https://doi.org/10.4314/gjas.v58i1.5)) |
| Cow, Sanga, in Ghana | 290 kg ([study](https://europepmc.org/article/PMC/PMC6498529)) |
| Chicken, local, Uganda (*stand-in*) | hen 1.5 kg, cock 2.3 kg ([study](https://europepmc.org/article/PMC/PMC9902952)) |

**What a body stands, as published** (general figures only)

- Death of a person on foot: 5 % at 30 km/h, 10 % at 37, 50 % at 59, 75 % at 69, 90 % at 80
  ([Hussain 2019](https://europepmc.org/article/MED/31176144)). Older studies put it too high
  ([review](https://europepmc.org/article/MED/21094293)).
- Head injury score (HIC) of 1000: 18 % chance of a severe injury, 55 % of a serious one. 700 is the American airbag limit
  ([Wikipedia](https://en.wikipedia.org/wiki/Head_injury_criterion)).
- Skull fracture threshold: 14.1 to 68.5 J ([abstract](https://doi.org/10.4172/2090-2697.1000108)).
- With lungs full everyone tested floated in fresh water; at a resting breath 7 % did
  ([Donoghue 1977](https://gwern.net/doc/biology/1977-donoghue.pdf)). So a limp body sits at or just under the surface.

## 9. Liquids

| Material | Weight, kg/m³ | Grip, dry | Grip, wet | Bounce | Strength, MPa | Struck, it | How it goes |
|---|---|---|---|---|---|---|---|
| Fresh water | 1000 ([source](https://www.engineeringtoolbox.com/liquids-densities-d_743.html)) | not found | not found | not found | not found | not found | flows and splashes |
| Sea water | 1025 ([source](https://www.engineeringtoolbox.com/liquids-densities-d_743.html)) | not found | not found | not found | not found | not found | flows and splashes |
| Petrol | 737 (720 to 775 elsewhere) ([source](https://www.engineeringtoolbox.com/liquids-densities-d_743.html)) | not found | not found | not found | not found | not found | flows and splashes, evaporates, burns |
| Diesel | 820 to 845 ([source](https://en.wikipedia.org/wiki/Diesel_fuel)) | not found | not found | not found | not found | not found | flows and splashes, leaves a slick film |
| Palm oil | 914 ([source](https://www.engineeringtoolbox.com/liquids-densities-d_743.html)) | not found | not found | not found | not found | not found | flows slowly, leaves a slick film |
| Paint | not found | not found | not found | not found | not found | not found | flows slowly, coats what it hits |

| Liquid | Thickness | Surface tension, N/m |
|---|---|---|
| Fresh water | 0.89 mPa·s ([source](https://www.engineeringtoolbox.com/absolute-viscosity-liquids-d_1259.html)) | 0.072; soapy 0.025 to 0.045 ([source](https://www.engineeringtoolbox.com/surface-tension-d_962.html)) |
| Sea water | not found | not found |
| Petrol | 0.4 to 0.88 cSt ([source](https://www.engineeringtoolbox.com/kinematic-viscosity-d_397.html)) | *stand-in:* octane 0.021 ([source](https://www.engineeringtoolbox.com/surface-tension-d_962.html)) |
| Diesel | 2 to 6 cSt at 38 °C ([source](https://www.engineeringtoolbox.com/kinematic-viscosity-d_397.html)) | not found |
| Palm oil | 47.8 cSt at 38 °C, 26.4 at 54 °C ([source](https://www.engineeringtoolbox.com/kinematic-viscosity-d_397.html)) | not found |
| Paint | not found | not found |

Water is about 0.9 cSt on the same scale (derived), so palm oil runs some fifty times thicker.

## 10. Recorded impact sounds, and their licences

The licence decides whether a sound may ship. "NC" bars commercial use.

| Set | What it holds | Licence | For us |
|---|---|---|---|
| [Freesound](https://freesound.org/help/faq/) | single recordings, searched by tag | set per sound: CC0, CC BY, CC BY-NC, old Sampling+ | **best source**: CC0 and CC BY only |
| [FSD50K](https://zenodo.org/records/4060432) | 51,197 Freesound clips, 200 classes | per clip; 19,873 CC0 and 23,506 CC BY (summed), the rest NC or Sampling+ | filter by its licence file |
| [Greatest Hits](https://andrewowens.com/vis/) | a drumstick hitting and scratching real things | "creative commons 4.0"; which kind is not stated on the page | ask before shipping; good to listen to |
| [RealImpact](https://arxiv.org/abs/2306.09944) | 150,000 recordings of 50 household objects | [MIT on the repository](https://github.com/samuel-clarke/RealImpact); audio not stated apart | check first; clean ring times |
| [ObjectFolder](https://github.com/rhgao/ObjectFolder) | 1000 objects | CC BY 4.0 | **not recordings**: computed sound |
| [ESC-50](https://github.com/karolpiczak/ESC-50) | 2000 everyday sounds | CC BY-NC; its ESC-10 part CC BY | ESC-10 only |
| [EPIC-Sounds](https://epic-kitchens.github.io/epic-sounds/) | 78.4K kitchen events, some by material | not stated on the page | reference only |

None is sorted by Accra's materials. Sandcrete, roofing sheet, polytank and jerrycan will need Freesound searches or our own recording.

## 11. Not found

- **From Accra:** any factory block test, any roofing sheet test with believable units, any road grip test.
- **Breaking energy:** sandcrete and brick walls, fixed steel, concrete and wooden poles, tree trunks, plastic chairs, tempered
  car windows.
- **Whole rows:** fabric, yam, plantain, tomato, paint. Partly: cardboard, fish, meat, chain-link, water sachet.
- **Ring:** no figure of its own for brick, sandcrete, tile, stone, fibre cement, or any ground. Concrete's is the stand-in for the masonry.
- **Refused to be read, so not used:** several journals, the US Forest Products Laboratory wood tables and some makers' glass sheets.
