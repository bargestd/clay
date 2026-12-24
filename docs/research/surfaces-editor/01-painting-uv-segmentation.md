# Painting, UVs, segmentation, baking, decals: what exists and what fits us

Web research, 22 December 2026. Nothing was installed, run or benchmarked. Every number below is somebody else's
unless it is marked as arithmetic.

How to read the marks:

- **[Source: URL]**: I opened that page, file or registry entry and it says so.
- **[Search only: URL]**: the page refused to open or was not opened; the claim comes from a search result's summary of
  it. Weaker. Check it before building on it.
- **[Judgement]**: my own reasoning, including arithmetic.

What we are fitting to: a browser editor on WebGL2 with WebGPU optional, CPU work in Rust compiled to wasm in workers,
hand-built models of 5k to 100k triangles that are mostly buildings, a shared library of tiling scanned materials (some
with parallax), and code that must ship (MIT, Apache, BSD, zlib fine; GPL and non-commercial weights not).

---

## 0. The short version

1. **Do not give buildings a unique full-resolution texture.** 1,500 m² of facade at 512 pixels a metre is 393 million
   texels, about 23 textures of 4096 x 4096, for one building and one channel. Keep the shared tiling materials and
   store only *which material goes where* plus a low-resolution mask. [Judgement: arithmetic, 1,500 x 512² / 4096²]
2. **Two painting modes, one tool.** "Material painting" (masks that blend library materials; the default, for
   buildings and landmarks) and "texture painting" (real pixels in a unique atlas; for signs, murals, cars, clothing and
   small props). [Judgement]
