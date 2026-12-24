# Stone surfaces research 02: free PBR scans for stone pitching and grouted riprap

Web research, 10 Dec 2026. No game code was changed and no full texture pack was downloaded. Only previews were looked
at: Poly Haven's 1K colour and height JPGs, ambientCG's square previews, and the thumbnails of the other sites. Zip
contents and PNG bit depths were read with HTTP range requests, a few kilobytes each.

The question: Kobina wants "stone pitching (in different shapes) and grouted rip rap surfaces" as PBR materials, drawn
with parallax occlusion mapping. Which free scans have a real height map, and which come closest to stone set in mortar
on Accra's slopes and drain banks? The shapes wanted are random rubble, squared or coursed stone, rounded stones in
grout, crazy paving, and dry rock riprap for comparison.

## How to read the marks

- **[Source]**: the site, its API or its files said it.
- **[Seen]**: I judged it from the preview images. Stone sizes and joint widths are measured against the size the
  source states. Where the source gives no size, the numbers are a guess and say so.
- **[Mine]**: my own inference, not a source.

"Height spread" is my measure of how much relief a height map carries **[Seen]**. It is the gap between the 5th and
95th percentile of the 8-bit preview, out of 255. Under about 40 reads as soft or flat under POM. Over about 70 is
healthy. I also counted the pixels pinned at 0 or 255 to catch clipped maps.

---

## 0. The short version

Every pick is **CC0**. Every pick has a **16-bit PNG height map**, checked in the file header. Poly Haven also offers
EXR. Best first:

1. **Poly Haven `rock_wall_13`** for **random rubble in mortar**. It covers 2.0 m. The stones are dark grey and
   150–350 mm across, polygonal. The mortar joints are grey, 25–50 mm wide and recessed. It has the cleanest relief of
   the lot and tiles evenly. Lighten the stones towards Accra's grey granite.
2. **ambientCG `PavingStones055`** for **grouted riprap**. It covers 3.0 m. Angular-rounded stones of 150–250 mm sit
   in sandy mortar that comes part-way up them, which is the grouted-riprap look. It needs regrading, because the stones
   are blue-grey and the mortar beige. Its rows also show faint light and dark bands when tiled.
3. **Poly Haven `rock_wall_12`** for **stone pitching with wide joints**. It covers 1.6 m. Rounded-polygonal grey
   stones of 150–250 mm sit in recessed mortar 30–50 mm wide. It is the most even tile of all.
4. **Poly Haven `grey_stone_path`** for **crazy paving**. It covers 1.8 m. Grey flags of 250–400 mm have dirt-filled
   joints 20–50 mm wide, and the relief is good.
5. **ambientCG `Rocks023`** for **rounded river stones in mortar**. The real size is not stated. The pebbles are
   rounded, grey and pinkish, set in dark mortar. The shape is right, but it needs scaling up two or three times to
   reach riprap sizes, and the grass tufts must come out.
6. **Poly Haven `stone_wall_04`** for **roughly squared, coursed stone**. It covers 1.7 m. Grey squared stones of
   200–350 × 60–100 mm sit in dark recessed joints 25–50 mm wide. One dark band runs through each tile and repeats as
   stripes.
7. **ambientCG `Rocks001`** for **dry-packed angular rock (no mortar)**. The real size is not stated. Angular flat
   stones are packed with grass in the gaps, and the relief is strong. The tan-brown colour and the grass repeat in a
   visible grid.
8. **Poly Haven `stone_embedded_concrete`** for **rock with its voids filled with concrete**. It covers 2.0 m. Dark
   stones of 50–150 mm sit part-way up in red-brown concrete, a colour close to laterite. The stones are small, and the
   relief is moderate (spread 43).

Nothing found is Accra as it stands **[Mine]**. Accra's stone is grey granite and gneiss, and its mortar is grey cement
stained black and green and dusted red. Every pick needs recolouring and a grime layer, and that is cheaper than looking
further. No CC0 or CC BY gabion scan with a height map exists on these sites (§5). No source states how deep its height
map is in metres (§5).

Two traps for the session that builds this **[Mine]**:

- **The anti-tiling rule and courses.** CLAUDE.md's anti-tiling sampler (`src/render/antiTile.ts`) blends offset
  samples. Random rubble (1, 3, 4, 5, 7, 8) survives that, because a blended stone is still a plausible stone. Coursed
  stone (6) does not: offsets break the courses. Offsets for coursed stone have to move along the course only.
- **16-bit height in WebGL2.** The game cannot use the 16-bit height PNGs as they are in WebGL2. Packing them, or
  converting them to R16F or R8 in the pipeline, is a build-step choice for the perf-gate work, not a sourcing one.

