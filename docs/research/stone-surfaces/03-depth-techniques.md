# Stone surfaces research 03: the techniques that give a textured surface real depth, what each costs, and what fits WebGL2 at 120 fps

10 Dec 2026. Web research, plus a reading of the game's own parallax code and worklogs, plus two checks run on this Mac
(the WebGL2 extensions Chromium offers, and how ANGLE turns a parallax loop and a depth write into Metal). No game code
was changed.

The question, from Kobina on 10 Dec 2026: stone pitching and grouted riprap (stones set in mortar on drain banks,
embankments and revetments) as PBR textures, "and then we add parallax occlusion mapping (POM) so that we get depth
with geometry for almost free. use all the techniques and let's see how they hold up in terms of performance". This file
covers the depth part only: which techniques exist, how each works, what each costs a pixel, what shipped games do,
what goes wrong on an Apple GPU through ANGLE, how parallax lives with the anti-tiling rule, what real geometry would
cost instead, and what to build on each preset. What the game already draws is in `00-game-inventory.md`, beside this
file.

## How to read the marks

- **[Source]**: the paper, the studio, the engine's or the GPU maker's own docs said it.
- **[Press]**: a journalist or analyst reported it (PC Gamer, PC Games Hardware and the like).
- **[Forum]**: developers on forums and blogs. Real, but not official.
- **[Rumour]**: unsourced or second-hand guesswork, listed so it is not taken for fact.
- **[Mine]**: my own inference or arithmetic. Every cost estimate below is [Mine] and has to be measured.
- **[Ours]**: this repo's own code or worklogs, or a check I ran on this Mac today (Chromium 159, ANGLE on Metal, M3 Pro).

Where a page would not load and I only had a search engine's summary of it, the line says "per the search summary".

What I could not find, plainly: any published millisecond timing of POM against normal mapping on a modern GPU at a
stated resolution and step count; Epic's current documentation page for Unreal's POM material function (its inputs and
defaults); anything called "contact refinement" in Unreal; what The Last of Us Part II, Far Cry, Frostbite and Microsoft
Flight Simulator do for surface depth beyond tessellation; and whether Apple's hidden surface removal treats a shader
that writes depth with a "greater" or "less" promise as opaque or as "feedback". Section 6 lists them with what would
settle each.

---

## 0. The short version

The lessons worth keeping, most useful first.

1. **The game already has POM, measured on this machine, and a procedural riprap with one parallax step.** Stone
   surfaces extend it; they are not a new system.
   - `Quality.dirtRelief` (road shader): High 2 is offset mapping (two reads of the height), Ultra 12 is POM with up to
     12 steps, fewer looking down; it fades out by 25 m (High) and 40 m (Ultra). The height rides in the normal map's
     blue. It marches in the strongest anti-tiling cell and moves all three cells by the result (`atShift`)
     [Ours: `src/render/roadMaterial.ts` `DIRT_RELIEF`, `src/render/antiTile.ts`, `src/core/quality.ts`].
   - Measured 25 Oct 2026: 8 steps of POM on High cost +0.48 ms at 1080p looking down a laterite road in one page
     (+0.22 ms with 16 pairs and 6 steps), so High was cut to offset mapping (+0.02 to +0.06, within noise). Ultra's 12
     steps cost +0.32 ms looking down and +0.20 at eye level at 1440p [Ours: `docs/worklog/poles-session.md`, "Cost"].
   - Worked back, that is roughly **0.03 to 0.05 ms per height read per million pixels** on the M3 Pro [Mine, from
     those numbers and a guessed screen share; section 5].
2. **POM's cost is pixels covered x steps, and a drain bank driven past fills the screen.** At 1440p a full screen is
   3.7 million pixels; at grazing angles 12 steps of POM there is about 0.9 to 1.5 ms, 6 steps about 0.5 to 0.9,
   offset mapping about 0.2 to 0.5 [Mine]. Design to the full-screen pose, not the average one.
3. **The fit per preset** (the table at the end has the numbers): Low, normal map with baked occlusion and cavity, no
   loop. Medium, offset mapping with one or two reads within 12 m. High, POM with at most 8 steps, a final secant step,
   within about 15 m, no shadow march, no depth write. Ultra, POM with up to 16 steps within 25 m, a 4 to 6 step
   shadow march toward the sun within 8 to 10 m, and a depth write only if an A/B says Apple's GPU keeps its speed.
   High has no headroom today (budgets.md: High missed its gate on 8 Oct), so High's version must come with a saving or
   with Kobina's word.
4. **Anti-tiling: do not hex-blend stones, and do not march three times.** Blending three hex cells by contrast is fine
   for stochastic scans (earth, gravel, ballast) but makes ghost half-stones where cells meet. For pitching and
   riprap the stones themselves should be the cells: a layout fixed to the world (random cells for riprap, jittered
   courses for pitching) where each stone reads its own turned and shifted patch of a stone scan ("texture bombing",
   Glanville, GPU Gems ch. 20) and the mortar fills the borders. Nothing repeats and nothing blends. Find the stone
   once, at the ray's entry, then march its height with one fetch a step. Gravel and earth keep today's "march the
   strongest cell, shift all three" (cost 1x, not 3x) [Mine, from `antiTile.ts` and the sources in 3.8].
5. **Writing `gl_FragDepth` ("pixel depth offset") turns the stones into "feedback" fragments for Apple's hidden surface
   removal**, the same class as `discard` [Source: Apple WWDC20 10632]. This Mac's Chromium offers
   `EXT_conservative_depth`, and ANGLE turns `layout(depth_less)` into Metal's `[[depth(less)]]` (and a plain write
   into `[[depth(any)]]`) [Ours, checked today]. Apple does not say whether that promise restores full rejection. So a
   depth write is Ultra only, drawn after all plain opaque draws, after an A/B.