3. **An open-source Substance-like painter in Rust now exists and runs in the browser: TextureCraft**, MIT or Apache,
   split into crates for texels, geometry, baking, compositing and painting. It is two months old. It is the most useful
   thing found here, as code to read and perhaps crates to take.
   [Source: https://github.com/storytold/texturecraft]
4. **UV unwrapping can be pure Rust**: the `uvunwrap` crate (MIT) takes marked seams, material borders and existing UVs,
   and is tested on wasm. It is new and almost unused, so test it against xatlas first.
   [Source: https://crates.io/crates/uvunwrap]
5. **Segmentation should start with geometry, not AI.** Our models have clean flat faces and separate parts, which is
   what region growing is good at. The learned models need big NVIDIA cards or have licences we cannot use.
   [Judgement, evidence in section 3]
6. **Baked ambient occlusion, curvature and position are what make smart materials possible**, so baking comes before
   the clever masks. [Judgement; Painter's Mask Editor is driven by exactly those maps:
   https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/mask-editor]

---

## 1. UV unwrapping

### 1.1 The engines

| What it is | Licence | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **uvunwrap** 0.3.0: Rust; grows charts, flattens with LSCM then ARAP, packs by shape | MIT | Native, wasm (tested in its CI) | Takes seams, face materials, polygons, ignored faces, fixed texel density, existing UVs to repack | **Try first** |
| **xatlas**: the C++ standard for automatic atlases | MIT | Native; several wasm builds | Proven. Many small charts, no manual seam input as such | **Baseline and fallback** |
| **farthing** 0.24.0: Rust LOD library with its own unwrapper, packer (`snugly`) and material baker | MIT-0 | Native and a web demo | Claims fewer charts than xatlas; also bakes far LODs | **Evaluate**, also for LODs |
| **UVAtlas** (Microsoft) | MIT | C++, Windows/Linux builds | Archived; Microsoft advises against it for new work | **Skip** |
| **Blender unwrap** (ABF, LSCM, SLIM, packer) | GPL-2.0-or-later | Blender | Excellent as an outside tool; code cannot ship | **Use Blender, never copy the code** |
| **libigl SLIM** (`slim.h`) | MPL-2.0 in that file | C++ | The minimum-stretch method under a file-level copyleft licence | **Reference**; prefer our own from the paper |
| **OptCuts** | MIT | C++ research code | Chooses cuts and flattening together; slow (often over 30 min in PartUV's tests) | **Skip** |
| **Boundary First Flattening** | MIT (its dependencies not checked) | C++ app and library | Lets a person shape the island's outline; good for curved shells | **Later, maybe** |
| **PartUV** | Apache, but it bundles PartField, which is non-commercial | Python + CUDA | Few, part-aligned charts | **Cannot ship; borrow the idea** |
| **DreamUV** (2026 paper) | No code found | - | Does not choose seams; expects a mesh already cut | **Watch only** |

Evidence:

- `uvunwrap` is pure Rust, builds for wasm, and accepts seam flags per triangle edge, per-face materials, polygon ids (so
  a quad's triangles stay together) and existing UVs to repack. Density is either automatic or fixed in texels a unit.
  [Source: https://crates.io/crates/uvunwrap]
- Its own table gives 0.88 s on one core for a 100K-triangle model (Armadillo) on an Apple M2 Pro, native. Its CI
  compares output hashes across platforms including wasm32. Wasm speed is not given.
  [Source: https://github.com/archonic/uvunwrap]
- It was created on 8 October 2026 and had one GitHub star when I looked: real risk of being abandoned, though the MIT
  licence lets us keep a copy. [Source: https://api.github.com/repos/archonic/uvunwrap]
- xatlas is MIT and splits its work into chart building and packing, so packing can be re-run alone.
  [Source: https://github.com/jpcy/xatlas] Its options include face materials that charts may not cross, a normal-seam
  weight that can be made absolute, use of existing UVs as charts, a custom flattening callback and texels per unit.
  [Source: https://raw.githubusercontent.com/jpcy/xatlas/HEAD/source/xatlas/xatlas.h] The last commits on its main
  branch are from July 2022: finished rather than developed. [Source: https://github.com/jpcy/xatlas/commits]
- Wasm builds of xatlas, all MIT: `watlas` (closest to the native API, made for glTF-Transform)
  [Source: https://github.com/toji/watlas], `xatlas-three` (worker, three.js geometry)
  [Source: https://github.com/repalash/xatlas-three]. The Rust crate `xatlas-rs-v2` is a wrapper of the C++, not a port
  [Source: https://crates.io/crates/xatlas-rs-v2], so it needs a C++ wasm toolchain in our build. [Judgement]
- farthing reports 3.1 times fewer pieces and 47% less seam length than xatlas on one helmet model, on its own
  benchmark. [Source: https://crates.io/crates/farthing] It is six weeks old.
  [Source: https://api.github.com/repos/Azazel-Labs/farthing]
- UVAtlas is archived and its readme says new projects should not use it. [Source: https://github.com/microsoft/UVAtlas]
- Blender's SLIM code is GPL and derived from libigl.
  [Source: https://github.com/blender/blender/blob/main/intern/slim/CMakeLists.txt] The packer is GPL too.
  [Source: https://github.com/blender/blender/blob/main/source/blender/geometry/intern/uv_pack.cc]
- PartUV's own table shows why learned, part-based charts attract people: on CAD-like ABC models the median was 15.5
  charts against xatlas's 56 and Blender's 78, in 32 s against 31 s and 0.7 s.
  [Source: https://arxiv.org/html/2511.16659] But its licence file puts the bundled PartField code under NVIDIA's
  non-commercial licence. [Source: https://github.com/EricWang12/PartUV/blob/HEAD/LICENSE]
- The 2026 DreamUV paper (not the Blender add-on of the same name) works on meshes already cut and has higher distortion
  than xatlas; I found no code. [Source: https://arxiv.org/html/2606.22445]

### 1.2 Blender's current choices, as a model for our menu

- Three methods: Angle Based, Conformal and Minimum Stretch, with importance weights and a "no flip" switch.
  [Source: https://github.com/blender/blender/blob/main/source/blender/editors/uvedit/uvedit_unwrap_ops.cc]
- Minimum Stretch (SLIM) arrived in 4.3 and improves the layout in repeated passes.
  [Search only: https://developer.blender.org/docs/release_notes/4.3/modeling/]
- 5.1 gave the geometry-nodes unwrap Minimum Stretch and let the pack node fill a chosen region.
  [Search only: https://osarch.org/2026/03/17/blender-5-1-released/]
- The faster packing engine dates from 3.6. [Search only: https://wiki.blender.org/release_notes/3.6/modeling/]
- Sync selection still exists in 5.0, and some 3D selection tools now keep per-UV selections.
  [Search only: https://docs.blender.org/manual/en/5.0/editors/uv/selecting.html]
- **Not confirmed**: exactly what changed in UV sync and packing in 5.0 to 5.2. Blender's release-note and manual pages
  refused my requests.

### 1.3 Trim sheets and hotspots: the cheapest big win for buildings

A **trim sheet** is one texture holding strips (skirting, cornice, window frame, pipe). A **hotspot** tool knows the
rectangles in that sheet and drops each selected face onto the rectangle that fits its size and shape.

- Valve's Source 2 tools match faces to predefined rectangles by size and proportion, with per-rectangle "allow
  rotation" and "allow tiling". Used heavily in Half-Life: Alyx.
  [Search only: https://developer.valvesoftware.com/wiki/Source_2/Docs/Level_Design/Hotspot_Texturing]
- The DreamUV Blender add-on does the same from an atlas drawn as a mesh of rectangles. Clicking again cycles through
  other fitting choices. It cuts at hard edges and seams. It also moves, turns and scales UVs directly in the 3D view.
  [Source: https://github.com/leukbaars/DreamUV] GitHub detects no licence, so read it, do not copy it.
  [Source: https://api.github.com/repos/leukbaars/DreamUV]
- For push/pull models this fits very well: faces are already flat polygons with known sizes, so choosing a rectangle is
  a small Rust function, and one sheet serves every building. [Judgement]

### 1.4 No UVs at all: projection from position

- Triplanar mapping reads each texture three times, once per axis; a material with colour, normal and packed maps
  reaches about nine reads. [Search only:
  https://forums.unrealengine.com/t/how-expensive-is-world-aligned-textures-is-it-okay-to-used-it-in-my-case/1699597.md]
- Biplanar mapping cuts three reads to two, but needs explicit gradients or thin line artefacts appear.
  [Source: https://iquilezles.org/articles/biplanar/]
- For flat building faces neither is needed. The editor can pick **one** axis frame per face when the face is made, and
  store the resulting UV in metres. One read, no blending, the pattern stays put when the model moves, and it is the
  natural partner for parallax, which needs one clear tangent direction. [Judgement]
- Our existing anti-tiling sampler already multiplies reads, so adding triplanar on top would multiply the cost again.
  Keep triplanar for sculpted and organic shapes only. [Judgement]

### 1.5 Texel density

- Unreal lets you set density in its Layout, AutoUV and Unwrap tools; its automatic methods are Patch Builder (default),
  UVAtlas (organic) and XAtlas (lightmaps and mechanical meshes).
  [Source: https://dev.epicgames.com/documentation/en-us/unreal-engine/uv-editor-in-unreal-engine]
- Recommendation: a checker overlay coloured by pixels per metre, a target per asset class, and "match density" on the
  selection. Because our tiling materials have a real size in metres, buildings get correct density for free. [Judgement]

### 1.6 Which seam workflow is best

The pattern shared by the good tools: **mark seams in 3D, see the unwrap update at once, then straighten and pack.**

- Blender's advice is as few seams as possible with the least stretching, in a mark, unwrap, adjust loop.
  [Search only: https://www.blender.org/manual/en/modeling/meshes/uv/unwrapping/seams.html]
- RizomUV 2027 recalculates an island live as constraints change, previews seams on hover, rebuilt its shortest-path
  selection, continues edge loops through seams, and aligns island borders to the axes.
  [Source: https://80.lv/articles/rizomuv-2027-introduces-faster-unfolding-live-updates-full-ui-customization]
- Unreal's Seam tool cuts and sews in either the 2D or the 3D view.
  [Source: https://dev.epicgames.com/documentation/en-us/unreal-engine/uv-editor-in-unreal-engine]
- Substance Painter 12.1 (June 2026) added a "hard surface" automatic unwrap that aligns islands squarely.
  [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/release-notes/version-12-1]

Proposed for us [Judgement]: seams start automatically at hard edges, material borders and part borders; click an edge
to cut or sew; double-click for a loop; hover shows the shortest path; the unwrap runs in a worker after every change;
rectangles are straightened automatically; one checker toggle.

---

## 2. Texture and material painting

### 2.1 How the tools work

| What it is | Licence / price | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **TextureCraft**: layers, masks, generators, smart materials, baking, decals, UDIM | MIT or Apache-2.0 | Desktop; browser via wasm on WebGPU or WebGL2 | Same language and platform as ours; separate crates | **Study now; trial its crates** |
| **Substance 3D Painter** 12.x | Commercial | Desktop | The model everyone copies | **Copy the ideas** |
| **ArmorPaint** 1.0 (Sept 2026) | zlib source, $19 binaries | Desktop, experimental mobile | Node-based painter, now in C | **Second reference** |
| **InstaMAT** (2026) | Commercial; free under $100k revenue with attribution | Desktop | Has 2D UV painting, UDIM, procedural masks | **Ideas** |
| **Marmoset Toolbag** 5 | Commercial | Desktop | Strong baking; UDIM; layers | **Ideas, or outside baking** |
| **Ucupaint** 3.0 (Oct 2026) | GPL-3.0 | Blender | Layers and masks in one node group | **Outside tool only** |
| **Blender's own layers** | GPL | Blender | Still planned, after 5.2 LTS | **Do not wait for it** |
| **3DCoat** | Commercial | Desktop | Found no 2026 detail | **Not assessed** |
| **Quixel Mixer** | Final free build | Desktop | Ended Feb 2026 | **Skip** |
| **Mixos** | Commercial | Browser: three.js + WebGPU compositing | Proof the approach works on our stack | **Precedent** |
| **material-painter** (alla2001) | GPL-3.0 | Rust + wgpu | Similar aim, wrong licence | **Do not use code** |

Evidence:

- ArmorPaint licence, price and the rewrite in C:
  [Source: https://digitalproduction.com/2026/09/12/armorpaint-1-0-swaps-haxe-for-c/]
- InstaMAT features and tiers: [Source: https://digitalproduction.com/2026/07/24/instamat-adds-2d-uv-painting]
- Toolbag 5 added UDIM, vector layers, a clone tool and material layering:
  [Source: https://80.lv/articles/marmoset-toolbag-5-is-out-now]
- Ucupaint 3.0: [Source: https://digitalproduction.com/2026/11/03/ucupaint-3-blender-texture-painting/]; licence:
  [Source: https://api.github.com/repos/ucupumar/ucupaint]
- Blender's native layer system is planned for some version after 5.2 LTS, combining painted and procedural layers with
  reworked baking: [Source: https://80.lv/articles/blender-to-add-native-texture-layer-system]
- Mixer is discontinued: [Search only:
  https://www.cgchannel.com/2026/02/quixel-mixer-has-been-discontinued-get-the-final-version-for-free/]
- Mixos paints by raycasting to UVs, with WebGPU for compositing: [Source:
  https://discourse.threejs.org/t/browser-based-3d-texture-painter-pbr-material-editor-built-with-three-js/92552]; the
  name and its price are [Search only: same page].
- material-painter's licence: [Source: https://github.com/alla2001/material-painter]

### 2.2 The vocabulary worth taking

- **Fill layer + mask**: the layer is a whole material; the mask says where. Changing the material later costs nothing.
  This is the heart of non-destructive texturing. [Judgement]
- **Generators**: masks computed from baked maps. Painter's Mask Editor combines world normal, position, thickness,
  curvature and ambient occlusion, each with contrast, balance and blend.
  [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/generators/mask-editor]
- **Smart material / smart mask**: a saved folder of layers, or a saved mask stack, reusable on another model. A known
  weakness: Painter does not remember which smart material a stack came from, so updates are manual.
  [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/features/smart-materials-and-masks]
  We should keep the link, since we want one library feeding everything. [Judgement]
- **Anchor point**: a named spot in the stack that later layers can read, e.g. painted cracks that then collect dirt.
  Only layers above it can use it, and only within one texture set.
  [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/effects/anchor-point]
- **Polygon fill**: click to fill a triangle, polygon, connected mesh or UV island.
  [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/painting/paint-tools/polygon-fill]
  For buildings this will be used more than the brush. [Judgement]
- **Padding (dilation)**: island edges are stretched outwards so smaller mip levels do not pick up background colour.
  [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/technical-support/workflow-issues/export-issues/texture-dilation-or-padding]
- **Stencil, projection, symmetry, UDIM**: all present in TextureCraft's feature list, a useful checklist.
  [Source: https://github.com/storytold/texturecraft/blob/HEAD/docs/features.md] UDIM is not worth it for us: it serves
  film-size assets, not game models under 100k triangles. [Judgement]

### 2.3 How TextureCraft does it (the design to learn from)

From its architecture document [Source: https://github.com/storytold/texturecraft/blob/HEAD/docs/architecture.md]:

- It draws the mesh's UV layout **once** into a table: for each texel, which triangle and where on it. Painting,
  masks, baking and padding all read that table, so they always agree.
- Brush stamps live in 3D, not in the texture. A stamp gathers nearby triangles from a BVH and writes every texel inside
  its volume, so strokes cross UV seams without gaps. A depth buffer from the camera keeps paint off hidden faces.
- Images are 64 x 64 tiles shared until written. Undo keeps the old tiles, so a step costs only what changed.
- Only changed tiles are recomposited.

What to be careful of:

- It began on 14 October 2026, is at 0.7.4 with nightly pre-releases, and rates itself about 93% complete against a
  daily workflow, by its own scoring. [Source: https://github.com/storytold/texturecraft] Its roadmap rates stability at
  about 60%. [Source: https://github.com/storytold/texturecraft/blob/HEAD/ROADMAP.md]
- Its claim that GPU baking is about 12 times its CPU path is its own.
  [Source: https://github.com/storytold/texturecraft/blob/HEAD/docs/features.md]
- Its automatic unwrap is simple: groups faces within 60 degrees and projects them flat. Use `uvunwrap` or xatlas
  instead. [Source: https://github.com/storytold/texturecraft/blob/HEAD/crates/geom/src/unwrap.rs]
- Its CPU crates use `rayon` for threads. [Source:
  https://github.com/storytold/texturecraft/blob/HEAD/crates/bake/Cargo.toml] In a browser that means shared memory and
  the page headers it needs, or one thread. Check how our workers are set up. [Judgement]
- Its renderer is wgpu; ours is three.js on WebGL2. Take the texel, geometry, paint and bake ideas or crates, not the
  viewport or its egui interface. [Judgement]

### 2.4 Painting without a unique texture

| What it is | Cost | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **Per-face material id** | About a byte a triangle | WebGL2 | Exact for push/pull faces; hard borders | **Do first** |
| **Vertex weights** (4 channels) | 4 bytes a vertex | WebGL2 | No UVs; detail limited by vertex spacing; big flat walls have none | **Yes, on dense or sculpted meshes** |
| **Low-res mask texture on a second UV** | One 1024² RGBA8 is 4 MB raw, about 1 MB block-compressed | WebGL2 | Soft damp, soot and dirt over sharp tiling materials | **The main tool for buildings** |
| **Material-id mask + weight** | Two small textures | WebGL2; ids cannot be filtered | More than four materials on one mesh | **Later, if four is not enough** |
| **Unreal Texture Color** | A virtual texture per instance | Unreal | Confirms the idea; warns about instancing | **Idea only** |
| **Ptex / mesh colours** | Filtering done in the shader | GPU, slowly | Loses hardware filtering | **Skip** |
| **Htex** | Three reads per halfedge | GPU | No UVs needed, but strange to the rest of our pipeline | **Skip** |

(Costs in the first four rows are arithmetic. [Judgement])

- Unreal's newer mesh painting stores colour in a texture per instance, separate from vertex count. It needs unique,
  non-overlapping UVs, and sizes the texture from the vertex count by default. [Source:
  https://dev.epicgames.com/documentation/en-us/unreal-engine/getting-started-with-mesh-texture-color-painting-in-unreal-engine]
- It does **not** work on instanced meshes, confirmed by Epic staff in July 2025.
  [Source: https://forums.unrealengine.com/t/use-of-mesh-painting-on-ism-or-pla/2654435]
  The same trap waits for us: paint on the shared model, not on a placement, or instancing breaks. A per-placement
  variation should be a seed or a decal. [Judgement]
- Ptex cannot use the GPU's texture filtering across faces; software filtering can be up to ten times slower.
  [Search only: https://www.cemyuksel.com/research/meshcolors/patchtextures_tvcg2020.pdf]
- Htex: [Source: https://arxiv.org/abs/2207.05618]
- Blend by height, not by plain fading: with the height maps we already hold, mortar fills before brick faces do, and a
  coarse mask reads as fine detail. [Judgement]
- Cap it at a fixed number of materials a mesh (say four) by preset, because each extra blended material multiplies the
  reads, worse with anti-tiling and parallax. On Low, bake to the strongest material per face. [Judgement]

### 2.5 Memory and undo, in numbers

All arithmetic [Judgement]:

- One 2048² RGBA8 image is 16 MB; with mips 21 MB. A painted set of three such images is 64 MB in the editor.
- Block-compressed (one byte a texel) the same three are about 16 MB with mips in the game.
- Ten full layers at 2048² with three images each would be 480 MB. Tiles stored only where painted avoid this.
- A 64 x 64 RGBA8 tile is 16 KB. A stroke touching 40 tiles costs 640 KB of undo per image.

Suggested split [Judgement]: Rust holds the tiles, the stroke maths and undo; the GPU gets only changed tiles. For live
feedback on WebGL2, draw the stroke into a UV-space render target; commit in the worker when the pointer lifts, so the
frame never reads back from the GPU.

Seams: Blender's fix extends the islands' geometry past the border where the mesh is clean and copies nearby pixels where
it is not. [Source: https://hackmd.io/@55n-91bZTVmcvTOc9vZV5Q/SJ9aBc6_s] That code is GPL.

---

## 3. Segmentation

### 3.1 Classic methods

| What it is | Licence | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **Connected parts** | Ours to write | Rust/wasm | Windows, doors and rails are often separate already | **Build first** |
| **Region growing by angle** | Ours to write | Rust/wasm | Walls, roofs, slabs; one slider | **Build first** |
| **Planar proxies (VSA)** | Ours from the paper; CGAL's is GPL | Rust/wasm | Good on scans and sculpted meshes; needs a part count | **Second step** |
| **Shape diameter function** | Ours from the paper; CGAL's is GPL | Rust/wasm with a BVH | Splits thick from thin; for figures, not facades | **Low priority** |
| **Random walks from strokes** | Ours to write | Rust/wasm | Scribble on two parts, it finds the border | **Good interactive tool** |

(Verdicts and the random-walk row are [Judgement].)

- VSA fits flat proxies by clustering normals; it needs the number of parts beforehand and depends on its seeds.
  [Search only: https://arxiv.org/pdf/2005.01003]
- CGAL's shape-diameter method gives each face a local thickness, then clusters and cuts using angles.
  [Search only: https://doc.cgal.org/5.6/Surface_mesh_segmentation/index.html] Both CGAL packages are GPL v3 or later.
  [Source: https://github.com/CGAL/cgal/blob/HEAD/Surface_mesh_segmentation/package_info/Surface_mesh_segmentation/license.txt]
  [Source: https://github.com/CGAL/cgal/blob/HEAD/Surface_mesh_approximation/package_info/Surface_mesh_approximation/license.txt]

### 3.2 Learned models

| What it is | Licence | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **PartLLM** (SIGGRAPH Asia 2026): whole shape, by name, or by click | Apache code; weights' page lists no licence | Tested on a data-centre NVIDIA card; 4.9 billion parameters | Best published scores found; can be asked for parts by name | **Watch; offline trial if licence is confirmed** |
| **GeoSAM2** (CVPR 2026): click on one view, spreads to all | Apache-2.0 code and weights | Linux, CUDA; CPU "slow"; needs Blender renders | Cleanest licence | **Best candidate for an offline trial** |
| **SegviGen** (2026) | MIT, with TRELLIS.2 terms and dependencies | Linux, NVIDIA 24 GB | Interactive and automatic | **Not on our machines** |
| **PartSAM** (ICLR 2026) | MIT code, but inference needs PartField | CUDA | Good scores | **Cannot use commercially** |
| **PartField** | NVIDIA, non-commercial | CUDA | - | **Cannot use** |
| **P3-SAM / Hunyuan3D-Part** | Tencent community licence | CUDA tested | - | **Avoid** |
| **SAMPart3D** | MIT | CUDA; trains per object | Slow by design | **Skip** |
| **SAMesh** | No licence shown | CUDA tested | - | **Skip** |
| **SAM 3D Objects** | SAM licence | Not checked | Makes 3D from a photo; it is not a mesh splitter | **Wrong tool** |
| **Tripo API** | Hosted, paid | Their servers | GLB in, parts out; modes by part or colour | **Optional button, terms unread** |

Evidence:

- PartLLM code and tasks: [Source: https://github.com/czvvd/PartLLM]. Weights entry with 4,910,897,977 parameters and no
  licence tag: [Source: https://huggingface.co/api/models/Czvvd/PartLLM]. On PartObjaverse-Tiny it reports 78.8 mIoU
  against 69.5 PartSAM, 59.9 P3-SAM and 50.6 SegviGen, taking about 5 to 16 s on an H20 card as the part count rises.
  [Source: https://arxiv.org/html/2609.25832] SegviGen's authors report beating P3-SAM
  [Source: https://github.com/Nelipot-Lee/SegviGen], so rankings depend on who runs the test.
- GeoSAM2 requirements and licence: [Source: https://github.com/VAST-AI-Research/GeoSAM2], weights' licence:
  [Source: https://huggingface.co/api/models/VAST-AI/GeoSAM2]
- PartSAM's licence file says its inference uses the non-commercial PartField code:
  [Source: https://github.com/czvvd/PartSAM/blob/HEAD/LICENSE.md]
- PartField's section 3.3 limits use to non-commercial research and education:
  [Source: https://github.com/nv-tlabs/PartField/blob/HEAD/LICENSE]
- Hunyuan3D-Part's licence excludes the EU, UK and South Korea, for outputs too, and needs separate permission over one
  million monthly users: [Source: https://github.com/Tencent-Hunyuan/Hunyuan3D-Part/blob/HEAD/LICENSE]
- SAMPart3D trains on each object: [Source: https://github.com/Pointcept/SAMPart3D]. SAMesh, tested on CUDA 11.8:
  [Source: https://github.com/gtangg12/samesh]
- Tripo's endpoint, limits and an example costing 40 credits:
  [Source: https://developers.tripo3d.com/en/docs/mesh-segment.md]. I found no Meshy segmentation endpoint.

**On an Apple-silicon Mac**: none of the pages I read claims support for Apple's GPU. GeoSAM2 says a CPU works but
slowly. Nothing found runs in a browser. [Judgement from the pages above]

**On buildings**: I found **no published result for buildings or architecture**. The tests are on objects such as
furniture, tools and characters. Assume quality there is unknown. [Judgement]

### 3.3 What users see in tools

- Painter bakes an ID map and a colour-selection effect turns chosen colours into masks.
  [Search only: https://experienceleague.adobe.com/en/docs/substance-3d/bakers/bakers-settings/color-map-from-mesh]
- Blender's Face Sets can start from loose parts, materials, similar normals or UV seams.
  [Search only: https://docs.blender.org/manual/sr/3.2/sculpt_paint/sculpting/editing/face_sets.html]

Proposed: one idea, **Parts**. A part is a named, coloured set of faces. Everything uses it: selecting, assigning a
material, masking, seams, hiding, LODs. "Auto-split" offers By piece, By angle, By material, with a slider; then merge,
split and paint to correct. [Judgement]

---

## 4. Baking in the browser

| What it is | Licence | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **obvhs** 0.4.0: fast BVH build and traversal | MIT or Apache-2.0 | Rust; layout suits GPU traversal too | Strong for many rays in a worker | **First choice to test** |
| **bvh** 0.13.0 | MIT | Rust | Simple, maintained | **Alternative** |
| **parry3d** 0.31.1 | Apache-2.0 | Rust | Good for nearest-point questions | **Fine if already in the build** |
| **tinybvh** | MIT | C++; states Emscripten support | Rust wrapper is beta | **Backup** |
| **Embree** | Apache-2.0 | C++; "some fixes" for wasm in its changelog | Heavy to carry | **Skip** |
| **three-mesh-bvh** 0.10.1 | MIT | JS, workers, WebGL shaders, WebGPU compute | Ready for picking and GPU baking | **Use for GPU baking or prototypes** |
| **bevy_mikktspace** 1.0.0 | Zlib and (MIT or Apache) | Rust, no unsafe, no dependencies | Byte-for-byte with the original | **Use this** |
| **TextureCraft `bake` crate** | MIT or Apache-2.0 | Rust; CPU or GPU rays | Has nearly every map in one place | **Read closely** |
| **oidn-web** 0.5.0: denoiser | MIT | Browser | Fewer rays for smooth AO | **Optional** |

Sources: [Source: https://crates.io/crates/obvhs] [Source: https://crates.io/crates/bvh]
[Source: https://crates.io/crates/parry3d] [Source: https://github.com/jbikker/tinybvh]
[Source: https://github.com/RenderKit/embree/blob/HEAD/CHANGELOG.md] [Source: https://github.com/gkjohnson/three-mesh-bvh]
[Source: https://github.com/bevyengine/bevy_mikktspace] [Source: https://registry.npmjs.org/oidn-web]

- three-mesh-bvh ships examples of triangle painting, worker builds, and WebGPU path tracing and distance fields.
  [Source: https://github.com/gkjohnson/three-mesh-bvh]
- TextureCraft bakes AO, curvature, thickness, world normal, position, ID, bent normal and high-to-low normal and height
  with a cage. [Source: https://github.com/storytold/texturecraft/blob/HEAD/docs/features.md]
- MikkTSpace itself is under a zlib-style licence. [Source: https://github.com/mmikk/MikkTSpace/blob/master/mikktspace.h]
- New in Painter 12.1 and worth copying: a map rebakes as you change its settings, and you can paint the bake direction
  on the model to fix skewed detail.
  [Source: https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/release-notes/version-12-1]
- Unreal can bake AO, curvature, position, material id and PolyGroup id. [Search only:
  https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/MeshModelingToolsExp/EBakeMapType]

Proposed order [Judgement]:

1. World normal, position and ID: no rays, instant.
2. Curvature for hard edges: from the angle between faces. No rays; enough for edge wear on buildings.
3. AO and thickness: rays in Rust workers, one part at a time, showing results as they arrive.
4. High-to-low normal and height with a cage: only when sculpting creates the need.

Ray count, as arithmetic: 1024² texels with 64 rays each is 67 million rays. Whether that is seconds or a minute in wasm
must be measured. Baking AO per vertex, or at 512², cuts it by four or more.

---

## 5. Decals, edge wear, trims and other features

| What it is | Licence | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **Mesh decal**: a thin patch laid on the surface | Technique; three.js `DecalGeometry` is MIT | WebGL2 | Cheap pixels, can be merged with the model | **Main decal type** |
| **Projected decal**: a box that paints what is inside | Technique | Needs scene depth in a forward renderer | Good for run-time marks; covers more pixels | **Only for run-time marks** |
| **Parallax decal**: a patch with depth (cracks, broken plaster) | Technique | WebGL2 | Uses our parallax; costly up close | **High and Ultra, close range** |
| **Baked decal**: stamped into the mask or atlas | Technique | WebGL2 | No run-time cost; fixed detail | **Low and Medium form** |
| **Edge wear from curvature** | Technique | WebGL2 | One extra mask value | **Yes** |
| **Trim sheet + hotspot** | Technique | WebGL2 | Section 1.3 | **Yes, early** |

(Verdicts are [Judgement].)

- Unreal's documentation says mesh decals cover fewer pixels and can wrap round edges, but must sit slightly in front of
  the surface, which causes trouble at distance, and have no easy sort order.
  [Source: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-mesh-decals-in-unreal-engine]
- three.js builds a projected patch as geometry, and warns that it distorts round corners.
  [Source: https://github.com/mrdoob/three.js/blob/dev/examples/jsm/geometries/DecalGeometry.js] Our version should be
  Rust, since it loops over triangles. [Judgement]
- TextureCraft keeps a placed decal as an editable layer with move, scale, turn and mirror.
  [Source: https://github.com/storytold/texturecraft/blob/HEAD/docs/features.md]
- A true rounded-edge shader needs neighbour information the GPU does not hold, so games bake or store an edge mask.
  [Search only: https://discussions.unity.com/t/fake-round-edges-with-shader-graph/778279] We could store the distance
  to the nearest hard edge per vertex on bevelled models. [Judgement]

Other features worth proposing, most useful first [Judgement throughout]:

1. **Material eyedropper and drag-and-drop**: drop a library material on a face, part or whole model; Alt-click picks one
   up. This answers the original request.
2. **Rule-based weathering**: "damp rising 0.8 m from the ground", "streaks below sills", "dust on upward faces", from
   position, normal and AO. Few parameters, no painted pixels, works on every building.
3. **Linked smart materials**: edit "Weathered cream paint" once and all users update, with local overrides.
4. **Paint through parts**: a brush that cannot leave the selected part.
5. **Live cost meter**: materials, reads and megabytes for this model at each preset.
6. **Bake down for distance**: far LODs get one small baked colour texture. farthing does this
   [Source: https://crates.io/crates/farthing].
7. **Per-placement variation**: tint, dirt amount and seed in a few bytes, keeping instancing.
8. **Reproject after edits**: keep paint when geometry changes. TextureCraft reports doing this on reimport.
   [Source: https://github.com/storytold/texturecraft/blob/HEAD/docs/features.md]

---

## 6. AI for materials

| What it is | Licence | Runs where | Fit for us | Verdict |
|---|---|---|---|---|
| **Comfy Tatami** (16 Dec 2026): picture to colour, normal, height, roughness, AO | Apache-2.0 | ComfyUI; timed on an RTX machine | Gives height, which parallax needs; can tile | **Best open option; trial offline** |
| **PATINA** (fal) | Hosted API; weights not offered | Their servers, from $0.08 a set | Tiling sets up to 8K; also from a photo | **Easiest trial; read the terms** |
| **StableMaterials** | OpenRAIL | PyTorch | Tileable, but 512² base | **Too small** |
| **CHORD** (Ubisoft) | Research only | PyTorch | Good method | **Cannot use** |
| **TRELLIS.2 texturing** | MIT, some dependencies differ | Linux, NVIDIA 24 GB | Textures a given shape; unique atlas | **Not for buildings** |
| **FLUX.2 klein 4B** | Apache-2.0 | About 13 GB of GPU memory | Makes the source picture only, not the maps | **Partner for Tatami** |

- Tatami does not predict metalness, works best at 2K, uses the DirectX normal direction (flip green for three.js), and
  was trained on Megascans and MatSynth. About 130 s for the full text-to-material run.
  [Source: https://blog.comfy.org/p/comfy-tatami-open-weight-pbr-material]
  [Source: https://huggingface.co/Comfy-Org/Comfy-Tatami] The flip advice is [Judgement].
- PATINA's maps, price and CC0 training sources: [Source: https://blog.fal.ai/introducing-patina]
- StableMaterials: [Source: https://huggingface.co/gvecchio/StableMaterials]
- CHORD's licence permits academic or research purposes only:
  [Source: https://github.com/ubisoft/ubisoft-laforge-chord/blob/HEAD/LICENSE]
- TRELLIS.2: [Source: https://github.com/microsoft/TRELLIS.2]. FLUX.2 klein:
  [Source: https://huggingface.co/black-forest-labs/FLUX.2-klein-4B]

The project's rule is photographs and scans, not invented pictures. So the right use is **photo in, maps out**: a
photo of a real wall becomes a library material with height and roughness, reviewed by a person. Not text to material.
[Judgement]

---

## 7. Suggested order of work [Judgement]

1. **Assign**: one library; drop a material on a face, part or model; UVs in metres per face; density overlay.
2. **Parts**: split by piece, angle and material; named, coloured, editable.
3. **Trim sheets and hotspots.**
4. **Bake the easy maps** (normal, position, ID, edge curvature), then **rule-based weathering**.
5. **Mask painting** with height blending; tiled undo in Rust.
6. **Seams and unwrap** with `uvunwrap`, xatlas alongside as the check.
7. **AO baking, smart materials, mesh decals.**
8. **Full texture painting** for signs, cars, clothing and props.
9. **Offline experiments**: GeoSAM2 on three of our buildings; Tatami on three wall photos.

Before step 5, spend a short session deciding whether TextureCraft's `texel`, `geom`, `paint` and `bake` crates can be
used as they are, or only read.

---

## 8. What I could not verify

- **Blender 4.3 to 5.2 release notes and manual**: refused automated requests. Marked "Search only".
- **Valve's hotspot page, CG Channel**: same.
- **TextureCraft and uvunwrap quality**: only their own claims. Neither was run.
- **Wasm speed** of any unwrapper, BVH or baker on our models.
- **Whether PartLLM's weights may be used commercially**: its weights entry shows no licence.
- **Any learned segmentation on buildings, or on Apple's GPU.** Nothing found either way.
- **Tatami or FLUX.2 klein on a Mac**: not stated on the pages read.
- **Commercial terms** of the Tripo and fal APIs: not read.
- **SAM 3D Objects hardware needs, 3DCoat's 2026 state, BFF's dependency licences**: not checked.
- **How specific games (Star Citizen, Alien: Isolation) build decals**: no primary source found.
- **A safety note**: GitHub searches returned repositories posing as Windows downloads of RizomUV, Substance and
  Marmoset under unknown accounts. I did not open them. They look like malware bait; get those tools only from their
  makers. [Judgement]