---

## 1. Every candidate, by shape

All Poly Haven sizes come from the API's `dimensions` field, in mm **[Source]**
([API](https://api.polyhaven.com/info/rock_wall_13)). Poly Haven's maps are colour (`diff`), normal in GL and DX,
roughness, AO, ARM, and displacement in PNG and EXR **[Source]**
([files API](https://api.polyhaven.com/files/rock_wall_13)). Its PNG height maps are 16-bit, greyscale, on all 7
checked **[Source]** (header read). ambientCG's maps are Color, NormalGL, NormalDX, Roughness, AO and Displacement.
Its PNG zips hold 16-bit displacement and normals, checked in PavingStones055, Rocks001 and Rocks023 **[Source]**
(zip listing). Its JPG zips are 8-bit. Its API gives no size for most assets (dimension 0)
([API](https://ambientcg.com/api/v2/full_json?id=Rocks023&include=dimensionsData)).

### 1a. Irregular or random rubble in mortar

| Candidate | Source, licence, author | Size | Height, max res | Stones and joints [Seen] | Colour [Seen] | Flaws | Verdict |
|---|---|---|---|---|---|---|---|
| [rock_wall_13](https://polyhaven.com/a/rock_wall_13) | Poly Haven, CC0, Amal Kumar | 2.0 m | PNG 16-bit, EXR; spread 95; 16K | Polygonal, 150–350 mm; joints 25–50 mm, "recessed mortar" **[Source]** ([info](https://api.polyhaven.com/info/rock_wall_13)) | Dark grey-brown stone, grey-beige mortar | One white scratch on a stone near the bottom left will repeat | **Best rubble base.** Lighten and grey the stones |
| [rock_wall_15](https://polyhaven.com/a/rock_wall_15) | Poly Haven, CC0, Dimitrios Savva | 1.85 m | PNG 16-bit, EXR; spread 80; 8K | Angular, 80–200 mm; joints 15–30 mm, "concrete mortar" **[Source]** | Mixed: brown, pink, rust, grey | A few bright stones stand out; busy colour | Second rubble choice. Its pink and brown stones echo Accra's quartzite |
| [broken_wall](https://polyhaven.com/a/broken_wall) | Poly Haven, CC0, Rob Tuytel | 3.0 m | PNG, EXR; spread 69; 8K | Flattish stacked stones, 100–300 mm; thin gaps | Cool grey, some brown | Joints thin, reads as stacked rather than mortared | Usable grey alternative |
| [stone_wall](https://polyhaven.com/a/stone_wall) | Poly Haven, CC0, Dario Barresi, Charlotte Baglioni | 2.0 m | PNG, EXR; spread 83; 8K | Rounded-angular, 100–250 mm; joints 5–20 mm, "dry dirty mortar" **[Source]** | Beige limestone | Many stone tops near white in the preview (median 211 of 255): compressed at the top | Shape good, colour wrong |
| [rock_wall_10](https://polyhaven.com/a/rock_wall_10) | Poly Haven, CC0, Amal Kumar | 1.8 m | PNG, EXR; spread 80; 8K | Large slabs, 200–500 mm; thin dark joints | Earthy brown | Mortar barely shows | Too brown, too dry-laid |
| [rock_wall_09](https://polyhaven.com/a/rock_wall_09) | Poly Haven, CC0, Dimitrios Savva | 1.22 m | PNG, EXR; spread 76; 8K | Boulders, 150–350 mm, deep relief | Very dark brown-black | Small tile, so the repeat is close | Too dark |
| [coral_stone_wall](https://polyhaven.com/a/coral_stone_wall) | Poly Haven, CC0, Dimitrios Savva | 2.0 m | PNG, EXR; **spread 34**; 8K | Polygonal, 150–300 mm; flush joints | Beige coral | Height soft | Reject for POM |
| [PavingStones054](https://ambientcg.com/view?id=PavingStones054) | ambientCG, CC0 | 1.9 × 3.8 m **[Source]** | PNG 16-bit; spread 130; 16K | Flat irregular stones, 100–300 mm, in mortar; Xanten Roman paving **[Source]** | Yellow-ochre | **Not square** (1:2) | Good relief; recolour; 1:2 UVs |
| [natural-cut-stone-wall](https://www.sharetextures.com/textures/wall/natural-cut-stone-wall) | ShareTextures, CC0-based (§4), M. Tolga Arslan | Not stated | **8-bit JPG** displacement; 4K | Rough squared rubble in pale mortar | Dark basalt, pale mortar | "pbr-approximated" **[Source]** (page meta): height made from one photo | Right look, weak data; fallback only |
| [Red Stone Wall 01](https://www.cgbookcase.com/textures/red-stone-wall-01) | cgbookcase, CC0 | Not stated | Height; 4K | Polygonal granite, 150–300 mm; recessed dark joints | Red granite | "pbr-approximated" **[Source]** | Shape right, colour wrong |
| [Stone Wall 01](https://www.cgbookcase.com/textures/stone-wall-01) | cgbookcase, CC0 | Not stated | Height; **2K max** | Granite rubble; flush mortar | Pink-brown granite | Approximated; height blurred | Right stone, weak height |
| [Medieval Stone Wall (Ground 0042)](https://www.texturecan.com/details/569/) | TextureCan, CC0 | Not stated | Displacement; 4K + SBSAR | Voronoi-like polygons | Grey | Procedural, so it reads as CG | Tiles cleanly; looks synthetic |
| [Stone Wall (Megascans)](https://www.fab.com/listings/41586080-937d-417a-bccc-1556b6369941) | Fab, **Fab Standard** (§4), Quixel | 2 × 2 m **[Source]** | Displacement among 9 maps **[Source]** | Grey rubble (sphere thumbnail only) | Grey | Not inspected flat | Only if the Fab licence suits |

### 1b. Roughly squared or coursed stone in mortar

| Candidate | Source, licence, author | Size | Height, max res | Stones and joints [Seen] | Colour [Seen] | Flaws | Verdict |
|---|---|---|---|---|---|---|---|
| [stone_wall_04](https://polyhaven.com/a/stone_wall_04) | Poly Haven, CC0, Amal Kumar | 1.7 m | PNG 16-bit, EXR; spread 52; 8K | Squared, 200–350 × 60–100 mm; dark joints 25–50 mm | Light grey stone, dark mortar | One dark dirt band per tile repeats as horizontal stripes | **Best coursed pick.** Thin the band |
| [japanese_stone_wall](https://polyhaven.com/a/japanese_stone_wall) | Poly Haven, CC0, Rico Cilliers, Charlotte Baglioni, Dario Barresi | 1.9 m | PNG, EXR; spread 138; 8K | Granite blocks, 300–700 mm; deep narrow joints **[Source]** | Grey granite | Too neat (ashlar) for a drain | Good for abutments and big walls |
| [rock_wall_08](https://polyhaven.com/a/rock_wall_08) | Poly Haven, CC0, Amal Kumar | 1.8 m | PNG, EXR; spread 80; 16K | Coursed blocks, 150–300 mm; deep joints | Dark grey | Dark and wet-looking | Alternative |
| [rock_wall_16](https://polyhaven.com/a/rock_wall_16) | Poly Haven, CC0, Amal Kumar | 2.0 m | PNG, EXR; spread 97; 8K | Square setts, ~200 mm; recessed joints | Near black, "wet sheen" **[Source]** | Too dark | Reject |
| [rustic_stone_wall](https://polyhaven.com/a/rustic_stone_wall) | Poly Haven, CC0, Dimitrios Savva | 1.52 m | PNG, EXR; spread 95; 8K | Blocks, 200–400 mm; deep joints | Tan to red | Warm colour; small tile | Alternative |
| [Bricks108A](https://ambientcg.com/view?id=Bricks108A) | ambientCG, CC0 | Not stated | PNG 16-bit; spread 130; 8K | Squared stone on a near-grid | Grey-beige | Too regular | Reject for pitching |
| [Stone Wall 23](https://www.sharetextures.com/textures/wall/stone-wall-23) | ShareTextures, CC0-based | Not stated | PNG height; 4K | Random coursed, procedural **[Source]** | Brown-grey | Procedural | Reject |

### 1c. Rounded stones or boulders in mortar or concrete (grouted riprap)

| Candidate | Source, licence, author | Size | Height, max res | Stones and joints [Seen] | Colour [Seen] | Flaws | Verdict |
|---|---|---|---|---|---|---|---|
| [PavingStones055](https://ambientcg.com/view?id=PavingStones055) | ambientCG, CC0 | **3.0 × 3.0 m** **[Source]** | PNG 16-bit; spread 69; 16K | Angular-rounded, 150–250 mm; mortar part-way up, joints 20–60 mm | Blue-grey stone, sandy beige mortar | Blue cast; faint row banding when tiled; the colour map was "re-processed for better tiling" **[Source]** ([API](https://ambientcg.com/api/v2/full_json?id=PavingStones055)) | **Best grouted look.** Regrade to grey granite and grey cement |
| [Rocks023](https://ambientcg.com/view?id=Rocks023) | ambientCG, CC0 | Not stated | PNG 16-bit; spread 88; 8K | Rounded river pebbles in mortar; about 15 across a tile, so 50–250 mm if it is 2 m (guess) | Grey with pink and white stones | Grass tufts; one large elongated stone repeats | **Best rounded-stone shape.** Scale up two or three times; clean the grass |
| [rock_wall_12](https://polyhaven.com/a/rock_wall_12) | Poly Haven, CC0, Amal Kumar | 1.6 m | PNG 16-bit, EXR; spread 68; 16K | Rounded-polygonal, 150–250 mm; recessed tooled joints 30–50 mm **[Source]** + **[Seen]** | Grey stone, grey-brown mortar | Very even, so little to fix | **Best stone pitching.** Slightly warm mortar |
| [rock_wall_17](https://polyhaven.com/a/rock_wall_17) | Poly Haven, CC0, Dimitrios Savva | 1.8 m | PNG, EXR; **spread 33**; 8K | Rounded cobbles in rough courses, "sandy mortar" **[Source]** | Dark brown to red | Height compressed near white in the preview | Check the 16-bit file before use |
| [rock_wall_14](https://polyhaven.com/a/rock_wall_14) | Poly Haven, CC0, Dimitrios Savva | 1.8 m | PNG, EXR; **spread 34**; 8K | Rounded dark rocks, 80–200 mm; flush tan mortar | Grey stone, yellow mortar | Height soft | Reject for POM |
| [large_pebbles](https://polyhaven.com/a/large_pebbles) | Poly Haven, CC0, Charlotte Baglioni | 2.0 m | PNG, EXR; spread 131; 8K | Rounded, 100–200 mm, tightly packed in "compacted earth" **[Source]** | Dark grey-brown | No mortar | Shape right; dark |
| [Cobblestone Wall 01](https://www.cgbookcase.com/textures/cobblestone-wall-01) | cgbookcase, CC0 | Not stated | Height; **2K max** | Rounded cobbles, 100–300 mm; flush grey mortar | Grey, pink and green granite and gneiss | "pbr-approximated" **[Source]**; height very blurred | Best colour match, worst height |
| [Stone Wall 17](https://www.sharetextures.com/textures/wall/stone-wall-17), [18](https://www.sharetextures.com/textures/wall/stone-wall-18) | ShareTextures, CC0-based, M. Tolga and Ozgen Karagol Arslan | Not stated | PNG 16-bit **[Source]**; 4K | Rounded stones with raised mortar ribs; "pbr-scanned" **[Source]** | Red-brown | Height low-contrast | Raised pointing is unusual; reject |
| [Wall Stone 4](https://www.sharetextures.com/textures/wall/wall-stone-4) | ShareTextures, CC0-based | Not stated | 8-bit JPG; 4K | River stones in grey mortar | Grey and pink | Approximated; flat height; a hole repeats | Reject |
| [River Cobblestone (Megascans)](https://www.fab.com/listings/35dddae4-2c52-4551-94d2-b11832ae0f08) | Fab, Fab Standard, Quixel | 2 × 2 m **[Source]** | Displacement **[Source]** | Packed rounded cobbles (thumbnail only) | Dark grey | Not inspected flat | Only if the Fab licence suits |

### 1d. Flat polygonal flagstones in mortar (crazy paving)

| Candidate | Source, licence, author | Size | Height, max res | Stones and joints [Seen] | Colour [Seen] | Flaws | Verdict |
|---|---|---|---|---|---|---|---|
| [grey_stone_path](https://polyhaven.com/a/grey_stone_path) | Poly Haven, CC0, Amal Kumar | 1.8 m | PNG 16-bit, EXR; spread 88; 16K | Flags 250–400 mm; joints 20–50 mm, "aged mortar", moss **[Source]** | Grey stone, brown-black joints | One small rust spot | **Best crazy paving** |
| [stone_tiles_02](https://polyhaven.com/a/stone_tiles_02) | Poly Haven, CC0, Charlotte Baglioni | 2.0 m | PNG, EXR; spread 86; 8K | Slate flags 150–350 mm; thin pale joints 5–15 mm | Green-grey slate | Too neat for a drain | Paths, not banks |
| [monastery_stone_floor](https://polyhaven.com/a/monastery_stone_floor) | Poly Haven, CC0, Amal Kumar | 1.8 m | PNG, EXR; spread 70; 8K | Slabs 200–600 mm; gritty joints | Brown slate | Colour | Recolour, or skip |
| [stone_pathway](https://polyhaven.com/a/stone_pathway) | Poly Haven, CC0, Amal Kumar | 2.0 m | PNG, EXR; spread 69; 8K | Cracked slates 150–400 mm | Tan-brown | Colour; a dark notch | Alternative |
| [PavingStones069](https://ambientcg.com/view?id=PavingStones069) | ambientCG, CC0 | Not stated | PNG 16-bit; spread 56; 16K | Crazy flags, 200–400 mm (guess) | Grey-beige | **Not square** | Alternative |
| [Flagstone Wall (Megascans)](https://www.fab.com/listings/0d956d64-21c4-46b1-bc67-d07f8ba27e31) | Fab, Fab Standard, Quixel | 2 × 2 m **[Source]** | Displacement **[Source]** | Grey crazy flagstone in mortar (thumbnail) | Grey | Not inspected flat | Only if the Fab licence suits |

### 1e. Dry-packed angular rock, no mortar (for comparison)

| Candidate | Source, licence, author | Size | Height, max res | Stones and joints [Seen] | Colour [Seen] | Flaws | Verdict |
|---|---|---|---|---|---|---|---|
| [Rocks001](https://ambientcg.com/view?id=Rocks001) | ambientCG, CC0 | Not stated | PNG 16-bit; spread 139; 8K | Angular flat stones, about 6 across a tile, so 200–400 mm if it is 2 m (guess); grass in the gaps | Tan-brown | Grass flecks and bright stones repeat in a grid | **Best dry riprap**; needs grey and de-grassing |
| [Rocks007](https://ambientcg.com/view?id=Rocks007) | ambientCG, CC0 | Not stated | PNG 16-bit; spread 132; 8K | Angular jumble | Grey-green, low contrast | Reads as mush from afar; dark height median | Alternative |
| [dry_river_pebbles](https://polyhaven.com/a/dry_river_pebbles) | Poly Haven, CC0, Amal Kumar | 2.0 m | PNG, EXR; spread 114; 8K | Loose pebbles 30–120 mm | Beige to charcoal | Too small for riprap | Drain-bed gravel, not banks |
| [stacked_stone_wall](https://polyhaven.com/a/stacked_stone_wall) | Poly Haven, CC0, Dimitrios Savva | 2.0 m | PNG, EXR; spread 79; 8K | Layered flat stones | Brown | Colour | Reject |
| [River Bank Rocks (Megascans)](https://www.fab.com/listings/16ae60c9-73e2-4e2d-910a-eb4b5a39275c) | Fab, Fab Standard, Quixel | 2 × 2 m **[Source]** | Displacement **[Source]** | Rocks (thumbnail) | Dark brown | Not inspected | Only if the Fab licence suits |

### 1f. Stand-ins: concrete with exposed stones, cobbles

| Candidate | Source, licence, author | Size | Height, max res | Stones and joints [Seen] | Colour [Seen] | Flaws | Verdict |
|---|---|---|---|---|---|---|---|
| [stone_embedded_concrete](https://polyhaven.com/a/stone_embedded_concrete) | Poly Haven, CC0, Dimitrios Savva | 2.0 m | PNG 16-bit, EXR; spread 43; 8K | Stones 50–150 mm part-way up in concrete, "high-relief surface" **[Source]** | Dark stone, red-brown matrix | One large pale stone repeats; small stones | **Best "voids filled with concrete"**; the red matrix suits laterite dust |
| [rock_embedded_floor](https://polyhaven.com/a/rock_embedded_floor) | Poly Haven, CC0, Dimitrios Savva | 1.8 m | PNG, EXR; spread 52; 8K | Small stones flush in brown mortar | Brown | Softish | Reject |
| [rock_embedded_concrete](https://polyhaven.com/a/rock_embedded_concrete) | Poly Haven, CC0, Dimitrios Savva | 2.0 m | **spread 36**; 8K | Pea pebbles in concrete | Beige | Soft | Reject |
| [PavingStones115C](https://ambientcg.com/view?id=PavingStones115C) | ambientCG, CC0 | Not stated | PNG 16-bit; 8K | Setts in deep black joints | Blue-grey | **35 % of the height pinned at 0**, clipped | Reject |

---

## 2. Seen tiled

I tiled each pick's colour preview 3 × 3 to look for seams and repeats **[Seen]**:

- No hard seam showed in any of the eight.
- `rock_wall_12`, `grey_stone_path` and `stone_embedded_concrete` are the most even.
- `rock_wall_13` shows a faint row of lighter stones.
- `PavingStones055` shows light and dark horizontal bands.
- `stone_wall_04` shows a dark stripe per tile.
- `Rocks001` shows a clear grid from its bright stones and grass.

All of them still go through the anti-tiling sampler, as CLAUDE.md requires.

## 3. The shortlist, with download URLs

Poly Haven serves single files. The URL pattern is
`https://dl.polyhaven.org/file/ph-assets/Textures/<jpg|png|exr>/<res>/<id>/<id>_<map>_<res>.<ext>` **[Source]**
([files API](https://api.polyhaven.com/files/rock_wall_13)). Each Poly Haven pick also has a JPG `nor_gl`, which is
8-bit and much smaller than the 16-bit PNG.

ambientCG serves zips. Each PNG zip holds Color, NormalGL, NormalDX, Roughness, AmbientOcclusion and a 16-bit
Displacement PNG **[Source]** (zip listing). The JPG zips hold the same maps as 8-bit JPG.

### 1. rock_wall_13 (Poly Haven, 2.0 m): random rubble

```
2K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_wall_13/rock_wall_13_diff_2k.jpg
2K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/rock_wall_13/rock_wall_13_nor_gl_2k.png
2K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_wall_13/rock_wall_13_rough_2k.jpg
2K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_wall_13/rock_wall_13_ao_2k.jpg
2K height https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/rock_wall_13/rock_wall_13_disp_2k.png   (16-bit PNG, 6.2 MB)
2K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/2k/rock_wall_13/rock_wall_13_disp_2k.exr
4K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/rock_wall_13/rock_wall_13_diff_4k.jpg
4K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/rock_wall_13/rock_wall_13_nor_gl_4k.png
4K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/rock_wall_13/rock_wall_13_rough_4k.jpg
4K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/rock_wall_13/rock_wall_13_ao_4k.jpg
4K height https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/rock_wall_13/rock_wall_13_disp_4k.png   (16-bit PNG, 22.5 MB)
4K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/4k/rock_wall_13/rock_wall_13_disp_4k.exr
```

### 2. PavingStones055 (ambientCG, 3.0 m): grouted riprap

```
2K PNG zip https://ambientcg.com/get?file=PavingStones055_2K-PNG.zip   (67 MB; Displacement 16-bit PNG)
4K PNG zip https://ambientcg.com/get?file=PavingStones055_4K-PNG.zip   (261 MB)
2K JPG zip https://ambientcg.com/get?file=PavingStones055_2K-JPG.zip   (31 MB, 8-bit)
4K JPG zip https://ambientcg.com/get?file=PavingStones055_4K-JPG.zip   (117 MB, 8-bit)
```

### 3. rock_wall_12 (Poly Haven, 1.6 m): stone pitching, wide joints

```
2K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_wall_12/rock_wall_12_diff_2k.jpg
2K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/rock_wall_12/rock_wall_12_nor_gl_2k.png
2K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_wall_12/rock_wall_12_rough_2k.jpg
2K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/rock_wall_12/rock_wall_12_ao_2k.jpg
2K height https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/rock_wall_12/rock_wall_12_disp_2k.png   (16-bit PNG)
2K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/2k/rock_wall_12/rock_wall_12_disp_2k.exr
4K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/rock_wall_12/rock_wall_12_diff_4k.jpg
4K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/rock_wall_12/rock_wall_12_nor_gl_4k.png
4K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/rock_wall_12/rock_wall_12_rough_4k.jpg
4K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/rock_wall_12/rock_wall_12_ao_4k.jpg
4K height https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/rock_wall_12/rock_wall_12_disp_4k.png   (16-bit PNG)
4K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/4k/rock_wall_12/rock_wall_12_disp_4k.exr
```

### 4. grey_stone_path (Poly Haven, 1.8 m): crazy paving

```
2K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grey_stone_path/grey_stone_path_diff_2k.jpg
2K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/grey_stone_path/grey_stone_path_nor_gl_2k.png
2K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grey_stone_path/grey_stone_path_rough_2k.jpg
2K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grey_stone_path/grey_stone_path_ao_2k.jpg
2K height https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/grey_stone_path/grey_stone_path_disp_2k.png   (16-bit PNG)
2K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/2k/grey_stone_path/grey_stone_path_disp_2k.exr
4K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/grey_stone_path/grey_stone_path_diff_4k.jpg
4K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/grey_stone_path/grey_stone_path_nor_gl_4k.png
4K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/grey_stone_path/grey_stone_path_rough_4k.jpg
4K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/grey_stone_path/grey_stone_path_ao_4k.jpg
4K height https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/grey_stone_path/grey_stone_path_disp_4k.png   (16-bit PNG)
4K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/4k/grey_stone_path/grey_stone_path_disp_4k.exr
```

### 5. Rocks023 (ambientCG, size not stated): rounded river stones in mortar

```
2K PNG zip https://ambientcg.com/get?file=Rocks023_2K-PNG.zip   (69 MB; Displacement 16-bit PNG)
4K PNG zip https://ambientcg.com/get?file=Rocks023_4K-PNG.zip   (271 MB)
2K JPG zip https://ambientcg.com/get?file=Rocks023_2K-JPG.zip   (33 MB, 8-bit)
4K JPG zip https://ambientcg.com/get?file=Rocks023_4K-JPG.zip   (126 MB, 8-bit)
```

### 6. stone_wall_04 (Poly Haven, 1.7 m): roughly squared, coursed

```
2K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/stone_wall_04/stone_wall_04_diff_2k.jpg
2K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/stone_wall_04/stone_wall_04_nor_gl_2k.png
2K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/stone_wall_04/stone_wall_04_rough_2k.jpg
2K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/stone_wall_04/stone_wall_04_ao_2k.jpg
2K height https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/stone_wall_04/stone_wall_04_disp_2k.png   (16-bit PNG)
2K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/2k/stone_wall_04/stone_wall_04_disp_2k.exr
4K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/stone_wall_04/stone_wall_04_diff_4k.jpg
4K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/stone_wall_04/stone_wall_04_nor_gl_4k.png
4K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/stone_wall_04/stone_wall_04_rough_4k.jpg
4K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/stone_wall_04/stone_wall_04_ao_4k.jpg
4K height https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/stone_wall_04/stone_wall_04_disp_4k.png   (16-bit PNG)
4K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/4k/stone_wall_04/stone_wall_04_disp_4k.exr
```

### 7. Rocks001 (ambientCG, size not stated): dry-packed angular rock

```
2K PNG zip https://ambientcg.com/get?file=Rocks001_2K-PNG.zip   (61 MB; Displacement 16-bit PNG)
4K PNG zip https://ambientcg.com/get?file=Rocks001_4K-PNG.zip   (226 MB)
2K JPG zip https://ambientcg.com/get?file=Rocks001_2K-JPG.zip   (24 MB, 8-bit)
4K JPG zip https://ambientcg.com/get?file=Rocks001_4K-JPG.zip   (79 MB, 8-bit)
```

### 8. stone_embedded_concrete (Poly Haven, 2.0 m): stones with concrete in the voids

```
2K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/stone_embedded_concrete/stone_embedded_concrete_diff_2k.jpg
2K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/stone_embedded_concrete/stone_embedded_concrete_nor_gl_2k.png
2K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/stone_embedded_concrete/stone_embedded_concrete_rough_2k.jpg
2K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/stone_embedded_concrete/stone_embedded_concrete_ao_2k.jpg
2K height https://dl.polyhaven.org/file/ph-assets/Textures/png/2k/stone_embedded_concrete/stone_embedded_concrete_disp_2k.png   (16-bit PNG)
2K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/2k/stone_embedded_concrete/stone_embedded_concrete_disp_2k.exr
4K diff   https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/stone_embedded_concrete/stone_embedded_concrete_diff_4k.jpg
4K normal https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/stone_embedded_concrete/stone_embedded_concrete_nor_gl_4k.png
4K rough  https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/stone_embedded_concrete/stone_embedded_concrete_rough_4k.jpg
4K ao     https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/stone_embedded_concrete/stone_embedded_concrete_ao_4k.jpg
4K height https://dl.polyhaven.org/file/ph-assets/Textures/png/4k/stone_embedded_concrete/stone_embedded_concrete_disp_4k.png   (16-bit PNG)
4K height https://dl.polyhaven.org/file/ph-assets/Textures/exr/4k/stone_embedded_concrete/stone_embedded_concrete_disp_4k.exr
```

The reserve pick, if a warmer, mixed rubble is wanted: `rock_wall_15`, with the same Poly Haven pattern
(`.../2k/rock_wall_15/rock_wall_15_disp_2k.png`, 16-bit, checked).

---

## Licences

What each source says:

- **Poly Haven: CC0.** Any use, no credit needed, redistribution allowed **[Source]**
  ([licence](https://polyhaven.com/license)).
- **ambientCG: "Creative Commons CC0 1.0 Universal License".** Commercial use is fine, and raw files may ship inside a
  game. Credit is optional **[Source]** ([licence](https://docs.ambientcg.com/license/)).
- **cgbookcase: CC0 1.0**, with no credit needed **[Source]** ([textures page](https://www.cgbookcase.com/textures/)).
- **TextureCan: CC0 1.0.** Any purpose, no credit, may be redistributed with projects **[Source]**
  ([terms](https://www.texturecan.com/terms/)).
- **3dtextures.me: CC0.** You may not claim authorship **[Source]** ([about](https://3dtextures.me/about/)). The free
  downloads are 1K only, and 4K needs Patreon **[Source]**
  ([example](https://3dtextures.me/2025/07/04/stone-wall-fieldstone-001/)).
- **ShareTextures: a "custom CC0-based license".** No credit is needed. Assets may not be redistributed on other
  websites, in plugins or in collections without written permission **[Source]**
  ([licence](https://www.sharetextures.com/p/license)). **[Mine]**: shipping inside the game should be fine. Putting the
  raw files in a public repository could count as redistribution, so ask them first.
- **Fab / Quixel Megascans: "Fab Standard License".** The Megascans listings show a price of 0 in December 2026
  **[Source]** (Fab listing API). The licence allows use in any engine and commercial distribution of projects that
  include the assets. It forbids redistributing an asset on its own **[Source]**
  ([EULA summary](https://www.fab.com/eula), [report](https://digitalproduction.com/2026/11/13/quixel-megascans-free-again)).
  I read only the summary, not the full EULA. **[Mine]**: a web game serves its textures to every browser, and the repo
  may be public. Treat Megascans as usable only after Kobina reads the full EULA. No Megascans pick is on the shortlist.
- **FreePBR**: the free downloads are presented without commercial terms. Commercial rights come with a paid bundle
  **[Source]** ([home page](https://freepbr.com/)). Not usable as free.
- **Texturelabs**: its licence page link points at `localhost`, so it was not readable **[Source]**
  ([home page](https://texturelabs.org/)). Its downloads are images, not PBR sets with height. Not used.

Rows ready for `ATTRIBUTION.md`, in its texture table's style. CC0 needs no credit; the project credits anyway.

| Layer | Source | Licence |
|---|---|---|
| stone pitching: rubble | Poly Haven rock_wall_13 (Amal Kumar) | CC0 1.0 |
| stone pitching: wide-joint | Poly Haven rock_wall_12 (Amal Kumar) | CC0 1.0 |
| stone pitching: crazy paving | Poly Haven grey_stone_path (Amal Kumar) | CC0 1.0 |
| stone pitching: coursed | Poly Haven stone_wall_04 (Amal Kumar) | CC0 1.0 |
| grouted riprap | ambientCG PavingStones055 | CC0 1.0 |
| grouted riprap: rounded stones | ambientCG Rocks023 | CC0 1.0 |
| dry riprap | ambientCG Rocks001 | CC0 1.0 |
| stones in concrete | Poly Haven stone_embedded_concrete (Dimitrios Savva) | CC0 1.0 |
| (reserve) mixed rubble | Poly Haven rock_wall_15 (Dimitrios Savva) | CC0 1.0 |

---

## 5. What I could not find, or did not check

- **No gabion texture with a height map under CC0 or CC BY.** The only gabion textures found were on AITextured, under
  its own licence **[Source]** ([one](https://aitextured.com/textures/stone/stone-pbr-textured-gabion-stone-wall-for-3d-rendering.html)).
  **[Mine]**: a gabion is better built as geometry (wire mesh) over a rubble fill such as `Rocks001`.
- **No true grouted riprap at boulder size (300–600 mm) with the grout part-way up.** `PavingStones055` and `Rocks023`
  come closest, and need to be scaled up. A dedicated scan would have to be made, or bought.
- **No source states how deep its height map is in metres.** Poly Haven's MaterialX files set a displacement scale of
  0.01 for every asset checked, and ambientCG's set 1.0. Both look like defaults, not measurements **[Source]**
  (mtlx and tres in the files). **[Mine]**: the depth has to be set by eye against the joint widths. Recessed joints of
  25–50 mm suggest a total relief of about 20–40 mm.
- **No real size for most ambientCG assets.** The API gives 0 for Rocks001, Rocks023, Rocks007 and others. The sizes in
  their rows are my guesses.
- **Not checked: Accra's own walls.** None of the stone or mortar colours were compared with Street View of Accra's drain
  banks. That belongs to the look check, with Kobina's reference pictures.
- **Megascans not inspected flat.** Only small sphere thumbnails were seen. The full Fab EULA was not read.
- **cgbookcase sizes are not on its pages**, and its old stone sets are all "pbr-approximated" **[Source]** (site
  data).
- **ShareTextures' scanned walls** (Stone Wall 15–18) have 16-bit height but low contrast, and red stone. Its newer
  procedural walls were not judged one by one.
- **Not searched:** Textures.com (paid credits), Poliigon (paid), OpenGameArt (mixed licences, few PBR scans with
  height), and CC0 mirrors beyond the sites above.