6. **POM changes neither the shadow map nor the outline.** The top edge of an embankment seen from the road below stays
   a straight line, and the stones cast no sun shadow on the mortar unless a second march is paid for. CryEngine's
   "silhouette POM" was PC "very high" only and heavier than POM [Source, per the search summary]. Where the outline
   matters (the coping row along a bank's top, the stones at the waterline) a few real stone meshes near the camera
   beat any parallax [Mine].
7. **Shipped games keep POM to the top presets and close range, with a cheap fallback.** CryEngine: POM on High and
   Very High PC only, offset bump mapping on Low, Medium and consoles [Source, per the search summary]. GTA V on PC:
   POM only at Shader Quality "Very High", lost at High [Source: Nvidia's guide]. RDR2: a POM quality setting from Low
   to Ultra, Ultra about 4 to 5% of the frame rate [Press]. Forza Horizon 5: parallax on many ground and wall textures,
   real tessellation only where wheels deform snow and mud [Press]. Typical step counts: 8 to 50 (Tatarchuk), 9
   (Unreal 3), 15 + 6 (relaxed cone stepping), 16 (PlayCanvas's cap, Donnelly's distance maps).
8. **On Apple's GPU through ANGLE the march stays a real loop.** ANGLE emits a `while` loop with `break`, and
   `textureGrad` becomes `sample(..., gradient2d(...))` [Ours, checked today]. Take the derivatives once before the
   loop (as the road shader does). 32 pixels run together (a SIMD group), so the group pays for its slowest pixel
   [Source: Apple WWDC22]. Do not keep heights in a local array: on this GPU an array indexed by a loop counter goes to
   memory [Ours: `docs/worklog/grounds-session.md`].
9. **With FXAA and no TAA, stair-steps must be cut by better intersection, not hidden by noise.** Jittering the start
   of each ray trades banding for noise that TAA averages away; FXAA will not [Forum, Source: see 3.12]. Use the
   piecewise-linear (secant) intersection, enough steps at grazing angles, an offset limit (the shader's `max(Vt.z,
   0.3)`), and if any dither is used, fix it to the world so it reads as grain, not shimmer [Mine].
10. **Keep the height in the normal map's blue.** It costs no extra sampler (WebGL2 here gives a fragment shader 16
    [Ours, checked today]; the terrain shader uses all 16, the road shader declares 8 of its own besides three's
    lighting [Ours: `00-game-inventory.md`]) and no extra fetch. This Mac offers BC4 and EAC R11 for a
    one-channel height, but three's KTX2 loader only turns Basis files into RGBA formats, so a separate height map
    would mean shipping pre-encoded BC4 and EAC files per platform [Ours: `KTX2Loader.js`, the extension list].

---

## 1. The family, oldest to newest

Terms used throughout:

- **Height map**: a grey texture saying how high each point of the surface stands (here: stone crowns white, mortar
  dark).
- **Tangent space**: the surface's own axes (along, across, out of it). The view direction is turned into these axes
  so the march can step across the texture.
- **A step** or **a read**: one fetch of the height map. A technique's cost is close to the number of reads per pixel.
- **Grazing angle**: looking along the surface rather than at it. Every technique below is worst there.

| Technique | Year | Height reads a pixel | Hides what is behind a stone? | Extra data | Fits WebGL2? |
|---|---|---|---|---|---|
| Normal mapping | 1990s | 0 (the normal map only) | no | none | yes, today's base |
| Parallax mapping | 2001 | 1 | no | height | yes |
| Offset limiting | 2003-04 | 1 | no | height | yes |
| Iterative offset ("High" today) | - | 2 to 4 | no | height | yes |
| Steep parallax | 2005 | 8 to 32 | yes, with stair-steps | height | yes |
| Relief mapping | 2005 | linear 8 to 16 + binary 5 to 6 | yes | height | yes |
| POM | 2004-06 | 8 to 50, by view angle | yes, smooth | height | yes |
| Interval mapping | 2005 | like relief | yes | height | yes |
| Distance functions | 2005 | 8 to 16 | yes | a 3D distance texture | yes, but memory and no rotation |
| Cone step / relaxed cone | 2006-07 | 15 cone + 6 binary | yes | a cone map, built offline | yes, offline build |
| Maximum mips / QDM | 2008-09 | log of the size, uneven | yes, exact | min or max mip chain | yes, with `textureLod` |
| Silhouette POM | 2005-13 | POM + a clip | yes, and the outline | needs `discard` | yes, but costs Apple's HSR |
| Self-shadow march | 2006 | + 4 to 8 toward the light | casts shade | none | yes |
| Pixel depth offset | 2010s | 0 extra, a depth write | stones meet other things | none | yes, costs early depth |

### 1.1 Plain parallax mapping (Kaneko et al. 2001) and offset limiting (Welsh 2003-04)

- **How**: read the height at the pixel, then move the texture coordinate along the view direction by that height
  (divided by how steeply you look). Everything after is read at the moved coordinate. It gives the eye-motion
  parallax of bumps, but nothing hides anything, and at grazing angles the shift grows without limit and the texture
  "swims" [Source: [Wikipedia, Parallax mapping](https://en.wikipedia.org/wiki/Parallax_mapping), which cites Kaneko
  2001; [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf)].
- **Offset limiting** drops the division, so the shift is never more than the height itself: less swimming, a little
  less depth at grazing angles [Source: Terry Welsh, "Parallax Mapping with Offset Limiting", Infiscape, 2003-04,
  per the search summary; cited as "Welsh03" in [Tatarchuk's 2006 slides](https://www.advances.realtimerendering.com/s2006/Tatarchuk-POM.pdf)].
- **Cost**: one extra read and a few multiplies. Unreal calls it "Bump Offset" and warns of "UV swimming" when pushed
  [Source: [Epic, Using Bump Offset](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-bump-offset-in-unreal-engine)].
- **Here**: the riprap's one step and High's `dirtRelief` 2 are this, refined once (read again at the moved point)
  with the division clamped by `max(Vt.z, 0.3)` or `0.35`, which is an offset limit [Ours: `roadMaterial.ts`].

### 1.2 Steep parallax mapping (McGuire and McGuire 2005)

- **How**: cut the height range into N layers and walk the view ray down through them, one read a layer, until the ray
  is below the height map. The first such point is the answer. Stones now hide the mortar behind them. The poster
  showed fur and self-shadowing [Source: Morgan and Max McGuire, I3D 2005 poster, per the search summary; listed with
  the other ray-marched methods in [Wikipedia](https://en.wikipedia.org/wiki/Parallax_mapping)].
- **Cost**: N reads. With few layers the answer snaps from layer to layer: visible stair-steps at grazing angles.

### 1.3 Relief mapping (Policarpo, Oliveira, Comba 2005)

- **How**: a linear search like steep parallax to find the first layer under the surface, then a binary search
  between the last two points to pin the hit down [Source: [Policarpo et al., I3D 2005](https://history.siggraph.org/learning/real-time-relief-mapping-on-arbitrary-polygonal-surfaces-by-policarpo-oliveira-and-comba/),
  full text on [Purdue's course page](https://www.cs.purdue.edu/cgvlab/courses/434/434Spring2014/Lectures/DepthImageApproximationOfGeometry/DepthImagesForRenderingSurfaceDetail.pdf);
  [GPU Gems 3 ch. 18](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping)].
- **Cost**: the linear reads plus 5 or 6 binary reads. Each binary read depends on the one before, so they cannot be
  issued together and wait on each other's latency; Tatarchuk measured this as the weak point. A linear search alone
  "can miss thin structures" such as a narrow mortar joint [Source: [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf),
  [GPU Gems 3 ch. 18](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping)].

### 1.4 Parallax occlusion mapping (Brawley and Tatarchuk 2004, Tatarchuk 2006)

The version most games ship. From the I3D 2006 paper [Source: [Tatarchuk, "Dynamic Parallax Occlusion Mapping with
Approximate Soft Shadows", I3D 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf);
course notes: [SIGGRAPH 2006 ch. 5](https://advances.realtimerendering.com/s2006/Chapter5-Parallax_Occlusion_Mapping_for_detailed_surface_rendering.pdf)]:

- **Linear search plus a line intersection.** March at a fixed interval; when the ray passes under the height map,
  treat the height between the last two reads as a straight line and intersect the ray with it. The paper's point: the
  linear reads do not depend on each other (no dependent fetches, cheap on texture hardware), and the line
  intersection gives full float precision from 8-bit heights, removing the stair-steps that relief mapping's 8-bit
  binary search left. This is what `dirtRelief` 12 does today (`a / (a - b)` at the end of the loop) [Ours].
- **Step count by view angle.** `n = n_min + (1 - N.V) (n_max - n_min)`: many steps at grazing angles, few looking
  straight on. The paper's soldier used `[8, 50]`. With dynamic flow control the loop stops as soon as the ray is under
  the surface.
- **Level of detail.** The shader works out its own mip level; past a threshold it runs only bump (normal) mapping,
  and near the threshold it blends the POM result with the normal-mapped one by the mip level's fraction, so there is no
  pop. The paper used a threshold of mip 4. The point is to skip the cost, not just fade the look.
- **Soft self-shadows.** A second march from the hit point toward the light, 8 reads in the paper, turned into a soft
  penumbra; only where the face points at the light.
- **The numbers it gave**: a 1,100-triangle soldier with POM (2048 px textures, 3Dc compression, `[8, 50]` steps) ran at
  255 fps on an ATI Radeon X1600 XL, against 32 fps for the 1.5-million-triangle original. No resolution was given.

### 1.5 Interval mapping (Risser, Shah, Pattanaik 2005)

Refines between the last two linear reads by repeated line intersections rather than binary halving: a secant search.
GPU Gems 3 names it as one of the refinements that can follow a safe search [Source: [GPU Gems 3 ch. 18](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping)].
I did not read the paper itself; the description is from that citation and the method's name [Mine]. For our shallow
stones, POM's single line intersection does the same job.

### 1.6 Per-pixel displacement with distance functions (Donnelly, GPU Gems 2 ch. 8, 2005)

- **How**: precompute a 3D texture that stores, for every point in a box above the surface, how far it is to the
  surface. The ray then jumps by that distance each step ("sphere tracing") and cannot overshoot.
- **Numbers**: a 256 x 256 x 16 distance map; 16 iterations (8 enough for smooth data); about 30 fps with 16 and 75
  with 8 on a GeForce FX 5950 Ultra at 1024 x 768 with every pixel shaded; 70 fps at 1280 x 1024 on a GeForce 6800 GT;
  48 instructions [Source: [GPU Gems 2 ch. 8](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-8-pixel-displacement-mapping-distance-functions)].
- **For us**: a 3D texture per stone scan, no mipmaps, distortion on curved surfaces, and it does not survive our
  per-cell rotations cheaply. Not worth it for a few centimetres of relief [Mine].

### 1.7 Cone step mapping (Dummer 2006) and relaxed cone stepping (Policarpo and Oliveira, GPU Gems 3 ch. 18)

- **How**: precompute for every texel the widest upward cone that touches no other part of the height map. The ray
  jumps from cone to cone and never misses the first hit. "Relaxed" cones are wider (the ray may pierce the surface
  once), so it gets there in fewer steps and a binary search finishes the job [Source: [Dummer's paper](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/ConeStepMapping.pdf),
  first posted on [GameDev.net](https://gamedev.net/forums/topic/372739/); [GPU Gems 3 ch. 18](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping)].
- **Numbers**: 15 relaxed cone steps "seem to be sufficient", then 6 binary steps; the cone ratio sits in one channel
  (it can ride in a spare channel of the relief texture); the preprocess is O(n²) per texture; ordinary mipmapping of a
  cone map gives wrong hits, so min-value mips or nearest sampling are needed. The chapter gives no frame times
  [Source: same chapter]. Drobot's table puts cone-map preprocessing at minutes to hours per texture against
  milliseconds for his quadtree [Source: [Drobot's slides](https://dcmpx.remotevs.com/org/drobot/www/PL/pub/M_Drobot_Programming_Quadtree%20Displacement%20Mapping.pdf),
  per the search summary; the page did not load for me].
- **For us**: cones are round, so a turned or shifted read still works, and they shine on deep relief. Our stones stand
  a few centimetres proud over a tile of a metre or more, so 21 reads buys little over 8 to 12 POM reads [Mine].

### 1.8 Maximum mipmaps (Tevs, Ihrke, Seidel 2008) and quadtree displacement mapping (Drobot 2009)

- **How**: build a mip chain of the height map that keeps the highest (or, in Drobot's inverted convention, the
  lowest depth) value of each block instead of the average. The ray then skips whole empty blocks at a coarse level
  and descends only where it might hit: exact intersections in about log2(size) steps [Source: [Tevs et al., I3D 2008](https://pure.mpg.de/pubman/item/item_1325622_5/component/file_3590464/i3d08.pdf);
  [Drobot, GDC Europe 2009](https://gdcvault.com/play/10093/Quadtree-Displacement-Mapping-with-Height), in GPU Pro
  2010].
- **Numbers**: building the quadtree took about 0.15 ms at 256², 0.25 at 512², 1.15 at 1024² and 2.09 at 2048² on a
  GeForce 8800, stored as one 8-bit channel with its mips [Source: Drobot's slides, per the search summary].
- **For us**: each step is heavier and pixels take very different paths (bad for 32-wide groups, 3.2). It pays for
  large, deep height maps (a whole wall of rubble, tall cobbles), not for shallow stones; WebGL2 cannot make min/max
  mips itself, so they would be built in the pipeline [Mine].

### 1.9 Silhouettes and curved surfaces

- **Curved-surface relief** (Oliveira and Policarpo 2005) fits a local quadric to the mesh so the ray can leave the
  surface at the outline [Source: cited in [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf)].
- **CryEngine's silhouette POM** is "a mix between POM and tessellation": it changes the outline without tessellating,
  "heavier on performance than POM", for PC at "very high" spec only [Source: [CryEngine 3 docs, Silhouette POM](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1048726),
  per the search summary; the page body did not load for me].
- **A 2025-26 Unreal tool** (Surface Forge, built to copy Crimson Desert's look) finds where the POM offset leaves the
  mesh's UV bounds and masks those pixels with opacity [Forum: [80.lv](https://80.lv/articles/how-to-create-rich-surface-details-like-crimson-desert-using-pom-silhouettes)].
  On our GPU that mask is a `discard`, which turns the whole draw into "feedback" fragments (3.4).
- **For us**: an embankment's outline is its top edge against the sky or road. A row of real coping stones there costs
  a few thousand triangles; a silhouette march over the whole bank costs every pixel of it [Mine].

### 1.10 Self-shadowing: the second march, and horizon maps

- **The march**: from the hit point toward the sun, a few reads; any height above the ray shades the pixel. Tatarchuk
  took 8 reads and turned the depth of the blockers into a soft penumbra, and skipped it where the face points away
  from the light [Source: [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf)].
  The Surface Forge tool exposes shadow strength, softness and crispness apart from the depth [Forum: [80.lv](https://80.lv/articles/how-to-create-rich-surface-details-like-crimson-desert-using-pom-silhouettes)].
- **Horizon mapping** (Max 1988; Sloan and Cohen 2000) stores, per texel, the lowest angle to the horizon in a few
  directions; shading then reads it instead of marching [Source: [Sloan and Cohen, EGSR 2000](https://doi.org/10.1007/978-3-7091-6303-0_25)].
  Cheap per pixel, but it does not survive our per-cell rotations without turning the light into each cell's frame,
  and it takes several channels [Mine].
- **For stones in mortar** the joint's darkness and the crown's highlight carry most of the look; real self-shadow
  matters at low sun (morning, evening). Bake occlusion and cavity into the textures for every preset; pay for the
  march only on Ultra, close up [Mine].

### 1.11 Pixel depth offset (a depth write)

- **How**: after the march, write the depth of the point the ray hit (`gl_FragDepth`). Stones then meet water, grass,
  litter and cars where they really are, and anything that reads the depth buffer (our ambient occlusion, the ocean's
  composite, soft particles) sees the relief.
- **Unity HDRP**: pixel displacement has "Minimum steps", "Maximum steps", "Fading mip level start", the primitive's
  size in metres, and "Depth Offset", which writes depth so "depth-based effects" such as Contact Shadows (and, in
  newer pages, SSAO) take the detail [Source: [HDRP Displacement Mode](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@8.3/manual/Displacement-Mode.html)].
- **Unreal**: Pixel Depth Offset is a material output. Its cost is the lost early depth test: forum posts and an
  engine comment say a material that changes depth cannot be rejected before it is shaded
  [Forum: [UE forum, Pixel Depth Offset](https://forums.unrealengine.com/t/pixel-depth-offset/93380),
  [a UE4 blog in Japanese](https://qiita.com/EGJ-Nori_Shinoyama/items/42cb29e95eca601250db)]. Apple's own view is in
  3.4.

### 1.12 "Contact refinement" (Unreal)

Not found. No Epic page or forum thread I could reach uses the term for POM. The closest things are a third-party
screen-space displacement shader with "binary refinement" and "secant" steps [Forum: [TechArtAlex, Patreon](https://www.patreon.com/TechArtAlex/posts/screen-space-171617266)]
and POM's own line intersection (1.4).

### 1.13 Height-based blending between layers (stones, mortar, moss in the joints)

- **How**: instead of mixing two materials by a soft weight, compare their heights (each layer's height plus its
  weight) and let the higher win, with a small band (a "depth" of about 0.2 in the example) where both show. Moss and
  dust then sit in the joints and sand fills the low parts first [Source: [Mishkinis, "Advanced Terrain Texture
  Splatting", 2013](https://gamedev.net/tutorials/programming/graphics/advanced-terrain-texture-splatting-r3287)].
  Drobot's GPU Pro chapter pairs it with his displacement mapping [Source: [GDC Vault](https://gdcvault.com/play/10093/Quadtree-Displacement-Mapping-with-Height)].
- **For us**: it costs nothing extra once the height is read for the march. It is also the right way to put the
  mortar under the stones: the stone's height against the mortar's, not a mask [Mine].

---

## 2. What shipped games and engines do

| Game or engine | What they do | Range, steps, cost | Mark |
|---|---|---|---|
| CryEngine 2 (Crysis, 2007) | Many surfaces "refined" with bump, normal or POM | not published | [Press: [PCGH](https://www.pcgameshardware.de/Spiele-Thema-239104/Specials/Cryteks-Cryengine-im-Detail-703849/2/)] |
| CryEngine 3 and 5 | POM for PC High and Very High only; "offset bump mapping" for Low, Medium and consoles. Silhouette POM for "very high" only, dearer than POM. CE3's page says POM suits flat ground like concrete roads "since the silhouette does not change" | not published | [Source, per the search summary: [CE5 POM](https://cryengine.com/docs/static/engines/cryengine-5/categories/23756816/pages/29450125), [CE3 SPOM](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1048726), [CE3 POM](https://www.cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1048721)] |
| GTA V (PC, 2015) | POM is part of Shader Quality: "the loss of Parallax Occlusion Mapping (POM) on High, impacting the bumpy appearance of most game surfaces". The "Tessellation" option adds detail to "select trees, the occasional bush, some cables, and some bodies of water", not ground | Nvidia gives no ms; says tessellation's cost "is rarely felt" | [Source: [Nvidia's GTA V guide](https://www.nvidia.com/en-us/geforce/news/grand-theft-auto-v-pc-graphics-and-performance-guide/)] |
| RDR2 (PC, 2019) | "Parallax Occlusion Mapping Quality", Low to Ultra. Terrain POM reads a 2048² R16 mud map into which footprints and wagon wheels are drawn | Ultra about 4 to 5% of the frame rate | [Press: [PC Gamer](https://www.pcgamer.com/red-dead-redemption-2-settings-guide-system-requirements-performance-tweaks-benchmarks-and-more/), per the search summary; [Overclock3D](https://overclock3d.net/reviews/software/red-dead-redemption-2-pc-performance-review-and-optimisation-guide/2/)]; [Forum: [frame study](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2)] |
| The Witcher 3 (REDengine 3) | Terrain tessellated, many layers blended; character displacement tried and dropped (swimming, holes). POM not found | not found | [Press: [Engadget](https://www.engadget.com/2013/02/01/cd-projekt-red-introduces-redengine-3-latest-iteration-of-in-ho/), [DSOGaming](https://www.dsogaming.com/interviews/cd-projekt-red-talks-the-witcher-3-tech-tessellation-physx-dx11-2-windows-8-global-illumination/)] |
| Frostbite (Battlefield 3 on) | Terrain displaced by hardware tessellation on DX11, adaptive factors from the height map's curvature. POM not found | not found | [Source: [EA, adaptive terrain tessellation](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/adaptive-terrain-tessellation.pdf), [GDC 2011 BF3](https://de.slideshare.net/drandom/gdc2011-direct-x-11-rendering-in-battlefield-3)] |
| Forza Horizon 5 (2021) | Parallax "applied generously" to many high-resolution textures (pictured on a stone wall and the ground); tessellation only for the geometry that deforms in snow and mud. Called "relatively expensive", with more shimmer on high-contrast materials and some warping in motion | no ms | [Press: [PCGH](https://www.pcgameshardware.de/Forza-Horizon-5-Spiel-73350/Specials/PC-Release-Benchmark-Test-Steam-Systemanforderungen-1382783/2/)] |
| Forza Horizon 6 | Deep snow, sand and water tessellated; ground debris by parallax and ray marching | no ms | [Press, per the search summary: [PCGH gallery](https://www.pcgameshardware.de/Forza-Horizon-6-Spiel-75404/Specials/Test-GPU-Benchmarks-Release-Steam-1533891/galerie/4209754/)] |
| Crimson Desert (2026) | Depth on nearly every surface, stable at all angles; said to be screen-space displacement mapping | none | [Forum / Rumour: [80.lv](https://80.lv/articles/how-to-create-rich-surface-details-like-crimson-desert-using-pom-silhouettes)] |
| Unreal Engine | "Bump Offset" is plain parallax. The POM material function's cost "goes up linearly" with steps; Unreal 3's version had at most 9 depth passes; the UE4 function turns itself off below high quality or without SM5. A community wiki example uses Min Steps 8. Distance fade by a lerp saves nothing; the POM path must be compiled out (static switch). Pixel Depth Offset loses early-Z | a seller's function claims +0.049 ms full-screen on a 3-layer landscape (+0.070 with shadow), GPU not given | [Source: [Bump Offset](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-bump-offset-in-unreal-engine)]; [Forum: [4.9 POM thread](https://forums.unrealengine.com/t/new-4-9-parallax-occlusion-mapping-node-problems/40291), [POM thread](https://forums.unrealengine.com/t/parallax-occlusion-mapping/108317), [wiki](https://unrealcommunity.wiki/6100e80c9c9d1a89e0c2fc04), [80.lv](https://80.lv/articles/how-to-create-rich-surface-details-like-crimson-desert-using-pom-silhouettes), [Fab listing](https://www.fab.com/listings/81eca53c-a162-4377-ac1b-aa47aaaf4041)]; UDK page per the search summary |
| Unreal Engine 5 | Real geometry instead: Nanite tessellation with displacement, also on landscapes; "Displacement Fade" stops tessellating small clusters; fade distances called "critical" for performance; one user went from 120 to 50 fps on a 2 x 2 km map | anecdotal | [Source: [Nanite landscapes](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-nanite-with-landscapes-in-unreal-engine)]; [Forum: [perf thread](https://forums.unrealengine.com/t/nanite-tessellation-performance-considerations/2688900), [landscape thread](https://forums.unrealengine.com/t/nanite-landscape-displacement-performance/1999581)] |
| Unity HDRP | Pixel displacement with min and max steps, a fade from a chosen mip level, and Depth Offset. Shader Graph's POM node has a Steps input and an LOD threshold | no ms | [Source: [HDRP](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@8.3/manual/Displacement-Mode.html), [Shader Graph](https://docs.unity3d.com/Packages/com.unity.shadergraph@17.0/manual/Parallax-Occlusion-Mapping-Node.html)] |
| Microsoft Flight Simulator 2024 SDK | Documents parallax only for fake interiors behind windows; nothing on terrain parallax | - | [Source: [FlightSim materials](https://docs.flightsimulator.com/msfs2024/retail/models-and-textures/textures/materials/flightsim-materials/)] |
| PlayCanvas (a web engine) | Parallax march capped at 16 samples by default, fewer as the ray covers less texture | - | [Source: [PlayCanvas manual](https://developer.playcanvas.com/user-manual/graphics/physical-rendering/parallax-mapping/)] |
| The Last of Us Part II, Far Cry | Nothing found | - | - |

What they have in common [Mine]: POM where the outline does not matter (ground, walls seen face-on), on the higher
presets, faded by distance or mip so that far pixels pay nothing, with a one-read fallback below; real geometry only
where something deforms or where the outline is the point.

---

## 3. Costs and pitfalls on our hardware and API

### 3.1 The arithmetic of pixels

| Viewport | Pixels | A full screen of a surface at 6 reads | at 12 reads |
|---|---|---|---|
| Low bench (412 x 915 at 1.5) | 0.85 M | 5.1 M reads | 10 M |
| Medium bench (1600 x 900) | 1.44 M | 8.6 M | 17 M |
| High bench (1920 x 1080) | 2.07 M | 12 M | 25 M |
| Ultra bench (2560 x 1440) | 3.69 M | 22 M | 44 M |
| Kobina's laptop at High's 1.75 ratio | 4.0 to 4.6 M | 24 to 28 M | 48 to 55 M |

[Ours: bench viewports in `.claude/skills/perf-gate/references/budgets.md`; laptop pixels from the 4 Dec frame
bisect]. A drain bank or a cutting wall beside the road can fill most of that; seen from above it fills a strip
[Ours: `00-game-inventory.md` names the worst poses: the driver's eye beside the Tetteh Quarshie and Achimota cuttings,
the walker's eye in a drain].

### 3.2 Loops with texture reads on an Apple GPU, through ANGLE

- **What ANGLE makes of the march** [Ours, checked today with `WEBGL_debug_shaders` on Chromium 159, ANGLE Metal, M3
  Pro]: a GLSL `for` loop with a data-dependent `break` comes out as a Metal `while` loop with `break`, not unrolled;
  `textureGrad` on a 2D array becomes `texture->sample(sampler, uv, layer, gradient2d(dPdx, dPdy))`. So the early exit
  is real and saves reads.
- **32 pixels move together.** Apple's GPUs run fragment work in SIMD groups 32 wide [Source: [WWDC22 10159](https://developer.apple.com/videos/play/wwdc2022/10159)];
  where some lanes branch and others do not, the idle share shows as "thread divergence" in Xcode's heat maps [Source:
  [Apple, performance heat maps](https://developer.apple.com/documentation/xcode/analyzing-apple-gpu-performance-using-performance-heatmaps-a17-m3)].
  A group therefore pays for the pixel in it that needs the most steps. Step counts that change smoothly over the
  screen (by view angle and distance, as `dirtRelief` does) keep neighbours together; a count that jumps per stone or
  per noise does not [Mine].
- **Each read waits for the last decision.** In a loop that breaks on the height just read, the GPU cannot fetch the
  next height before the test. Reading heights in groups of four and testing them together trades up to three wasted
  reads for fewer waits; whether that wins on this GPU has to be measured [Mine].
- **No arrays in the loop.** On this GPU, a local array indexed by a loop counter, or a `const` array indexed by a
  variable, is kept in memory and costs whether or not the branches run; writing the terrain's loop out with constant
  indices saved 1.22 ms a screen [Ours: `docs/worklog/grounds-session.md`, 4 Dec]. Keep the march's state in a few
  scalars, as `dirtRelief` does.
- **Hash noise is dearer than a texture read here** [Ours: same worklog; the painted look's three value noises cost
  0.24 ms of 0.42 a screen]. So a march must not evaluate a procedural stone pattern at every step (3.8).
- **Dynamic branches do skip texture reads on this GPU** [Ours: same worklog]. So "no work beyond the range" must be a
  branch on the distance, never a multiply by a fade weight. The Unreal tool's author found the same: a lerp to zero
  saves nothing [Forum: [80.lv](https://80.lv/articles/how-to-create-rich-surface-details-like-crimson-desert-using-pom-silhouettes)].

### 3.3 `textureGrad`, `textureLod` and derivatives inside the loop

- Inside control flow that differs between neighbouring pixels (a loop whose length varies), implicit derivatives are
  undefined, so plain `texture()` there may pick the wrong mip. Reads with explicit gradients or an explicit level are
  defined anywhere [Source: [EXT_shader_texture_lod](https://skia.googlesource.com/external/github.com/KhronosGroup/OpenGL-Registry/+/master/extensions/EXT/EXT_shader_texture_lod.txt);
  [Forum: Nvidia forum](https://forums.developer.nvidia.com/t/accessing-textures-with-non-uniform-control-flow-in-glsl-execution-of-mdl-materials/66121)].
- So: take `dFdx` and `dFdy` of the base coordinate once, before the loop, and pass them to `textureGrad` at every
  step, as Tatarchuk did (`tex2Dgrad`) and as the road shader does (`uDx`, `uDy`, turned by the cell) [Ours].
- On this GPU `textureGrad` costs the same as `texture` [Ours: grounds worklog]. A dynamic loop with `textureLod` once
  failed to compile through ANGLE's D3D11 path (a Windows bug, still open) [Source: [Mozilla bug 1237676](https://bugzilla.mozilla.org/show_bug.cgi?id=1237676)]:
  a reason to test the shader on Windows before shipping it on Ultra.

### 3.4 Writing `gl_FragDepth`: early depth and Apple's hidden surface removal

- **Apple**: hidden surface removal (HSR) sorts fragments into opaque, "feedback" and translucent. Feedback fragments
  are "generated by fragment functions containing a discard statement or that return a depth value". Draw opaque
  first, then feedback, then translucent; "opaque fragments allow HSR to eliminate the most work" [Source: [WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)].
  "If you change the depth value in the fragment shader, you may incur a performance penalty because the GPU needs to
  execute the fragment shader first" [Source: [Apple, depth testing sample](https://developer.apple.com/documentation/metal/calculating-primitive-visibility-using-depth-testing)].
- **Everyone else**: writing depth "typically forces the GPU to disable crucial early-Z optimizations for the entire
  draw call"; a "greater" or "less" promise lets the driver still reject fragments whose interpolated depth already
  fails [Source: [Dawn, fragment depth](https://dawn.googlesource.com/dawn/+/main/docs/tint/extensions/fragment_depth.md);
  [OpenGL wiki, Early Fragment Test](https://www.khronos.org/opengl/wiki/Early_Fragment_Test)].
- **The promise exists in WebGL2 on this Mac.** `EXT_conservative_depth` is a WebGL 2.0 extension without
  `depth_unchanged` [Source: [Khronos registry](https://registry.khronos.org/webgl/extensions/EXT_conservative_depth/)].
  Chromium 159 here offers it, and ANGLE translates `layout(depth_less) out float gl_FragDepth` to `float gl_FragDepth
  [[depth(less)]]` and an unqualified write to `[[depth(any)]]` [Ours, checked today].
- **Which promise.** POM carves the stones into the polygon (crowns at the polygon, mortar behind it), so the written
  depth is always farther than the polygon's. With the game's depth buffer as it is today (no reverse-Z in
  `src/main.ts`), farther is a larger value: `depth_greater`. If reverse-Z ever ships, it flips to `depth_less` [Mine;
  Ours: `src/main.ts`]. A height that also rises above the polygon breaks the promise; author the polygon at the
  crowns.
- **Unknown**: whether Apple's HSR treats a `[[depth(greater)]]` shader as opaque or still as feedback. Apple's pages
  say neither. Until measured, assume feedback: put depth-writing draws after every plain opaque draw (three sorts
  opaque objects by render order, then program and material, then distance, so this needs its own render order), and
  keep their screen share small [Mine].
- **What it buys**: the stones meet the drain's water, litter and grass at their real depth, and the AO pass (which
  reads depth) darkens the joints. Without it the AO sees a flat bank and the water's edge is a straight line along the
  polygon [Mine]. The game has no depth pre-pass (none found in `src/render`), so there is no second depth test to
  mismatch [Ours].

### 3.5 How many pixels, and the quads they come in

- The worst pose is a full screen (3.1). Fade by distance with a branch (3.2), and stop at the mip level where the
  parallax is under a pixel (Tatarchuk's mip threshold) [Source: [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf)].
- A relief of 6 cm moves at most about 6 cm on the surface; at 20 m a 1080p pixel is about 2 cm wide (a 60° field of
  view), so the shift is about 3 pixels; at 40 m about 1.5. Past 25 to 30 m the normal map carries it alone [Mine].
- GPUs shade in 2 x 2 quads, so a triangle covering one pixel costs four [Forum: [Self Shadow, Overdraw in
  Overdrive](https://blog.selfshadow.com/publications/overdraw-in-overdrive/); [UE4 overshading](https://carlos-lopez-garces.github.io/blog/unreal/2020-04-28-overshading-in-ue4)].
  This matters for real stone geometry (section 4), not for POM, which runs on big triangles. POM with `discard` at a
  silhouette would also pay it along the outline [Mine].

### 3.6 Precision

- Bilinear filtering of an 8-bit height gives 8 bits; POM's line intersection between the last two reads gives the hit
  float precision [Source: [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf)].
  UASTC (our normal arrays) keeps the blue channel at about 8 bits; ETC1S would band it [Mine; Ours: textures.py,
  normals are 512 px UASTC with the height in blue].
- World coordinates go to the shader relative to the moving origin already (`vRel`, `uOrigin`) [Ours], so the march's
  coordinates stay small. A per-stone random turn about the world's origin uses only the fraction, as `atAt` does
  [Ours: `antiTile.ts`].

### 3.7 The shadow pass

- POM does nothing to the shadow map: the bank casts and receives sun shadow as a flat polygon. Two cheap mends [Mine]:
  (1) look the shadow map up at the hit point, not at the polygon (shift the lookup along the view ray by the depth
  found), so stones in a wall's shadow are shadowed at their real depth; three computes the shadow coordinate in the
  vertex shader, so this needs a patch to its shadow chunk; (2) on Ultra, the second march (1.10) for the stones' own
  shade.
- Real geometry (section 4) is the only way to have stones cast sun shadows onto other things, and each shadow cascade
  is another pass over their triangles [Ours: perf-gpu skill, "a triangle in four cascades is drawn five times"].

### 3.8 Living with the anti-tiling rule

The rule: every tiled texture is read through `src/render/antiTile.ts` (hexagonal cells fixed to the world, each
reading the scan shifted and turned its own way, three blended by a contrast-keeping blend, after Heitz and Neyret
2018 and Mikkelsen 2022) [Ours: CLAUDE.md, `antiTile.ts`; Source: [Mikkelsen, JCGT 2022](https://jcgt.org/published/0011/03/05/paper.pdf),
[demo](https://github.com/mmikk/hextile-demo)]. I found no published work on POM through hex tiling (searched; nothing).
The options, with their costs [Mine unless marked]:

| Option | Reads a step | Looks | Verdict |
|---|---|---|---|
| A. March each of the three hex cells, blend the results | 1 in a cell's middle, 2 to 3 near its edges (only cells over `AT_MIN` are read) | three different stone layouts mixed at the seams: ghost stones, doubled joints | no |
| B. March the strongest cell, move all three by its offset (`atShift`, today's `dirtRelief`) | 1 | right in a cell's middle; at a seam the weaker cells take an offset found on another layout. Invisible on earth, gravel and ballast; a stone cut by a seam shows as a blended half-stone whatever the parallax | keep for stochastic scans |
| C. Height-blend the three cells (the highest wins, Mishkinis-style) | 1 to 3 | a jumble of overlapping stones near seams; might pass for dumped rock (loose riprap), not for laid pitching | only for loose rock, test first |
| D. **Stones as cells**: a layout fixed to the world, each stone reading its own turned and shifted patch of a stone scan, mortar in the borders | 1, after one cell search at entry | no seam crosses a stone; the seam is the joint; nothing repeats | **for pitching and riprap** |

- D is "texture bombing": divide space into cells and give each its own randomly placed image [Source: [Glanville,
  GPU Gems ch. 20](https://developer.nvidia.com/gpugems/gpugems/part-iii-materials/chapter-20-texture-bombing)]. It
  keeps the anti-tiling rule's purpose (no grid at any distance, since the layout is a noise fixed to the world) while
  never blending two stones. The mortar between stones is itself a stochastic scan and goes through the hex sampler as
  usual.
- The game's riprap and pitching already find stones this way, in the shader: a warped 3 x 3 Voronoi search
  (`rrStone`), done twice on High and Ultra (once for the offset, once after it) [Ours: `roadMaterial.ts`
  `RIPRAP_GLSL`, `if (pitch)`, `if (riprap)`]. Running that search at every step of a march would put 9 hashes and two
  value noises into each step, and hashes are dearer than reads here (3.2).
- **So: find the stone once, then march cheaply.** At the ray's entry, find the stone (its centre, its hash, its turn,
  its patch of the scan) and the distance to its edge and how that distance changes across the surface (its gradient).
  Over a march of a few centimetres, the distance to the edge changes almost linearly along the ray, so each step
  estimates it from the start value and the gradient and reads one height from the stone's patch: height = a pillow
  profile of the edge distance times the scan's own height. Crossing a joint, the same profile mirrored stands for the
  neighbour's rim, which is what hides the mortar [Mine; to be tried and looked at against the full search].
- **Jittered courses for pitching**: hand-laid pitching is laid in rough rows. A row-and-column grid with a random
  offset per row and per stone needs fewer neighbours than a 3 x 3 Voronoi (2 x 3) and gives the coursed look [Mine].
- **Detail fade** (`src/render/fade.ts`) still applies to the stone scan's own grain beyond its near distance; the
  stones' layout and tones carry the look beyond it [Ours: CLAUDE.md rule 2].

### 3.9 Formats for the height

| Where the height lives | Bits a texel on this Mac | Extra sampler | Notes |
|---|---|---|---|
| The normal map's blue (today) | 0 extra (ASTC 4x4 from UASTC is 8 bits a texel for all four channels) | none | the road and concrete arrays already do this; z is rebuilt from x and y [Ours: `textures.py`, `00-game-inventory.md`] |
| A separate R8 texture | 8 | one | exact, simplest; 512² with mips about 0.34 MB a layer [Mine] |
| BC4 (RGTC1) | 4 | one | `EXT_texture_compression_rgtc` is offered here [Ours, checked today]; desktop GPUs |
| EAC R11 | 4 | one | `WEBGL_compressed_texture_etc` is offered here [Ours]; 11-bit, phones and Apple |
| Basis (ETC1S/UASTC) in a KTX2 | transcoded to RGBA (ASTC, BC7, BC1/3, ETC) | one | three's `KTX2Loader` picks only RGBA targets for Basis, although the transcoder lists BC4 and BC5 (`TranscoderFormat.BC4`); KTX2 files already in BC4 or EAC R11 are mapped directly [Ours: `node_modules/three/examples/jsm/loaders/KTX2Loader.js`, r186] |

Verdict [Mine]: keep the height in the normal's blue. It is the same fetch the shader makes for the normal, it needs
no sampler (the units are the tight resource), and UASTC keeps it at about 8 bits.

### 3.10 Which mip of the height to march

- The road shader reads the height one mip coarser than the colour ("the relief's shape, not its grain, and half the
  bandwidth") [Ours: `roadMaterial.ts`]. For stones, the joints are the shape: at a coarser mip a 2 cm joint on a 512
  px layer over 1.5 m (about 3 mm a texel) survives one coarser mip but not three [Mine].
- Cone maps and max-mips need their own mip chains (min or max, not averages); a plain height does not [Source: [GPU
  Gems 3 ch. 18](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping)].
- Tatarchuk turned POM off past mip 4 and blended in the normal-mapped result by the mip's fraction [Source:
  [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf)].

### 3.11 How few steps still look right at grazing angles

The march must not step over a joint. With relief depth D, the ray crosses about `D x sin / cos` of surface, with the
cosine held at 0.3 or more by the offset limit (as the shader does). Steps needed so each step is at most half a joint
[Mine]:

| Looking at the face | cos | Riprap: D 6 cm, joint 3 cm | Pitching: D 2 cm, joint 1.5 cm |
|---|---|---|---|
| straight on | 1.0 | 1 to 2 | 1 |
| 45° | 0.7 | 4 | 3 |
| 60° | 0.5 | 7 | 5 |
| 73° and flatter (clamped) | 0.3 | 13 | 9 |

So 8 steps at most is enough for pitching at any angle and for riprap down to about 65° from straight on; riprap at
grazing wants 12 to 16. A drain's far bank, seen from the road, faces the eye (few steps); a bank seen along its length
from a footbridge is the grazing case.

### 3.12 Stair-steps and banding without TAA

- The usual hiding: offset each ray's start by a noise (blue noise), turning bands into noise, then let TAA average it
  [Source: [Meta tech note on dithering a ray march's start](https://developers.meta.com/horizon/blog/tech-note-shader-snippets-for-efficient-2d-dithering/);
  [RTSDF paper, jitter + TAA](https://arxiv.org/pdf/2210.06160)]. The Unreal tool varies step counts per pixel by a
  dither and relies on TAA [Forum: [80.lv](https://80.lv/articles/how-to-create-rich-surface-details-like-crimson-desert-using-pom-silhouettes)].
- We use FXAA, which won the A/B in this chain (10.8 ms a frame against 16.1 for MSAA and 17.1 for SMAA) [Ours:
  perf-gpu skill]. FXAA does not average over frames, so noise that changes per frame shimmers at 120 Hz.
- What works without TAA [Mine]: the line intersection (1.4), steps by the table in 3.11, the offset limit, and if a
  dither is still needed, one fixed to the world (a function of the surface point), which reads as stone grain and
  holds still as the camera moves.

---

## 4. Alternatives that give real depth

### 4.1 Real stones: instanced meshes near the camera

- **How**: the stones are a handful of models (say 8 shapes x 2 levels), placed on the bank by a layout fixed to the
  world, one instanced draw per shape and level, mortar as the flat surface under them [Mine; Ours: perf-world's "one
  of each"].
- **Triangles** [Mine]: stones about 25 cm across are about 16 a square metre. At 50 to 200 triangles a stone near
  (only the exposed face), that is 800 to 3,200 triangles a square metre. Two banks, 3 m high, 30 m along within reach:
  180 m², so 0.14 to 0.6 M triangles in the main pass, and the same again in each shadow cascade they land in. High's
  budget is 4 M main and 2 M shadow [Ours: budgets.md]. A whole bank to 100 m is out of reach.
- **Pixels**: the same pixels as the bank, plus overshading: at 10 m a 1080p pixel is about 1 cm; a 25 cm stone of 200
  triangles has triangles of about 3 cm², 3 pixels each, so quads waste most of the work. Near level only within 4 m,
  a 30 to 50 triangle level to 12 m, POM or normal map beyond [Mine; Forum: quad sources in 3.5].
- **Wins over POM**: outlines (a bank's top edge, the waterline), real sun shadows, physics contact, no feedback
  fragments, no step counts. **Loses**: memory and streaming for the placements (8 to 16 bytes a stone, about 256 bytes
  a square metre near the camera), shadow-pass triangles, work per chunk [Mine].
- **Mesh decals** (a few real stones laid on top of a textured surface, where they matter) are this at small scale:
  Unreal documents them as geometry that need not follow a projection, with the warning that their LODs can intersect
  [Source: [Epic, mesh decals](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-mesh-decals-in-unreal-engine)].
  The coping row along a bank's top: 60 m x 4 stones a metre x 100 triangles = 24,000 triangles [Mine].

### 4.2 A dense displaced mesh baked offline

Every bank built in the pipeline as a mesh with its stones in it. Exact, and cheap per pixel, but the city has many
kilometres of drains and banks, each unique, so the download, memory and streaming grow with the city: against rule 2
("the preset sets the cost, not the city"). Only for a landmark's hero bank [Mine].

### 4.3 Vertex displacement on a pre-subdivided grid

- WebGL2 is OpenGL ES 3.0, which has no tessellation stage; tessellation and geometry shaders came in OpenGL ES 3.2
  [Source: [AnandTech on ES 3.2](https://www.anandtech.com/show/9506)]. WebGPU has vertex, fragment and compute stages
  only [Mine; [WebGPU spec](https://www.w3.org/TR/webgpu/)]. So the grid must be made in advance (or by compute on
  WebGPU) and displaced in the vertex shader, which can read textures in WebGL2.
- **Triangles** [Mine]: a 3 cm grid is about 1,100 vertices and 2,200 triangles a square metre, the same order as
  instanced stones, and its joints come out as soft V-grooves (a 2 to 3 cm joint is one grid cell). It gives the stones'
  bulge, a true outline and true shadows (if the shadow pass displaces the same way, through three's depth material),
  but needs the normal map or a POM-lite for crisp joints, and a morph between levels near the camera.
- **When it wins**: a bank seen at grazing angles from below, where the outline is the point, and only within 15 to
  20 m [Mine].

### 4.4 Normal map, occlusion, cavity, bent normals, horizon maps

- A normal map with occlusion and cavity baked into the albedo or the ORM (dark joints, lighter crowns) costs no extra
  read, and from above or past 25 m it is most of what POM shows [Mine].
- **Bent normals** (the average unoccluded direction, stored instead of or beside the normal) make the sky and ambient
  light come from the open side of a joint; **horizon maps** (1.10) do the same for the sun. Both are baked, cost a
  read, and give "the joint is in shade" without a march; neither moves the texture with the eye [Mine; Source for
  horizon maps: [Sloan and Cohen 2000](https://doi.org/10.1007/978-3-7091-6303-0_25)].

### 4.5 When each beats POM

| Situation | Best | Why [Mine] |
|---|---|---|
| From the air, or past 25 m | normal + occlusion + cavity | the parallax is under 2 pixels |
| A bank seen face-on from the road, 5 to 20 m | POM | big triangles, few steps needed, outline not seen |
| A bank seen along its length (footbridge, drain floor) | POM with more steps, or vertex displacement within 15 m | grazing angles |
| A bank's top edge, the waterline | a row of real stones | outline and contact |
| The player standing on the stones (game mode) | real stones or vertex displacement under the feet | physics and feet need the surface where it looks to be |
| Low and Medium | normal + occlusion, or one offset read | no room for a loop |

---

## 5. Numbers

### 5.1 What has been published

| What | Hardware | Result | Mark |
|---|---|---|---|
| POM soldier, 1,100 triangles, `[8, 50]` steps | Radeon X1600 XL, 2006 | 255 fps (against 32 fps for 1.5 M triangles) | [Source: [Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf)] |
| Distance-function displacement, 16 / 8 iterations, every pixel | GeForce FX 5950 Ultra, 1024 x 768 | 30 / 75 fps | [Source: [GPU Gems 2 ch. 8](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-8-pixel-displacement-mapping-distance-functions)] |
| Same, 16 iterations | GeForce 6800 GT, 1280 x 1024 | 70 fps | same |
| QDM quadtree build | GeForce 8800 | 0.15 ms (256²) to 2.09 ms (2048²) | [Source, per the search summary: Drobot's slides] |
| RDR2 POM Quality Ultra | PC, various | about 4 to 5% of the frame rate | [Press: PC Gamer, per the search summary] |
| An Unreal POM function, full-screen 3-layer landscape | not stated | +0.049 ms, +0.070 with self-shadow | [Forum: seller's claim, [Fab](https://www.fab.com/listings/81eca53c-a162-4377-ac1b-aa47aaaf4041)] |
| **Ours**: POM 8 steps, High, laterite road looking down | M3 Pro, 1920 x 1080 | +0.48 ms (one page); +0.22 ms (16 pairs, 6 steps) | [Ours: poles worklog, 25 Oct] |
| **Ours**: offset mapping, 2 reads, High | M3 Pro, 1080p | +0.02 to +0.06 ms, within noise | same |
| **Ours**: POM up to 12 steps, Ultra | M3 Pro, 2560 x 1440 | +0.32 ms looking down, +0.20 at eye level, +0.04 from 20 m up | same |

Nothing published gives POM against normal mapping in ms at a stated resolution and step count on a modern GPU.

### 5.2 Scaling to the M3 Pro [Mine: estimates, all to be measured]

- **Calibration from our own numbers.** Ultra's +0.32 ms at 1440p, if the laterite within 40 m covered 50 to 70% of
  the screen (1.8 to 2.6 M pixels) and the view-scaled count with early exit averaged 4 to 6 reads, is 0.02 to 0.04 ms
  per read per million pixels. High's +0.22 ms at 1080p with 6 steps, over 1.0 to 1.4 M pixels at 4 to 5 reads, is
  0.03 to 0.05. Take **0.03 to 0.05 ms per read per million pixels**, plus about 0.02 to 0.05 ms per million for the
  setup (view vector into the surface's axes, the line intersection).
- **Cost per million pixels covered**:
  - one offset read: 0.05 to 0.1 ms; two reads: 0.08 to 0.15;
  - POM, at most 8 steps (about 5 reads on average with early exit): 0.15 to 0.3 ms;
  - POM, at most 16 steps (about 9 reads): 0.3 to 0.5 ms;
  - shadow march, 4 to 6 reads on lit pixels within range: +0.12 to 0.3 ms;
  - one stone search at entry (a 3 x 3 cell search with hashes): +0.1 to 0.3 ms, a rough guess from the hash costs in
    the grounds worklog;
  - a depth write: unknown on Apple's HSR, anything from nothing to the cost of all the overdraw the bank hides.
- **At the bench viewports, a full screen of stones**: High (2.07 M) POM-8 0.3 to 0.6 ms; Ultra (3.69 M) POM-16 with
  shadows 1.5 to 3.0 ms; at 1440p POM-12 at grazing angles 0.9 to 1.5 ms. The stone search (3.8) comes on top of
  each. At a typical share (a bank on a fifth to a third of the screen) divide by 3 to 5.
- **Against the allowances** (one effect: 0.1 ms Low, 0.25 Medium, 0.5 High, 1.0 Ultra, at the worst pose) [Ours:
  budgets.md]: High's POM-8 fits only at part of a screen; Ultra's full set does not fit a full screen on this Mac and
  needs either a shorter range or Kobina's word. Ultra stands for discrete GPUs, where the same work should run 2 to 3
  times faster (unmeasured).
- **Kobina's own screens**: his laptop at High's 1.75 ratio draws 4.0 to 4.6 M pixels, twice the High bench, so double
  the High figures there [Ours: frame bisect, 4 Dec].

---

## What we should build, preset by preset

Every number in this table is an estimate to be measured with the existing A/B tool (`tools/streetedit/reliefprof.mjs`
in the poles worklog's form: the preset against the feature off, at a full-screen pose and a typical one). Costs are
per million pixels of stone surface on screen, on the M3 Pro.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Technique | normal map with occlusion and cavity baked in; stones as world-fixed cells (no hex blend on stones), by the cheapest layout (jittered courses, a 2 x 2 search) | the same + offset mapping, 1 read (2 on riprap) | POM: view-scaled steps, early exit, one line intersection at the end; march in the stone found at entry (3.8) | POM as High with more steps + a sun shadow march close in + a depth write (`depth_greater`) if its A/B passes |
| Steps | 0 | 1 to 2 | 3 (face-on) to 8 (grazing) | 4 to 16; shadow 4 to 6 |
| Range | - | within 12 m, faded from 8 m | within 15 m, faded from 10 m; and below mip 3 to 4 | POM within 25 m, faded from 15 m; shadows within 8 to 10 m |
| Beyond it | the same normal map, then the stone layout's average tone past the fade | normal map only | offset mapping 1 read to 25 m, then normal map | High's ladder from 25 m |
| Outline | none | none | none | real coping and waterline stones within 15 m (mesh decals), if the look check asks for it |
| Shadow | baked occlusion only | baked occlusion | baked occlusion; shadow lookup at the hit point (3.7) | march toward the sun + lookup at the hit point |
| Height | the normal map's blue | same | same | same |
| Cost per M pixels (estimate) | the stone search only, 0.1 to 0.3 (today's procedural pitching and riprap already pay about this on every preset) | 0.05 to 0.15 for the reads + the search 0.1 to 0.3 | 0.25 to 0.6 (search included) | 0.5 to 1.1 (search included), plus an unknown for the depth write |
| Full screen at the bench viewport (estimate) | 0.1 to 0.25 ms against 0.1 allowed: the search is the cost to cut on Low | 0.2 to 0.65 ms against 0.25: offset mapping fits, the search may not | 0.5 to 1.2 ms against 0.5, and High has no headroom today | 1.9 to 4 ms against 1.0 |
| Quality field | the stone surface's own (`Quality.stones` or similar), 0 here | 1 | 2 (POM, its steps a define) | 3 (+ shadows, + depth write as its own switch) |

What this means in plain words:

- **Low and Medium** get stones that look laid in mortar and lit right, without any marching. Medium's single offset
  read makes them shift a little with the eye and costs almost nothing. On these two the cost to watch is finding the
  stone, not the parallax: a cheaper layout (jittered courses with a 2 x 2 search) or a cell texture read in place of
  hashes should be measured against today's 3 x 3 Voronoi.
- **High** gets real parallax occlusion close up, but at a full screen of stones it costs about a whole effect's
  allowance or more, and High already has no headroom. Either the range shrinks (10 m), or it pays for itself
  elsewhere, or Kobina decides with the number in front of him. Today's `dirtRelief` measurement is the warning: the
  same 8 steps on High were cut back to offset mapping on 25 Oct.
- **Ultra** gets the full set, but not at a full screen of stones on this Mac within its allowance (about 2 to 4 ms
  against 1.0). Shorter ranges (POM to 15 m, shadows to 6 m) roughly halve it; the depth write stays off until its A/B.
- **Real geometry** is for the edges, not the faces: the coping along a bank's top and the stones at the waterline,
  instanced, within 15 m, and only where the look check shows the flat outline.

---

## 6. What I could not find, and what would settle it

- **POM timings on modern hardware**, ms against normal mapping, steps and resolution stated: none published. Our own
  A/B is the only real number; it should be run at the drain and cutting poses `00-game-inventory.md` names.
- **Apple HSR with `[[depth(greater)]]`**: not documented. Settle it with a same-page A/B: a bank drawn with and
  without the depth write (and with `depth_greater` against no promise), with a plain opaque wall drawn in front of it,
  to see whether the hidden part is still shaded.
- **Unreal's POM function today** (its inputs, defaults, the "contact refinement" asked about): Epic's page did not
  come up; only forum and old UDK pages did. The UDK page refused me (403), so its "nine depth passes" is from the
  search summary.
- **CryEngine's documentation pages** loaded only their navigation; their lines above are from the search summary.
- **RDR2 and Forza in depth**: no studio talk found on their POM step counts or ranges; only press and a frame study.
- **The Last of Us Part II, Far Cry, Frostbite's POM, Microsoft Flight Simulator's terrain**: nothing found.
- **Szirmay-Kalos and Umenhoffer's survey** ("Displacement Mapping on the GPU, State of the Art", CGF 2008), which
  compares many of these methods' speed and quality on one machine, would not download (mirrors dead or refused);
  [its record](https://diglib.eg.org/handle/10.2312/CGF.v27i6pp1567-1592).
- **Drobot's QDM slides and the McGuire, Welsh and Kaneko originals**: the hosts timed out or had moved; their lines
  come from search summaries and from citations in Tatarchuk's paper.
