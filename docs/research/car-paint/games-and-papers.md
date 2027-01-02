# Car paint: how games and papers do it

Research notes, 1 January 2027. No game code was changed.

How to read the claims:

- A link with no mark: the page was opened and it supports the claim.
- **(unverified)**: seen only in a search result's text, or second-hand, or the page refused to open.
- **(own arithmetic)**: worked out here from sourced numbers. Not a claim from a source.
- **(our code)**: read in `src/npc/vehicleLook.ts`, `src/render/lighting/street.ts`, `src/render/lighting/post.ts` or three r186.1.

## Short answer

Car paint is two surfaces. The top one is clear varnish: nearly a perfect mirror, but weak. It sends back 4% of the light
face-on and most of it at a grazing angle. The one below is the colour: a dull pigment (solid paint) or a layer of small
metal plates (metallic paint), which is itself a soft coloured mirror.

Real-time paint looks like plastic when one of these is missing:

1. There is nothing bright and nothing dark for the varnish to mirror.
2. The colour layer is a bright matt surface with its own wide white shine. That is what plastic is.
3. The car mirrors sky where its own body, the road or the next car should be.
4. The panels are not smooth enough for the mirror picture to run along them cleanly.

Three things in our code match these causes directly (our code):

- **Solid paint has a second white shine under the varnish.** three gives the base layer its usual 4% reflection, here at
  roughness 0.48. Under varnish of the same index it should be about zero (section 2.1).
- **Metallic paint is only 0.55 metal.** Nearly half of it is matt colour. BeamNG and both three.js car examples use 0.9
  to 1.0 (section 3). MaterialX's two car paints are not metal at all, but they are not metallic paints either.
- **Bloom runs at night only.** By day a sun glint on paint cannot glow.

## 1. Games

### 1.1 Side by side

