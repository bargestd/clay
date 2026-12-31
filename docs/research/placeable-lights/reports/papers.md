# Placeable lights: what the papers and talks say

27 Dec 2026. Every link was opened. Marks used:
- **Derived**: my own arithmetic or inference, not from a source.
- **Unverified**: not confirmed.
- **Not read**: the Frostbite course notes, the Heitz and Hill slides on lines and disks, the 2016 LTC slides and the idTech 6 deck. All were too large or did not load. The authors' code, a slide transcript or an outside study stand in.

## 1. Area lights

### The two families

**Linearly Transformed Cosines (LTC).** The light's corners are moved by a matrix fitted to the material's roughness and view angle, then integrated exactly.
- The authors' code covers [quad, line and disk](https://github.com/selfshadow/ltc_code).
- All three shapes read the same two 64 x 64 tables: [quad](https://raw.githubusercontent.com/selfshadow/ltc_code/master/webgl/shaders/ltc/ltc_quad.fs), [line](https://raw.githubusercontent.com/selfshadow/ltc_code/master/webgl/shaders/ltc/ltc_line.fs), [disk](https://raw.githubusercontent.com/selfshadow/ltc_code/master/webgl/shaders/ltc/ltc_disk.fs).
- Memory: [112 KB](https://ar5iv.labs.arxiv.org/html/2203.11904).

**Representative point (Karis, Epic, 2013).** Pick the point on the light nearest the reflection ray, use it as an ordinary point light for the highlight, and scale the energy down. No textures. All of the following is from the [course notes](https://cgvr.informatik.uni-bremen.de/teaching/cg_literatur/Brian%20Karis%20-%20Real%20Shading%20in%20Unreal%20Engine%204,%202013%20Siggraph%20Course.pdf). L is the vector to the light's centre, r the reflection vector, R the radius, α the GGX roughness term, d the distance.

| Part | Formula |
|---|---|
| Sphere, highlight point | c = (L·r)r − L; P = L + c · saturate(R / length(c)) |
| Widened roughness | α' = saturate(α + R / (3d)) |
| Sphere energy | multiply by (α / α')² |
| Tube, diffuse (ends L0, L1) | 2 · saturate(n·L0/(2·len0) + n·L1/(2·len1)) / (len0·len1 + L0·L1 + 2) |
| Tube, highlight point (Ld = L1 − L0) | t = ((r·L0)(r·Ld) − L0·Ld) / (len(Ld)² − (r·Ld)²), clamped to 0..1 |
| Tube energy | multiply by α / α' |

The notes print c with the opposite sign. A course page [points out the sign error](https://cs418.cs.illinois.edu/website/text/ue4-pbr.html), and the table has it corrected.

### Cost and faults

| Method | Lookups | Measured cost | Where it fails |
|---|---|---|---|
| Point light with a profile | 1 (profile) | [0.11 ms at 1080p on a 2080 Ti, 0.17 on a 1070 Ti](https://www.cg.tuwien.ac.at/research/publications/2020/luksch_2020/luksch_2020-Paper.pdf) | No shape in the highlight |
| Representative point, sphere or tube | 0 | No timing given; described as [cheap enough to use anywhere](https://cgvr.informatik.uni-bremen.de/teaching/cg_literatur/Brian%20Karis%20-%20Real%20Shading%20in%20Unreal%20Engine%204,%202013%20Siggraph%20Course.pdf) | Same notes: wrong when the light dips under the horizon; a tube's highlight can jump from one end to the other on flat surfaces |
| LTC quad | 2 per pixel, shared by all lights; 1 more per light without clipping | [0.16 ms, of which 0.11 is per light](https://ar5iv.labs.arxiv.org/html/2203.11904) (the paper's test GPU is an RTX 2080) | Exact clipping has [16 cases and up to 5 corners](https://raw.githubusercontent.com/selfshadow/ltc_code/master/webgl/shaders/ltc/ltc_quad.fs); the version without clipping is approximate |
| LTC line | 2 per pixel | None found | [Radius is only a width factor; end caps are a separate approximation](https://raw.githubusercontent.com/selfshadow/ltc_code/master/webgl/shaders/ltc/ltc_line.fs) |
| LTC disk | 2 per pixel, 1 more per light | None found | [Solves a cubic for every light and pixel](https://raw.githubusercontent.com/selfshadow/ltc_code/master/webgl/shaders/ltc/ltc_disk.fs) |
| Rectangle with an IES profile | profile 4 to 5 times, plus LTC | [0.41 ms diffuse, 0.77 with LTC (2080 Ti); 1.12 and 1.81 (1070 Ti)](https://www.cg.tuwien.ac.at/research/publications/2020/luksch_2020/luksch_2020-Paper.pdf) | Narrow beams come out too wide |

Full-screen timings on desktop cards: they rank the methods, they do not predict our frame.

Frostbite's 2014 slides, before LTC, use Karis' nearest point for the highlight and say [no specular method was fully satisfying](https://www.slideshare.net/slideshow/moving-frostbite-to-physically-based-rendering/41070721).

### Fit to our loop

- WebGL2 guarantees only [16 fragment texture units and 16,384 bytes a uniform block](https://registry.khronos.org/OpenGL-Refpages/es3.0/html/glGet.xhtml). Our terrain material is already recorded at 16 of 16 (project notes, not rechecked).
- Our block is 688 vec4, or 11,008 bytes. Two more vec4 per light brings it to 15,104, still inside the guarantee. A third does not fit (derived).
- three.js already ships the two LTC tables and the quad code, but its `RectAreaLight` has [no shadows](https://threejs.org/docs/pages/RectAreaLight.html).
- The two tables can be two layers of one array texture, so one sampler (derived).

## 2. Units, colour and falloff

| Shape | From lumens (Φ) | Source |
|---|---|---|
| Point | I = Φ / 4π cd | [Filament](https://google.github.io/filament/Filament.md.html) |
| Spot, true to its cone | I = Φ / (2π(1 − cos(θouter/2))), θ the full angle | [Filament](https://google.github.io/filament/Filament.md.html) |
| Spot, brightness kept when the cone changes | I = Φ / π | [Filament](https://google.github.io/filament/Filament.md.html) |
| Our squared cone | I = Φ / (2π((1 − ci) + (ci − co)/3)); ci, co = cosines of the inner and outer half angles | Derived |
| Rectangle, one side | luminance = Φ / (π·w·h) | three.js source (`RectAreaLight.js`, in our `node_modules`) |
| Disc, one side | Φ / (π · πr²) | Derived (Lambertian) |
| Sphere | Φ / (π · 4πr²) | Derived |
| Tube without caps | Φ / (π · 2πr·length) | Derived |

- Frostbite gives [lumens or candela to punctual lights, lumens or luminance to area lights, candela to profile lights](https://www.slideshare.net/slideshow/moving-frostbite-to-physically-based-rendering/41070721).
- **Falloff.** Karis: [saturate(1 − (d/r)⁴)² / (d² + 1)](https://cgvr.informatik.uni-bremen.de/teaching/cg_literatur/Brian%20Karis%20-%20Real%20Shading%20in%20Unreal%20Engine%204,%202013%20Siggraph%20Course.pdf), chosen so that changing the reach barely changes the brightness. Filament uses the same window over [max(d², 0.01²)](https://google.github.io/filament/Filament.md.html). Ours is already this window over d² + radius², so keep it.
- **Colour temperature.** Filament goes from kelvin through [Krystek's fit (1,000 to 15,000 K) to linear sRGB, divided by its largest channel](https://google.github.io/filament/Filament.md.html). Divide by luminance instead if lumens are to stay true (derived).
- **Starting values** from Unity: [candle 12.57 lm, room ceiling lamp 400 to 800 lm, bright street light 1,000 to 40,000 lm](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/Physical-Light-Units.html).

## 3. IES profiles

- Filament averages round the vertical axis and stores [one 1D texture, normalised by the peak so 8 bits will do](https://google.github.io/filament/Filament.md.html). One arccosine and one lookup per light.
- Do not trust the file's lumens: Filament's example [declares 1,750 lm and integrates to about 350](https://google.github.io/filament/Filament.md.html). Integrate it ourselves.
- IES data is measured from far away. For diffuse emitters the point approximation is [under 2% out beyond five times the fitting's largest size](https://www.cg.tuwien.ac.at/research/publications/2020/luksch_2020/luksch_2020-Paper.pdf). A street lamp with a profile can stay a point light.
- One texture row per profile, 128 profiles of 256 texels at 8 bits, is 32 KB (derived).
- With no sampler to spare, eight intensities in two vec4 could stand for a simple profile, losing narrow peaks (derived, untested).

## 4. Shadows for many lights

**What shipped games do**
- **Cyberpunk 2077**: a [fixed number of shadow maps a frame; all can hold static objects, only some take moving ones](https://history.siggraph.org/wp-content/uploads/2022/06/2021-Talks-Dybisz_Shadows-Optimizations-in-Cyberpunk-2077.pdf). It also limits refreshes per frame, caches static slices, and gives lights a separate shadow radius and angle. No counts or times.
- **DOOM (2016)**, from an outside study: [one 8k x 8k atlas, tile size by distance, static part cached and moving meshes added on top](https://www.adriancourreges.com/blog/2016/09/09/doom-2016-graphics-study/).
- **Unity HDRP**: separate cached atlases; mixing costs [one copy from the cached map plus space in both atlases](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@14.0/manual/Shadows-in-HDRP.html).
- **Godot**: four quadrants, [up to 88 shadows by default, redrawn only when the slot size changes or something in reach moves](https://docs.godotengine.org/en/stable/tutorials/3d/lights_and_shadows.html).
- **Research**: [65 shadowed lights in 16 ms at 1080p on a GTX Titan](https://www.cse.chalmers.se/~uffe/ClusteredWithShadowsSiggraphTalk2014.pdf), with OpenGL 4.3 features.

**All-round lights**

| Layout | Views | Notes |
|---|---|---|
| Cube faces | 6 | [Correct, slower; the gap may be small once cached](https://docs.godotengine.org/en/stable/tutorials/3d/lights_and_shadows.html) |
| Dual paraboloid | 2 | [Faster, but deforms; suits finely divided meshes](https://docs.godotengine.org/en/stable/tutorials/3d/lights_and_shadows.html). Large flat walls are its bad case (derived) |
| Tetrahedron | 4 | [Published by Liao](https://www.taylorfrancis.com/chapters/edit/10.1201/9781351208352-3/shadow-mapping-omnidirectional-light-using-tetrahedron-mapping-hung-chien-liao); I could not read results. Speed and quality unverified |

**Small shadows without a map**
- Contact shadows march the depth buffer: [0.5 to 1.3 ms at 1080p on a base PS4](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@16.0/manual/Override-Contact-Shadows.html). They are short range and [complement shadow maps](https://bendstudio.com/blog/inside-bend-screen-space-shadows).
- Capsule shadows for people: I could not open a primary source. Cost unverified.
- Area lights: HDRP renders one map each (same page as above).

**Size**: a 2048 x 2048 atlas at 16 bits is 8 MB and holds 64 tiles of 256 (derived).

## 5. Light in the air, and flicker

**Beams**
- For a point light in even fog with no extinction, the glow along a view ray has a closed form: [(atan(b/h) − atan(a/h)) / h](https://ijdykeman.github.io/graphics/simple_fog_shader), with h the ray's nearest distance to the light and a, b the ends of the segment. It has no shadows. Clip the segment to the cone for a spot (derived).
- NVIDIA's talk does the same clamp to the cone for [spots with no angular falloff, reading the glow from a table](https://developer.download.nvidia.com/gameworks/events/GDC2016/Fast%20Flexible%20Physically-Based%20Volumetric%20Light%20Scattering%20-%20Notes.pdf). Its cost follows screen coverage, not the number of lights.
- Lords of the Fallen marched each light at half resolution, 16 samples a pixel in 8 x 8 tiles: [0.71 ms on a GTX 700 card, 0.86 on PS4](https://www.slideshare.net/slideshow/volumetric-lighting-for-many-lights-in-lords-of-the-fallen/34507223). No compute.
- A froxel grid (160 x 90 x 64) cost [about 1.1 ms](https://www.advances.realtimerendering.com/s2014/wronski/bwronski_volumetric_fog_siggraph2014.pdf) in Wronski's 2014 talk.

**Fire**
- Frequency follows [f = 0.48·√(g/D)](https://arxiv.org/pdf/1803.10411), D the width of the base. The paper's simulated 20 mm flame flickers at about 10 Hz.
- That gives about 4.8 Hz for a 10 cm base, 2.7 for 30 cm and 1.5 for 1 m (derived).

**Tubes and lamps**
- Magnetic-ballast tubes flicker at [twice the mains frequency](https://www.energy.gov/cmei/ssl/flicker-basics): 120 Hz in the US, so 100 Hz on 50 Hz mains.
- Measured depth: [37% for a magnetic-ballast compact fluorescent, 1.8 to 5.1% electronic, 6.6 to 13.4% incandescent, 0.4 to 99% for LEDs](https://www.usailighting.com/stuff/contentmgr/files/1/e18f88d078a54622682528e496596192/misc/flickerfactsheet_doe.pdf).
- Drawn at 60 or 120 fps, 100 Hz would alias to a false 20 Hz strobe (derived). Never simulate it.
- For the stutter of a failing or starting tube I found no measured data; any pattern is art (unverified).

## What this means for us

**Build, in this order**

1. **Representative point for sphere, tube and disc.** No samplers, the same `RE_Direct` call and so every material, and it falls back to today's light at zero size. The disc version is our own shortcut; check it against the LTC demo.
2. **Lumens, candela and kelvin in the editor; candela in the shader.** Convert in Rust on edit. Offer "keep brightness when the cone changes" as the default.
3. **A cached shadow atlas with one sampler.** Static casters cached, a few tiles refreshed a frame, moving casters only in the nearest few. Shadow radius separate from light radius. Spots first; an all-round light spends six tiles and is opt-in. Suggested start, to be measured: Low 0, Medium 4 static, High 16 with 4 taking moving casters, Ultra 32 with 8.
4. **IES as rows of one small 8-bit texture**, with gobos in a second array on High and Ultra. Where samplers have run out, use the eight-value form.
5. **LTC for rectangles only, on High and Ultra** (signs and shop fronts in wet or polished surfaces): one array texture, read once per pixel. On Low and Medium, and on terrain, use a representative point on the rectangle.
6. **Beams by the closed form**, drawn as cones clipped to the light, no march.
7. **Flicker as one multiplier per light, made in Rust**: fire from its base width, tubes as authored patterns.

**Turn down**
- LTC for every shape: samplers, and a cubic per disk.
- IES on area lights: four times a point light's cost.
- Dual paraboloid: bends on flat walls, most of a city.
- Tetrahedral maps: gain unverified, and caching removes much of the need.
- Virtual shadow maps: need features outside WebGL2.
- A froxel volume for these lights alone.
- Contact shadows per light: one shared pass at most.
- 100 Hz mains flicker.

**To settle in the playground**: cost per light at our `lightsPerPixel` on the laptop itself; sampler room in each material; whether the tube's end-to-end jump shows on wet roads.
