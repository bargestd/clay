# Leaf shading, translucency and wind

Research for the tree upgrade, 11 Dec 2026. Nothing in the game was changed. Costs are counted from the formulas, not
measured. The `perf-gate` A/B still has to be run before any of this goes in.

**Where we are today** (`src/render/vegetation.ts`, leaf material). There is a thin translucency term:
`(pow(dot(-V,L),4)*2.2 + dot(-N,L)*0.6) * leafExpo²`. It is shadowed, because `leafSun` is three's `directLight.color`
after the shadow test. It falls short in four ways:

- It has no transmission texture, so no veins show.
- It is squared by exposure, so it disappears inside the crown.
- Transmitted light takes the reflected albedo's colour.
- The front side has no specular for glossy leaves.

Wind is one sine per tree, `p.xz += sin(t·1.3 + ph + p.y·0.4)·k·p.y`, plus a sine flutter on the outer cards. Cutout
is a dithered `discard` at alpha 0.3 to 0.58, and edge-on cards dissolve with `smoothstep(0.12, 0.4, |N·V|)`.

## 1. Cheap translucency in shipped engines

**Frostbite 2, Barré-Brisebois and Bouchard, GDC 2011** ([EA page](https://www.ea.com/frostbite/news/approximating-translucency-for-a-fast-cheap-and-convincing-subsurface-scattering-look),
[slides](https://www.slideshare.net/slideshow/colin-barrebrisebois-gdc-2011-approximating-translucency-for-a-fast-cheap-and-convincing-subsurfacescattering-look-7170855/7170855)).
It shipped in Battlefield 3 and is also published in GPU Pro 2. The light vector is bent by the normal, and the term
is a power lobe toward the viewer, scaled by a baked "local thickness". The code below is as reproduced by
[Zucconi](https://www.alanzucconi.com/2017/08/30/fast-subsurface-scattering-2/):

```glsl
vec3  H  = normalize(L + N * distortion);          // distortion ~0.1-0.5
float VH = pow(saturate(dot(V, -H)), power) * scale;
vec3  I  = atten * (VH + ambient) * thickness;      // thickness: texture or vertex channel
col += lightColor * albedo * I;
```

- **Cost:** about 10 to 12 ALU: one normalize, two dots, one pow (exp2/log2), a few multiply-adds. It needs one
  scalar of thickness.
- **Authoring the thickness map:** flip the faces, bake AO, invert it ([Zucconi](https://www.alanzucconi.com/2017/08/30/fast-subsurface-scattering-2/)).
  For a flat leaf card that bake carries no information, so thickness has to be painted or derived from a vein mask
  (section 2).
- **Deferred:** the slides store translucency as a colour in the G-buffer.

**Crysis, Sousa, GPU Gems 3 ch. 16** ([NVIDIA](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis)).
The leaves are double-sided and alpha-tested. The back side is lit by the flipped normal, wrapped, and blended with a
view-dependent lobe:

```hlsl
float back  = dot(-N, L) * 0.6 + 0.4;
float view  = pow(saturate(dot(E, -L)), 4);           // E = eye vector
float3 cBack = lerp(back, view, fBackViewDep) * BackDiffuse * subsurfaceTex;
final = (ambient + diffuse + cBack) * albedo;  // + Phong spec; AO from vertex alpha last
```

- Subsurface is evaluated per vertex from N·L and E·L, multiplied by an artist-painted subsurface map. The map can be
  as small as 128² and "can contain veins and internal branches".
- Ambient is a cheap hemisphere: `lerp(amb*0.5, amb, N.z*0.5+0.5)`.
- **Cost:** near zero per pixel, because the term is per vertex plus one small texture.

**Unreal Two Sided Foliage** ([shading models](https://dev.epicgames.com/documentation/en-us/unreal-engine/shading-models-in-unreal-engine)).
It is meant for thin surfaces where the Subsurface model fails. Its input, *Subsurface Color*, sets how much light
passes through, and also masks stems and veins. It is grey (0.5) if left unconnected.

- Epic's description of the Subsurface model is a wrap-around N·L term plus a backscatter lobe, both masked by
  translucent self-shadowing ([doc](https://dev.epicgames.com/documentation/en-us/unreal-engine/subsurface-shading-model-in-unreal-engine)).
- The exact `TwoSidedBxDF` (wrapped −N·L times a GGX-shaped lobe around −V·L) is only in the licensee engine source.
  No public URL confirms it, so treat that shape as unverified.
- **Cost:** about 15 to 20 ALU on top of the default lit model, with no extra pass.

**Unity HDRP** ([Diffusion Profile](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/Diffusion-Profile.html)).
- **Thin Object** mode is for double-sided foliage. It takes transmission from a thickness map (0 to 1 mapped to a
  millimetre range) and the profile's colour.
- **Thick Object** mode takes the larger of the baked thickness and the shadow-map thickness. It falls back to Thin
  for directional lights, because sun shadow maps are not precise enough for thickness.
- So even HDRP does not use the shadow map for sun transmission through leaves.

**SpeedTree** ([materials and maps](https://docs.unity.com/en-us/speedtree-modeler/10/materials-and-maps)).
- It uses a *Subsurface Color* map and a *Subsurface Amount* map, often packed into one texture. Amount is higher for
  thinner, brighter, more porous parts.
- Unity lets the effect be turned off per LOD because of its cost ([importer](https://docs-alpha.unity3d.com/2020.3/Documentation/ScriptReference/SpeedTreeImporter-enableSubsurface.html)).

**Horizon Zero Dawn**, GDC 2018 ([Vault](https://www.gdcvault.com/play/1025530); details from an
[unofficial transcript](https://www.cnblogs.com/cainiao001/p/10635721.html), so treat figures as approximate):
- Translucency diffusion is fixed for all vegetation, and its strength comes from a texture.
- Specular is a fixed F0 of 0.04, and AO is precomputed per vertex.
- Normals are `abs()`'d so they never face away from the camera.
- Alpha-tested foliage gets a **depth-only prepass, then shading with depth-equal**, so overdraw is never shaded.
- Shadow casters are separate, cheaper meshes.
- Forbidden West added deferred texturing "to accelerate its foliage and alpha tested geometry"
  ([Guerrilla](https://guerrilla-games.com/read/adventures-with-deferred-texturing-in-horizon-forbidden-west)).

**Ghost of Tsushima.** The deferred model is "Lambertian diffuse with optional translucency" plus GGX
([Patry, SIGGRAPH 2020](https://blog.selfshadow.com/publications/s2020-shading-course/patry/s2020_pbs_patry_slides.pdf)).
No formula is published. The art team "increas[ed] translucency levels" as a look choice
([PlayStation blog](https://blog.playstation.com/2020/07/09/crafting-the-world-of-tsushima/)). Patry softens vertex
normals with McAuley's wrap, which is useful for foliage too:
`N·L → (1+n)/(2(1+w)) · (max(N·L+w,0)/(1+w))^n`, with n = 2 and w = 0.2.

**GTA V and RDR2.** Rockstar has published no vegetation technical talk; RDR2's SIGGRAPH talk covers atmosphere only
([Advances 2019](https://advances.realtimerendering.com/s2019/index.htm)). In a GTA V frame capture
([Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/)):
- Vegetation gets its own stencil value, and a G-buffer mask that drives subsurface scattering on "some plants".
- Alpha test cuts at 0.75.
- Trees use a checkerboard-dither LOD cross-fade, with a full-screen pass that smooths the dither.

**Physically based reference.** [Habel et al., EGSR 2007](https://www.cg.tuwien.ac.at/research/publications/2007/Habel_2007_RTT/)
uses a thin-slab diffusion model with scanned albedo, a thickness map and a translucency map per side, projected into
the Half-Life 2 basis. Its translucency part is about **15 of the shader's 119 instruction slots**. The take-away:
correct leaf transmission is affordable if the expensive part is baked into a texture.

### What each technique needs

| Technique | Pixel ALU (est.) | Extra fetches | Inputs |
|---|---|---|---|
| Crysis per-vertex back term | ~0 per pixel (VS ~10) | 1 small map | subsurface map, flipped N |
| Frostbite lobe | 10–12 | 0–1 | thickness scalar |
| UE Two Sided / HDRP Thin | 15–20 | 1 | subsurface colour / thickness map |
| Habel 2007 | ~15 slots | 2–3 | albedo, translucency, thickness, HL2 maps |

## 2. Making veins show in transmitted light

- **One map does both jobs.** Crysis, UE, SpeedTree and HDRP all multiply transmission by a painted per-texel map.
  Veins, midrib and twigs read because the map is darker (or yellower) where tissue is thick, and brighter in the thin
  lamina between veins ([GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis),
  [UE](https://dev.epicgames.com/documentation/en-us/unreal-engine/shading-models-in-unreal-engine)).
  Habel builds the map by scanning both sides and normalising to a chosen maximum thickness.
- **Authoring without scans.**
  - Start from the albedo's luminance, inverted and contrast-raised. Thin, light parts transmit more.
  - Multiply in a vein mask: a high-pass of the albedo or normal map, or the normal map's curvature, thresholded.
    Midrib and petiole go near 0.15 to 0.3. Minor veins go 0.6 to 0.8, so they show as fine lines.
  - Lamina goes near 1. Edges go a little higher, because they are thinner.
  - Holes and twigs go to 0.
  - Check the result against backlit photographs of the actual species (mango, Indian almond, neem, ficus, banana).
    How veins read differs between species, so the photo decides, not a rule.
- **Colour of the transmitted light.**
  - Chlorophyll absorbs least near 550 nm and carotenoids absorb blue. Light that has gone through the leaf is therefore
    a narrower, more saturated yellow-green than reflected light
    ([leaf optics review](https://sites.bu.edu/cliveg/files/2023/10/leaf-optics-jacquemoud-ustin.pdf)).
  - A cheap model is Beer-Lambert on the albedo: `T = pow(albedo, vec3(1.0 + k·(1 − thin)))` times a warm tint, with
    k ≈ 0.5 to 1. This is our derivation, not a sourced formula. It saturates and shifts toward yellow on its own and
    costs about 4 ALU.
  - In the harmattan the albedo is already khaki-shifted, so the transmission follows it with no extra parameter.
- **Shadows.**
  - Transmission must be multiplied by the sun's visibility **at the leaf**: the shadow-map result is already in
    `leafSun`.
  - That covers the crown's other leaves at cascade resolution. A leaf deep inside a crown is shadowed, and the term
    goes dark as it should.
  - Our current `leafExpo²` factor double-counts this. Within one card the leaf is its own caster, so it needs a normal
    offset or slope bias, or it self-shadows its own transmission.
  - HDRP's choice confirms that sun shadow maps cannot measure thickness: keep thickness baked and use the shadow only
    for visibility ([HDRP](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/Diffusion-Profile.html)).
  - Beyond the shadow distance, an analytic crown term stands in (section 5, Ultra).

## 3. Lighting that avoids flat cards

- **Crown normals.**
  - Blend each card's normal toward a sphere or ellipsoid around the crown centre. Common tooling uses a mix of about
    0.8, so some noise is kept ([UE forum](https://forums.unrealengine.com/t/spherical-normals-for-trees-blender/98732)).
  - Stretch the sphere into a cone so the underside does not face straight down.
  - We already do this per card (`o = normalize((cc − crownC)/crownR)`) for culling; the same vector serves as a
    lighting normal. Use `mix(cardN, crownN, 0.6–0.8)`, then the leaf normal map at reduced strength.
  - HZD's `abs()` trick, or a flip by `gl_FrontFacing`, stops back faces going black.
- **Crown AO per vertex.** Crysis keeps AO in vertex alpha and HZD bakes it the same way. Bake it from the depth of each
  card inside the crown's hull, `1 − d/R`, and shape it toward the trunk and the underside. It costs nothing at run
  time, and our `leafExpo` already is this; keep it for the ambient and sky term, not for the sun's transmission.
- **Specular for waxy tropical leaves.**
  - Leaf BRDFs are Lambert plus a rough-interface specular lobe that barely changes with wavelength. Measured
    refractive index runs 1.2 to 1.7 and roughness 0.08 to 0.5, from very glossy leaves to nearly diffuse ones
    ([Bousquet et al. 2005](https://www.ipgp.fr/~jacquemoud/publications/bousquet2005b.pdf); ranges as quoted by Habel 2007).
  - Mango, almond and ficus belong at the glossy end, with GGX roughness about 0.3 to 0.4 on the upper side and about
    0.6 underneath. Neem and acacia sit near 0.6 to 0.7.
  - Use F0 0.04 (HZD) and specular colour white: the specular lobe is not green.
  - Sheen is not needed except on hairy undersides.
  - Three's `MeshStandardMaterial` already evaluates GGX. Today the material uses one roughness of 0.78; the cost is a
    roughness value per species and per side, which is free.
- **Edge-on cards.**
  - Fade alpha with `smoothstep(a, b, |N·V|)` on dither, as we do, or with CryEngine's angle fade
    ([CryEngine docs](https://www.cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1048607)).
  - Alternatively, push the vertices of near-edge-on cards toward the card centre, so they make no pixels rather than
    discarded pixels.
- **Alpha test, alpha-to-coverage and dithering.**
  - Alpha-to-coverage needs MSAA. Sharpened with `fwidth`, it gives anti-aliased cutout edges
    ([Golus](https://bgolus.medium.com/anti-aliased-alpha-test-the-esoteric-alpha-to-coverage-8b177335ae4f)).
    Our Low and Medium draw with canvas MSAA (`q.antialias && !q.light`), so it is an option there. High and Ultra use
    FXAA, so it is not.
  - Mip thinning: preserve coverage per mip ([Castaño](https://www.ludicon.com/castano/blog/?p=1218)), or scale alpha by
    `1 + mip·0.25` in the shader ([Golus, via lisyarus](https://lisyarus.github.io/blog/posts/exploring-ways-to-mipmap-alpha-tested-textures.html)).
  - Hashed alpha, a stable noise threshold, stops crowns thinning with distance
    ([Wyman and McGuire](https://research.nvidia.com/publication/hashed-alpha-testing)). Our IGN threshold is a
    screen-space version of this.
- **Discard cost on Apple GPUs.**
  - Apple's guidance is to draw opaque first, then alpha-test or discard geometry, and not to interleave them. Overdraw
    in non-opaque geometry "will depend on the HSR efficiency" ([WWDC20 10632](https://developer.apple.com/videos/play/wwdc2020/10632)).
  - A11 and later "improve fragment discard performance", but discard is still not opaque
    ([Apple](https://developer.apple.com/documentation/metal/tailor-your-apps-for-apple-gpus-and-tile-based-deferred-rendering)).
  - Three levers, in order:
    1. **Trim cards to the leaf silhouette.** Persson's particle trimming replaces a quad with a convex hull of the
       opaque texels; 4, 6 and 8 vertices cover about 60, 54 and 52% of the area
       ([slides](https://www.humus.name/Articles/Persson_GraphicsGemsForGames.pdf), [blog](https://www.humus.name/index.php?ID=266)).
       UE's particle cutouts do the same automatically
       ([forum](https://forums.unrealengine.com/t/how-do-i-use-particle-cutouts-in-4-11/361135)). Simplygon goes as far
       as opaque geometry that hugs the leaf
       ([Simplygon](https://simplygon.com/posts/5bc0307a-b796-4947-a845-965d0c46a3c8)). For leaf atlases this is a
       pipeline-time bake: an 8-gon per atlas cell, with clamp addressing.
    2. **Depth prepass with discard, then the full shader with depth-equal and no discard** (HZD). The expensive leaf
       shader then runs only once per pixel and is opaque to HSR. The price is a second vertex pass of the leaves.
       Measure it on the M3: it wins only if leaf shading is much dearer than leaf vertices.
    3. Shrink or remove cards by screen size, which our ranked card LOD already does.

## 4. Wind

**Crysis** ([ch. 16](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis)).
- *Main bending* pushes the whole plant along the wind, scaled by height, then **rescales to keep each vertex's
  distance from the root**, so nothing stretches:
  `bf = pos.z*bendScale; new.xy += wind.xy*bf; pos = normalize(new)*length(pos);`
- *Detail bending* uses vertex colours:
  - R: edge stiffness
  - G: per-leaf phase
  - B: branch stiffness
  - A: AO
- The waves are four smoothed **triangle waves**, `SmoothCurve(abs(frac(x+0.5)*2-1))`, at frequencies 1.975, 0.793,
  0.375 and 0.193. They are cheaper than `sin`. Leaf edges move along the normal, and branches move up and down.

**GPU Gems 3 ch. 6** (Zioma, EA/DICE, [NVIDIA](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees)).
- The tree is a 2 to 3 level hierarchy of rigid segments, each **rotating about its joint**.
- Rotations are quaternions concatenated down the chain. Each vertex blends its own branch's transform with its
  parent's, which hides the rigid joints.
- Branches facing the wind, beside it or downwind get different periodic motion. Phases are random per branch.
- The spring equation `m·a + c·v + k·x = f` is not solved. Frequency bands are superposed instead: stiffer and heavier
  trees get lower amplitude and frequency.

**SpeedTree** ([Games wind](https://docs.unity.com/en-us/speedtree-modeler/10/wind-games)).
- Levels: shared (whole tree, "almost always the only wind acting on the trunk"), branch motion on one or two levels
  (more costs too much), leaf ripple along the normal by a noise, and gusting as a rise and fall of strength.
- Frequencies rise from shared to branch to leaf.
- Branch wind is the dearest part of the vertex shader
  ([SDK](https://docs.unity3d.com/speedtree-runtime-sdk/manual/wind-shader-configuration.html)). Leaf *tumble*
  (rotation about the anchor) is much dearer than ripple.

**UE Pivot Painter 2** ([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/pivot-painter-tool-2.0-in-unreal-engine),
[80.lv](https://80.lv/articles/working-with-pivot-painter-2-0-in-unreal)).
- Per element it bakes into textures the pivot (16-bit), basis vectors, extent, parent index and depth in the
  hierarchy.
- The shader rotates each element about its own pivot and axis and inherits the parent's motion. Branches and leaves
  therefore **rotate** rather than slide.

**Horizon and Ghost of Tsushima.**
- HZD samples a global wind field, a 3D texture in cascades. It layers trunk bend weighted by a height gradient,
  branch motion by distance from the trunk, and leaf motion from a vertex-colour phase
  ([transcript](https://www.cnblogs.com/cainiao001/p/10635721.html)).
- Tsushima's wind is a single vector per scene, with magnitude modulated by time-varying Perlin noise so that gusts
  visibly cross fields, plus "vorticles" for local swirls
  ([Game Developer](https://gamedeveloper.com/design/using-vorticles-to-simulate-wind-in-i-ghost-of-tsushima-i-)).

**Measured real motion** ([Tadrist et al. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6000177), cherry tree in a
wind tunnel).
- Leaf modes are near **8 Hz**, leaf torsion about 6 Hz, and branch modes about **1 Hz**.
- Leaf flutter dominates below about 3 to 5 m/s and hardly grows with wind. Above that it is limited by
  reconfiguration, as leaves fold and overlap.
- Branch buffeting grows steadily, roughly as U^(11/6).
- In shader terms, flutter amplitude stays nearly constant, and the wind's strength shows in branch and trunk motion
  and in the mean lean.

**Why a banana waving like a sine looks wrong.**
1. `p.xz += sin(...)·p.y` **translates** vertices by height. A stiff leaf then shears and changes length, while a real
   one rotates about its petiole joint (Crysis renormalises for exactly this reason).
2. A single frequency in one phase across the plant reads as jelly and loops visibly.
3. It swings symmetrically about the rest pose, but wind gives a **mean downwind deflection** with oscillation about
   that, plus gust envelopes.
4. Amplitude ignores mass: a banana lamina is about 2 m long and heavy, so its motion is slow and damped.

**How large leaves actually move.**
- The abacá banana petiole is a hollow U-section. It **twists away from the wind** while the lamina **folds** along
  the midrib, which reduces drag without buckling (Ennos et al., *J. Exp. Bot.* 2000,
  [record](https://scilit.com/publications/6a3033f7555f683804e1e9825c641ca3)).
- The lamina has nothing mechanical to resist tears parallel to its veins, so wind frays it **into narrow strips**
  ([Skutch 1927](https://journals.uchicago.edu/doi/abs/10.1086/333800)).
- So the model for a banana leaf, from the petiole outward:
  - A rigid rotation of the whole leaf about the petiole base: pitch (droop and lift) and yaw/twist (turning away from
    the wind), at about 0.3 to 0.8 Hz, offset downwind by wind strength.
  - A slight bend along the midrib, increasing toward the tip.
  - Each torn strip as a ribbon whose flutter, at 3 to 8 Hz, grows from zero at the midrib to full at the margin, with
    its own phase.
  - An untorn leaf ripples only at the margin.
- A palm frond is the same with a different stiffness profile. The rachis bends as a cantilever, quadratic along its
  length and stiff near the crown, and the leaflets flutter about the rachis with amplitude rising toward their tips.
  Coconut fronds also yaw downwind as a group.

## 5. Recommendation

**One leaf material and one wind model.** Each preset is a `#define` set, under two new `Quality` fields,
`leafLight: 0–3` and `leafWind: 0–3`. Off costs nothing. Cards stay alpha-cut, trimmed to 8-gons in the pipeline.

**Textures.** No new fetch on any preset.
- The leaf normal map (`leaves_nrm`) carries normal XY. Its **B channel becomes transmission** (a vein-aware thickness,
  authored as in section 2), and Z is reconstructed with `sqrt(1−x²−y²)`, about 3 ALU.
- The albedo keeps coverage in its alpha.
- Per species and side, one uniform-array entry holds roughness, transmission tint and strength. It is read once per
  vertex into a varying, not indexed per pixel, which avoids the expensive const-array lookups on this GPU.

**Light, per preset** (pixel ALU added over today's leaf shader, estimated):

| Preset | Leaf lighting | Added ALU/px | Notes |
|---|---|---|---|
| Low | Crysis back term **per vertex** (`mix(−N·L·0.6+0.4, pow(V·−L,4), k)`) × the vertex's crown AO; hemisphere ambient; crown-blended normals; no normal map, no specular | ~0 (VS +10) | A2C with MSAA (already on) instead of dithered discard; test both |
| Medium | Per-pixel Frostbite lobe (distortion 0.2, power 4–6) × transmission from nrm.B × Beer-Lambert tint; wrapped −N·L back term; GGX specular per species | ~14 | Shadow from `leafSun`; drop the `leafExpo²` factor from transmission |
| High | Medium, plus transmission tint by species, separate roughness top/bottom from `gl_FrontFacing`, McAuley-wrapped diffuse | ~20 | The vein texture shows here |
| Ultra | High, plus an analytic crown optical depth: the ray-ellipsoid chord from the vertex toward the sun, in the **vertex shader**, `T *= exp(−σ·chord)`, which carries transmission past the shadow distance | ~20 (VS +15) | Also try the depth prepass with depth-equal and A/B it |

**Wind** (vertex shader only; no hash noise):
- Gust strength comes from a small tiling **noise texture sampled in the VS** and scrolled along the wind, which is
  cheaper here than hash noise. Phases are per instance (seed), per branch and per leaf. Waves are Crysis's smoothed
  triangle waves instead of `sin`.
- **Low:** trunk main-bend with Crysis length preservation (about 0.3 Hz, mean lean with the wind), plus one leaf
  ripple along the normal (about 6 Hz, small and constant amplitude).
- **Medium:** plus per-card rotation about the card's base pivot (pivot baked into the card attribute we already have).
  This is the "branch" level at about 1 Hz.
- **High and Ultra:** plus a true branch level. One pivot and axis per branch is baked in the pipeline, Pivot Painter
  style; rotations about it are composed with the trunk's.
- **Big leaves (banana, plantain, palms), from High down to Medium:**
  - A rigid petiole hinge. Pitch, plus a twist away from the wind that grows with its strength, at 0.3 to 0.8 Hz with a
    heavy, damped feel.
  - A midrib bend that rises toward the tip.
  - Strip flutter weighted by the distance from the midrib to the margin. Torn strips come from cuts in the mesh
    along the lateral veins, with a per-strip phase in a vertex channel.
  - On Low, the hinge only.
- Never translate a vertex by `sin(t + y)`.

**Before building:** load `perf-gate`. A/B each level on the M3 at eye level under a full crown, at High, comparing
today's material with the new one through the `Quality` fields. Then run the full look-check, with the sun behind the
crown and backlit reference photographs of each species.