| Game | What cars mirror | Size and rate | What is in it | Paint |
|---|---|---|---|---|
| GTA V | [One live cube, turned into two paraboloid maps with mips](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/) | 128 px a face, HDR, all six faces every frame, about 30 draws a face | Ground, sky, large buildings. No cars, no people | Specular map: strength, gloss, Fresnel |
| Red Dead Redemption 2 | [Live cube at the camera, lit from a thin G-buffer](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2) | Every frame. Size not noted here | Static things only, at lower detail. Large-scale baked occlusion goes in too | No cars |
| BeamNG | [Live cube for the player's car only; SSR replaces it where it hits](https://documentation.beamng.com/modding/lighting/reflections/) | [128 px and 1 face an update (Lowest) to 1024 px and 2 faces (Ultra)](https://documentation.beamng.com/modding/lighting/lightingquality/) | Reach 50 m (Lowest) to 300 m (Ultra), detail 0.1 to 0.75 | [Paint layer: metal 1, clear coat 1, orange-peel detail map at 0.3](https://documentation.beamng.com/modding/materials/vehicle/typicalmaterials/) |
| Driveclub | [Screen-space reflections mixed with live light probes](https://blog.playstation.com/2014/06/05/51-details-about-driveclub-on-ps4/) | [Low resolution, blocky up close](https://gamrconnect.vgchartz.com/post.php?id=6733716) | Live surroundings, not pre-made cubes | Base, primer, colour, two metallic coats, clear coat |
| Forza Horizon 3 | Live cube every frame, with HDR time-lapse skies [(unverified)](https://www.inkl.com/news/how-forza-horizon-3-s-perfect-skies-were-made) | Every frame (unverified) | [Gain from HDR sky light noted here](https://wccftech.com/?p=276310) | not found |
| Forza Horizon 4 | [Ultra: live reflections on panels. High: simpler ones, and the car looks duller. Low: none](https://www.pcgamesn.com/forza-horizon-4/forza-horizon-4-pc-graphics-performance) | not found | not found | [Nearly 900 real paints measured, then fitted to the shading model](https://gdcvault.com/play/1026360/Physically-Based-Calibration-Accurate-Material) |
| Forza Horizon 5 | [Ray-traced car reflections since an update: Extreme full, Ultra half resolution](https://www.pcgamesn.com/forza-horizon-5/ray-tracing-update) | n/a | n/a | not found |
| Forza Motorsport (2023) | [Ray traced: surroundings and the car's own parts](https://gamingbolt.com/forza-motorsport-graphics-analysis-a-new-visual-benchmark-for-racing-games). Live cubes at 30 fps shared by all cars [(unverified)](https://www.neogaf.com/threads/digital-foundry-forza-motorsport-on-xbox-series-x-s-the-digital-foundry-tech-review.1661971/) | see left | see left | [Paints measured with a spectrophotometer](https://news.xbox.com/en-us/2023/01/25/forza-motorsport-delivers-a-generational-leap-in-fidelity-immersion-and-realism/) |
| Gran Turismo 7 | [Ray tracing in replays and photo mode on PS5: own mirrors and wings, and other cars](https://www.thedrive.com/news/gran-turismo-7-will-get-a-ps5-pro-update-with-raytracing-at-60-fps.md). In races on PS5 Pro | Cube size and rate: **not found** | see left | Colours from spectral measurement (unverified) |
| GTA VI | [Ray-traced lighting and reflections; method not published](https://consolepulse.com/multiplatform/gta/news/gta-6-ps5-graphics-digital-foundry-analysis). [Planar and screen-space reflections also seen in places](https://www.notebookcheck.net/GTA-6-How-does-PS5-compare-to-GTA-5-Enhanced-on-PC.1385330.0.html) | not public | not public | not public |
| Cyberpunk 2077 (no RT) | [Full-resolution screen-space reflections over an array of probes](https://c0de517e.blogspot.com/2020/12/hallucinations-re-rendering-of.html) | Probes updated over several frames | The study does not cover cars | [Coat with one tint seen face-on and another from the side](https://wiki.redmodding.org/cyberpunk-2077-modding/modding-guides/vehicles/new-crystalcoat-tm-guide) |
| Need for Speed: Hot Pursuit (2010) | [Cars drawn forward with image-based light, HDR, filmic tone map](https://history.siggraph.org/?p=73394) | not found | not found | not found |
| CSR Racing 2 (phones) | [Static image-based light plus tricks that suggest moving reflections](https://gdcvault.com/play/1022998/Delivering-Console-Car-Visuals-on) | Static | n/a | Car-paint simulation, HDR-like adaptation |
| Mafia III | [Screen-space plus traced cube-map array, both blurred in advance](https://gdcvault.com/play/1025229/Real-Time-Reflections-in-Mafia) | Full resolution, about 3 ms on PS4 at 1080p | n/a | not found |

Nothing technical was found for **Need for Speed Heat or Unbound**, or for **The Crew**.

### 1.2 What the table says

**A small live cube is a normal answer.** GTA V ships 128 px. Ours is 256 on High and 384 on Ultra (our code). Three
differences matter more than size:

- GTA V takes all six faces every frame. Ours takes one face every other frame, and only after the eye has gone 4 m. So a
  new picture arrives in a step, at least 11 frames after it began (own arithmetic).
- GTA V's cars do not reflect other cars either. Players accepted that. Ray-traced games sell the difference:
  [the change shows most in passing cars on the player's own car](https://www.thedrive.com/news/gran-turismo-7-will-get-a-ps5-pro-update-with-raytracing-at-60-fps.md).
- GTA V chose paraboloid maps [partly to keep detail straight up, because roofs and bonnets face the sky](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/).
  A cube already has that detail.

**The ground under a car is what screen-space reflections add.** BeamNG says SSR
[takes over where it has a hit and leaves the cube where it has none](https://documentation.beamng.com/modding/lighting/reflections/).
It shows the road in the lower half of the doors (unverified). Even so,
[SSR and specular occlusion are off in every BeamNG preset](https://documentation.beamng.com/modding/lighting/lightingquality/).

**Dark under and between parts.** Ray-traced occlusion in Forza Motorsport
[gives the soft shadow under and over the body, so cars do not look pasted on](https://gamingbolt.com/forza-motorsport-graphics-analysis-a-new-visual-benchmark-for-racing-games).
GTA V uses [half-resolution ambient occlusion with a depth-aware blur](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/).
Cyberpunk [seems to keep diffuse and specular apart so each can have its own occlusion](https://c0de517e.blogspot.com/2020/12/hallucinations-re-rendering-of.html)
(that author's guess).

**Measured paints.** Forza's makers treat paint as data: real panels measured, then the shader's few inputs fitted to them.
We cannot measure, but a small table of hand-set paints per colour family is the same idea.

**Panel normals.** Racing-game cars commonly use
[face-weighted vertex normals, so large flat panels stay flat and the bevels bend](https://forums.polycount.com/discussion/comment/2425349).

## 2. Papers, engines and talks

### 2.1 The layers

**The simple clear coat.** glTF's model is a [mix of base and coat by Fresnel, 4% face-on rising to 100%](https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Khronos/KHR_materials_clearcoat/README.md).
The coat may have its own normal. It has no colour and no thickness. three r186 does this: the base is multiplied by
`1 - coat x Fresnel`, then the coat is added (our code).

**The base loses its own shine under varnish.** Reflection comes from a change of index. Pigment sits in resin of about the
same index as the varnish, so there is almost no change. [Filament corrects the base for this](https://google.github.io/filament/Filament.md.html):
`f0base = (1 - 5 sqrt(f0))^2 / (5 - sqrt(f0))^2`.

| Base F0 in air | Under a coat of index 1.5 (own arithmetic) |
|---|---|
| 0.04 (solid paint) | 0.00 |
| 0.5 (mid metal) | 0.35 |
| 0.8 (bright metal) | 0.72 |

three does not do this. So our solid paint carries a wide, white, roughness 0.48 sheen that real paint does not have
(our code). **This is a strong candidate for the plastic look on solid colours.** The fix is small and costs nothing.

The examples disagree here. MaterialX's OpenPBR car paint gives [base and coat the same index, 1.6](https://raw.githubusercontent.com/AcademySoftwareFoundation/MaterialX/main/resources/Materials/Examples/OpenPbr/open_pbr_carpaint.mtlx), so there is no
step between them and no base shine. Its older Standard Surface car paint keeps [a full white base shine at roughness
0.4](https://raw.githubusercontent.com/AcademySoftwareFoundation/MaterialX/main/resources/Materials/Examples/StandardSurface/standard_surface_carpaint.mtlx). So try it with a switch and judge by eye.

**The varnish darkens and deepens the colour.** Light bounces back down from under the coat and meets the pigment again.
OpenPBR gives [a darkening term for this](https://academysoftwarefoundation.github.io/OpenPBR/), and Arnold describes
[the same effect as varnished wood looking richer](https://help.autodesk.com/cloudhelp/ENU/AR-Core/files/ac-shading/ac-surface-shaders/ac-standard-surface/arnold_user_guide_ac_standard_surface_ac_standard_coat_html.html).
For a fully matt base and index 1.5 (own arithmetic):

| Colour channel before | After |
|---|---|
| 0.80 | 0.62 |
| 0.50 | 0.29 |
| 0.20 | 0.09 |
| 0.05 | 0.02 |

A red of (0.6, 0.05, 0.05) becomes (0.38, 0.02, 0.02): darker, and its red-to-green ratio goes from 12 to 18.
Caution: a colour picked from a photograph of a car already includes this. Apply it only to colours that do not.

**A tinted coat** gets deeper towards the edge, because light crosses more of it. OpenPBR gives
[the path-length formula](https://academysoftwarefoundation.github.io/OpenPBR/). This is candy paint. Few Accra cars need it.

**Cheap forms.** Filament uses [GGX with the Kelemen visibility term, `1 / (4 LoH^2)`](https://google.github.io/filament/Filament.md.html)
for the coat. It calls the layered base-roughness change small enough to ignore.

### 2.2 Flop: metallic paint changes with angle

Metallic paint is bright facing the light and dark to the side. The metal plates lie almost flat.
[NIST measured them](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=860366): tilted by about 3 degrees (half width)
in the microscope, about 6 degrees when fitted to reflectance.

How others draw it:

- **AxF (measured paint) in Unity**: [a colour table over angle, times one matt and several specular lobes, plus a flake
  texture](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@9.0/manual/AxF-Shader).
- **mental ray**: [a near-black edge colour, a base colour and a lit colour, each with a falloff](https://help.autodesk.com/cloudhelp/2016/ENU/mental-ray-docs/mr_docs/shaders/paint/paint.html).
- **VRED**: [a second flake colour for flip-flop paints](https://help.autodesk.com/cloudhelp/2026/ENU/VRED-Basics/files/VRED-Editors-and-Modules/Materials/Truelight-Materials-Reference/VRED_Truelight_Materials_Metallic_Carpaint.html).
- **Cyberpunk**: [two coat tints, face-on and side-on](https://wiki.redmodding.org/cyberpunk-2077-modding/modding-guides/vehicles/new-crystalcoat-tm-guide).
- **Papers**: a smooth part of several lobes plus a flake texture. One more lobe cut the error by over 20% for many paints
  [(unverified: Rump 2008)](https://www.old.cescg.org/CESCG-2008/papers/Bonn-Rump-Martin.pdf).

A fully metal base at roughness 0.4 to 0.5 already gives most of the flop. An edge colour,
`mix(face, edge, pow(1 - NdotV, k))`, gives the rest for a few instructions.

### 2.3 Flakes

Real flakes are [about 16 micrometres across and 1 thick](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=860366).
Ours are about 0.55 mm (our code), some 30 times larger (own arithmetic). At any normal distance a real flake is far below
a pixel, so the eye sees a fine shimmer and not dots.

- **Flakes should answer lights, not the surroundings.** A thesis on real-time car paint found that
  [using flake normals in the environment lookup turns the surface matt or makes it look like orange peel](https://www.cse.chalmers.se/~uffe/xjobb/rapport.johan.nilsson.pdf).
  Ours bend the base normal before the reflections are read (our code), so they do affect the lookup.
- Artists report the same: [a flake normal map made the whole surface look bumpy](https://forums.unrealengine.com/t/translucent-material-function-layered-car-paint-shader/280677?page=2).
  They also say sparkle is slight on ordinary metallic paint and shows only very close.
- **Stable glints** now run in real time. [Deliot and Belcour (2023)](https://ar5iv.labs.arxiv.org/html/2306.05051), RTX 2080,
  1080p: a sphere went from 0.49 to about 0.8 ms; a full scene from 0.53 to about 1.35 ms. Older methods took 4 to 6 ms on that
  scene. It works per light, needs good UVs and does not conserve energy.
- [Kneiphof and Klein (2025)](https://arxiv.org/html/2507.02674) extend glints to environment light, with a metallic car as
  their lead picture. It needs twice the filtered-cube memory, re-filtered when the light changes. Timings: unverified.

For us: keep simple flakes, near only, sun and lamps only, fading into the base roughness. Skip the glint papers.

### 2.4 Orange peel

Spray paint dries with faint waves. The eye [sees 0.3 to 10 mm waves at 40 cm, and 3 to 30 mm at 3 m; they are about a
micrometre high](https://www.pcimag.com/articles/94460-controlling-appearance).

- It belongs on the coat only. AxF keeps [the orange-peel normal on the coat and the smooth mesh normal on the
  base](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@9.0/manual/AxF-Shader).
- The Chalmers thesis used [one octave of smooth noise, just enough to bend the reflection, and no finer octaves](https://www.cse.chalmers.se/~uffe/xjobb/rapport.johan.nilsson.pdf).
- BeamNG uses [a detail normal map at strength 0.3](https://documentation.beamng.com/modding/materials/vehicle/typicalmaterials/).
- Too much does harm. A V-Ray guide warns that strong bump or roughness
  ["will quickly make it look like plastic"](https://novedge.com/blogs/design-news/v-ray-tip-creating-realistic-automotive-paint-with-v-ray-mtl).

It only works once the reflection is sharp. At 256 px a face there is little to bend, so it comes late in the order.

### 2.5 Reading the surroundings

**Split sum.** Blur the cube for each roughness in advance, then multiply by a small table. See
[Karis 2013](https://neil3d.github.io/reading/assets/slides/s2013_pbs_epic_slides.pdf). The blur assumes you look
straight along the normal, which loses the long streaks at grazing angles (unverified).

**Proper blur or box mips.** Ours are box mips (`generateMipmaps`, our code). McGuire showed
[a formula that picks the right box mip for a given gloss](https://casual-effects.blogspot.com/2011/08/plausible-environment-lighting-in-two.html);
errors are largest at cube corners and for rough surfaces. For the sharp coat, box mips are fine. For the metallic base at
0.45 they will look blocky. A proper filter of a 128 cube took
[0.16 to 0.73 ms on a GTX 980](https://research.activision.com/publications/archives/fast-filtering-of-reflection-probes).
It is needed only when a new cube is finished.

**Resolution.** A common tutorial calls [128 px enough for most things, but says to raise it for many smooth surfaces,
naming cars](https://learnopengl.com/PBR/IBL/Specular-IBL). One cube texel on a flat panel, 1080 lines, 60 degree view
(own arithmetic):

| Face | Degrees a texel | Screen pixels a texel | Memory, one half-float cube with mips |
|---|---|---|---|
| 128 | 0.70 | 12.7 | 1.0 MB |
| 256 (High today) | 0.35 | 6.3 | 4.2 MB |
| 384 (Ultra today) | 0.23 | 4.2 | 9.4 MB |
| 512 | 0.18 | 3.2 | 16.8 MB |
| 1024 | 0.09 | 1.6 | 67 MB |

Curved panels shrink the reflection, so the blur shows mainly on flat doors and bonnets seen close.

**Seams.** [WebGL2 always filters across cube edges](https://github.com/KhronosGroup/WebGL/issues/1528). Nothing to do.

**Parallax correction.** Hit a box or sphere first, then look up from the cube's centre. It suits
[box-shaped places](https://developer.valvesoftware.com/wiki/Parallax_Corrected_Cubemaps) (unverified). We use a 16 m
sphere (our code). A street is a corridor: a ground plane plus two side walls would place the kerb and the horizon better.

**Shimmer.** Tokuyoshi and Kaplanyan [widen the highlight by how fast the normal turns inside a pixel](https://www.jcgt.org/published/0010/02/02/paper-lowres.pdf).
Variance 0.159, cap 0.18, about 0.1 ms at 1080p on a laptop chip. three r186 has a simpler version: it adds the change of
normal straight to the roughness (our code). Our `street()` also widens its lookup by the same change. So the coat is
blurred twice where panels curve. For the cube lookup, one of the two should go.

### 2.6 Occlusion of reflections

- **From ambient occlusion**: Filament lists [Lagarde's formula](https://google.github.io/filament/Filament.md.html):
  `clamp(pow(NdotV + ao, exp2(-16 rough - 1)) - 1 + ao, 0, 1)`, for surroundings only, never for lights. three has it, but
  only with an AO texture, and it multiplies the coat by plain AO instead (our code).
- **Horizon**: [fade a reflection that points back into the surface, `h = min(1 + dot(r, n), 1)`, times h squared](https://google.github.io/filament/Filament.md.html),
  with n the smooth normal. Only matters where a normal map or flakes bend the normal.
- **Better**: a visibility cone matched with the reflection lobe [(unverified: Jimenez 2016)](https://blog.selfshadow.com/publications/s2016-shading-course/activision/s2016_pbs_activision_occlusion.pdf).
- **Shapes**: a box has an [exact occlusion formula from its twelve edges](http://iquilezles.org/articles/boxfunctions/), valid while
  the whole box is in view. Enough for a car-shaped dark patch on the road and on its neighbour's doors.

### 2.7 Light range and the sun

Outdoor light, [Filament's table](https://google.github.io/filament/Filament.md.html): sun 100,000 to 105,000 lux, sky
20,000 to 25,000, clear midday.

What that means for paint (own arithmetic, cd/m2):

| Thing | Brightness | Reflected by the coat face-on (4%) | At 75 degrees (25%) |
|---|---|---|---|
| Clear sky, mean | 8,000 | 320 | 2,000 |
| White wall in sun | 33,000 | 1,300 | 8,400 |
| Red matt base, 0.2, in sun | 8,300 | it is the base | it is the base |
| Sun's disc | about 1,500,000,000 (unverified solid angle) | 60,000,000 | clipped |

Three lessons:

1. On a bright matt base in full sun the coat's face-on reflection is **lost**. Only a dark base, a metal base, a grazing
   angle or the sun itself shows it. So reflections are fixed partly by making the base darker.
2. Walls in the sun are about four times brighter than the sky. That contrast must survive into the cube. Ours cuts the
   sky at 6 and then lifts bright parts by up to 3.8 times in the shader (our code), which is a guess at the range it cut.
3. The sun must be a light and not a cube texel. [Epic's course notes say sizeless lights give highlights far too
   small](https://cs418.cs.illinois.edu/website/text/ue4-pbr.html) and widen them. At our floor roughness of 0.0525 the
   highlight's half width is about 0.2 degrees, and the sun's own radius is 0.27 (own arithmetic). So the glint is a pixel
   or less, and without bloom by day it stays one.

Photographers say the same. [Cars are lit by large bright surfaces they mirror, not by small lamps](https://theasc.com/article/ready-shot-craft-car-talk-employing-reflections-in-lighting-automobiles/),
and outdoors often after sunset, when the sky is a smooth gradient.

## 3. Numbers

### Material

| Quantity | Value | Source |
|---|---|---|
| Coat index | 1.5 (F0 0.04) | [Filament](https://google.github.io/filament/Filament.md.html), [physicallybased.info](https://physicallybased.info/) |
| Coat index, newer default | 1.6 (F0 0.053) | [OpenPBR](https://academysoftwarefoundation.github.io/OpenPBR/) |
| Coat roughness, new car | 0 to 0.03 | [MaterialX](https://raw.githubusercontent.com/AcademySoftwareFoundation/MaterialX/main/resources/Materials/Examples/StandardSurface/standard_surface_carpaint.mtlx), [three.js car](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_materials_car.html) |
| Coat roughness, satin / matt | 0.1 / 1.0 on VRED's own scale | [VRED](https://help.autodesk.com/cloudhelp/2026/ENU/VRED-Basics/files/VRED-Editors-and-Modules/Materials/Truelight-Materials-Reference/VRED_Truelight_Materials_Metallic_Carpaint.html) |
| Metallic base: metal, roughness | 1.0, 0.5 | [three.js car](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_materials_car.html) |
| Same, with flakes | 0.9, 0.5, flake normal 0.15 | [three.js clear coat](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_materials_physical_clearcoat.html) |
| Base roughness, paints that are not metal | 0.4 (Standard Surface), 0.3 (OpenPBR) | [MaterialX](https://raw.githubusercontent.com/AcademySoftwareFoundation/MaterialX/main/resources/Materials/Examples/StandardSurface/standard_surface_carpaint.mtlx), [OpenPBR example](https://raw.githubusercontent.com/AcademySoftwareFoundation/MaterialX/main/resources/Materials/Examples/OpenPbr/open_pbr_carpaint.mtlx) |
| Base roughness from flake tilt | about 0.38 to 0.47 | own arithmetic from [NIST](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=860366) |
| Reflection face-on / at the edge, artist tools | 0.1 / 1.0 | [Redshift](https://help.maxon.net/r3d/cinema/en-us/Content/html/Car+Paint.html) |
| Solid paint, base specular under the coat | 0 | own arithmetic from [Filament](https://google.github.io/filament/Filament.md.html) |
| Albedo per metallic colour | **not found** in a source that opened | |

### The real thing

| Quantity | Value | Source |
|---|---|---|
| Flake size | 16 x 1 micrometres, 5% by mass | [NIST](https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=860366) |
| Flake grades sold | 10 to 16 micrometres | (unverified) |
| Pearl flake | mica about 500 nm, oxide coat 50 to 150 nm | [PCI](https://www.pcimag.com/articles/83638-plate-like-pigments-in-automotive-paints-a-review) |
| Whole paint, factory | 90 to 120 micrometres | [PPG](https://ppg.com/refinish-anz/en-AU/support/oem-paint-support/oem-film-builds) (unverified) |
| Clear coat alone | 38 to 102 micrometres | [The Ultimate Finish](https://theultimatefinish.co.uk/car-care-blog/?p=1960) (unverified) |
| Orange peel, short / long waves | 0.3 to 1.2 mm / 1.2 to 12 mm | [Filip et al.](https://library.utia.cas.cz/separaty/2023/RO/filip-0575635.pdf) |

### Coat reflection by angle (F0 0.04, own arithmetic)

| 0 | 45 | 60 | 70 | 75 | 80 | 85 degrees |
|---|---|---|---|---|---|---|
| 4% | 4% | 7% | 16% | 25% | 41% | 65% |

## 4. Techniques: effect, cost, WebGL2

Costs marked * are judgements made here, not measurements. Measure before use.

| Technique | What changes in the picture | GPU cost | WebGL2 |
|---|---|---|---|
| No base shine under the coat (solid paint) | The milky plastic sheen goes; colour gets deeper | None* | Yes |
| Metallic base to metal 1, roughness about 0.45 | The body itself mirrors sky and ground softly, in its colour; flop appears | None* | Yes |
| Coat darkening | Darker, richer solid colours; reflections stand out | A few instructions* | Yes |
| Edge colour for flop | Sides fall darker, face stays bright | A few instructions* | Yes |
| Real HDR in the cube, no cut at 6 | Sky and sunlit walls read as light | None; half floats already* | Yes |
| Sun highlight with a size | A glint you can see, not one pixel | A few instructions* | Yes |
| Bloom by day on glints only | Glints glow | One half-resolution blur chain, as at night now* | Yes |
| Reflection occlusion, baked per vertex | Sills, arches, grilles and shut lines go dark; the car sits down | One vertex value, a few instructions* | Yes |
| Road plane in the reflection | A clean horizon line along the doors | A few instructions* | Yes |
| Dark patch under the car (box formula) | The car stops floating | Small, on few pixels* | Yes |
| Neighbour cars as boxes in the reflection | Cars mirror cars, roughly | Per nearby box, per pixel: keep to 2 or 3, High and Ultra* | Yes |
| Face-weighted normals | Reflections run straight along panels | None at run time; done in the pipeline | Yes |
| Orange peel on the coat | Slight life in close reflections | One texture read, near only* | Yes |
| Proper roughness blur of the cube | Smooth soft reflections in metallic paint | [0.16 to 0.73 ms for 128 px, GTX 980](https://research.activision.com/publications/archives/fast-filtering-of-reflection-probes), once per new cube | Yes, as draws; no compute |
| Cube at 512 | Half the texel size of 256 | Four times the pixels a face; same draws | Yes |
| Variance specular AA | Less shimmer on edges | [About 0.1 ms](https://www.jcgt.org/published/0010/02/02/paper-lowres.pdf) | Yes |
| Screen-space reflections on cars | Road and neighbours in the lower doors | [About 3 ms at full resolution with cube tracing, PS4](https://gdcvault.com/play/1025229/Real-Time-Reflections-in-Mafia) | Yes; Ultra only |
| Glints (Deliot and Belcour) | Stable sparkle at all distances | [0.3 to 0.85 ms, RTX 2080](https://ar5iv.labs.arxiv.org/html/2306.05051) | Likely (unverified) |
| Ray-traced reflections | Own parts and other cars, right | Not for this budget | No |

## 5. Why paint reads as plastic

Ranked by how many of the **opened** sources name or show the cause. Sources that only offer a fix count too. The sample is
small, so treat close ranks as equal. The last column is a judgement from reading our code, not from pictures.

| # | Cause | Sources | In our renderer |
|---|---|---|---|
| 1 | **Nothing worth mirroring**: too dim, too flat, no HDR | 7: [Unity thread](https://discussions.unity.com/t/car-paint-gloss-shine-pbr/563817), [Creative Bloq](https://creativebloq.com/advice/6-expert-tips-for-better-3d-renders), [ASC](https://theasc.com/article/ready-shot-craft-car-talk-employing-reflections-in-lighting-automobiles/), [PCGamesN](https://www.pcgamesn.com/forza-horizon-4/forza-horizon-4-pc-graphics-performance), [Wccftech](https://wccftech.com/?p=276310), [Hot Pursuit](https://history.siggraph.org/?p=73394), [three.js car](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_materials_car.html) | **Likely.** Sky cut at 6, upward coat reflections scaled to 0.75, sideways ones lifted 3.5 times to make up |
| 2 | **No occlusion**: mirrors sky where the body or road should be | 6: [Unreal thread](https://forums.unrealengine.com/t/interesting-post-from-answerhub-on-how-to-setup-a-layer-car-paint-shader/3666?page=4), [GamingBolt](https://gamingbolt.com/forza-motorsport-graphics-analysis-a-new-visual-benchmark-for-racing-games), [Filament](https://google.github.io/filament/Filament.md.html), [RDR2](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2), [Cyberpunk](https://c0de517e.blogspot.com/2020/12/hallucinations-re-rendering-of.html), [BeamNG](https://documentation.beamng.com/modding/lighting/lightingquality/) | **Yes.** No reflection occlusion on cars; only the screen AO pass |
| 3 | **One layer instead of two** | 5: [Unity thread](https://discussions.unity.com/t/car-paint-gloss-shine-pbr/563817), [Creative Bloq](https://creativebloq.com/advice/6-expert-tips-for-better-3d-renders), [Unreal thread](https://forums.unrealengine.com/t/interesting-post-from-answerhub-on-how-to-setup-a-layer-car-paint-shader/3666?page=4), [Driveclub](https://blog.playstation.com/2014/06/05/51-details-about-driveclub-on-ps4/), [glTF](https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Khronos/KHR_materials_clearcoat/README.md) | Two layers exist, but the lower one keeps a shine it should lose |
| 4 | **Weak or wrong Fresnel** | 5: [Polycount](https://forums.polycount.com/discussion/180719/bmw-m-3-unity3d), [Creative Bloq](https://creativebloq.com/advice/6-expert-tips-for-better-3d-renders), [mental ray](https://help.autodesk.com/cloudhelp/2016/ENU/mental-ray-docs/mr_docs/shaders/paint/paint.html), [Redshift](https://help.maxon.net/r3d/cinema/en-us/Content/html/Car+Paint.html), [glTF](https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Khronos/KHR_materials_clearcoat/README.md) | The curve is right; the lifts by direction bend it |
| 5 | **Base not metal, or no flop** | 4: [AxF](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@9.0/manual/AxF-Shader), [mental ray](https://help.autodesk.com/cloudhelp/2016/ENU/mental-ray-docs/mr_docs/shaders/paint/paint.html), [BeamNG](https://documentation.beamng.com/modding/materials/vehicle/typicalmaterials/), [three.js car](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/webgl_materials_car.html) | **Yes.** Metal 0.55, no edge colour |
| 6 | **Too much bump, or flakes that roughen** | 3: [V-Ray tip](https://novedge.com/blogs/design-news/v-ray-tip-creating-realistic-automotive-paint-with-v-ray-mtl), [Unreal thread 2](https://forums.unrealengine.com/t/translucent-material-function-layered-car-paint-shader/280677?page=2), [Chalmers](https://www.cse.chalmers.se/~uffe/xjobb/rapport.johan.nilsson.pdf) | **Close up.** Flakes bend the reflection lookup |
| 7 | **Blurred or coarse reflection** | 3: [Driveclub review](https://gamrconnect.vgchartz.com/post.php?id=6733716), [LearnOpenGL](https://learnopengl.com/PBR/IBL/Specular-IBL), [BeamNG](https://documentation.beamng.com/modding/lighting/lightingquality/) | **Likely.** 256 px, blurred twice on curves, coat roughness raised low on the body |
| 8 | **Lumpy normals** | 2: [Polycount](https://forums.polycount.com/discussion/comment/2425349), [Tokuyoshi](https://www.jcgt.org/published/0010/02/02/paper-lowres.pdf) | **Likely**, after remeshing. Check with a striped test environment |
| 9 | **Sun highlight too small, no glow** | 2: [UE4 notes](https://cs418.cs.illinois.edu/website/text/ue4-pbr.html), [Filament](https://google.github.io/filament/Filament.md.html) (which judged a sized sun not worth its cost) | **Yes.** Point sun, bloom at night only |
| 10 | **Base too bright** | 1: [OpenPBR](https://academysoftwarefoundation.github.io/OpenPBR/), plus forum answers (unverified) | **Likely** on solid paint |
| 11 | **Other cars missing from the reflection** | 1: [The Drive on GT7](https://www.thedrive.com/news/gran-turismo-7-will-get-a-ps5-pro-update-with-raytracing-at-60-fps.md) | True, but GTA V ships the same |

Count and effect are not the same. Causes 3, 5 and 10 are cheap to fix here, and they decide whether the work on 1 can be
seen at all.

## 6. Suggested order of work

1. Base layer: no shine under the coat on solid paint; metallic to metal 1 at about 0.45; darkening tried on solid colours.
2. Cube range: remove the cut at 6, the lift, the 0.75 and the 3.5. Look at the plain result first. Then set one exposure.
3. Reflection occlusion per vertex, a road plane in the lookup, a dark patch under the car.
4. Sun highlight with the sun's size, and daytime bloom for what is far above white.
5. A striped environment in the playground to judge normals. Face-weighted normals where stripes wobble.
6. Flakes out of the cube lookup. Edge colour. One blur, not two.
7. Then cube size, proper blur, orange peel. Neighbour boxes and SSR last, for High and Ultra.

Steps 1, 2 and 6 add almost no work a pixel. They can be tried with switches in one sitting.

## 7. Not verified, or not found

- Forza Horizon 3's and Forza Motorsport's live cubes: the pages refused to open.
- Gran Turismo 7: no cube size, rate or paint model found. The 2025 SIGGRAPH slides were too large to open;
  [the course page](https://blog.selfshadow.com/publications/s2025-shading-course/) says that talk is about tone mapping.
- GTA VI: nothing published on how its car reflections are made.
- Need for Speed Heat and Unbound, The Crew: nothing technical found.
- Forza Horizon 4's paint talk and CSR Racing 2's talk: abstracts only.
- Rump 2008, Gunther 2005, Jimenez 2016, Drobot 2017, Unreal 4.25's clear coat post: search text only.
- Paint thickness figures and flake grades: search text only.
- Measured albedo per metallic colour: not found.
- Nobody has looked at our cars for this report. The last column of section 5 comes from reading code.
