# Room light: what the papers say

Research of 27 Dec 2026. Question: soft bounced light in rooms, bars, shops and covered markets, so that a ceiling lamp also lights the ceiling above itself. Leading idea under test: path trace each room once on the CPU (Rust/wasm), keep diffuse irradiance per light group in a probe grid of about 0.5 m, scale each group at run time.

How to read it: every claim links to the document that was opened and read. **sum** = worked out here, not in a source. **unverified** = not read at its source. "SH" = spherical harmonics, a short list of numbers that stores light by direction. L1 = 4 numbers a colour, L2 = 9 numbers a colour. Some papers count by order: "2nd order" = L1, "3rd" = L2.

## 1. The short answer

- **The idea is sound and has shipped.** Activision's UberBake is nearly the same thing: bake each switchable light set apart, then add them at run time, each times a weight. Hundreds of sets in a level, at most 1.47 ms on a PlayStation 4 with every set updated at once ([UberBake, 2020](https://www.ppsloan.org/publications/seyb20uberbake.pdf), section 3 and table 1).
- **One change to it: do not path trace each probe apart.** UberBake chose one bounce at a time over a path tracer, each bounce reading the last one's stored result, because it is far quicker (same paper, section 2.3).
- **The main risk is leaking through walls, not the maths of light.** It is the fault nearly every source works on. A grid that belongs to one room and is cut to its shape removes most of it (section 3).
- **Bounced light in a pale room is not subtle.** With walls of albedo 0.7 the bounces add 2.3 times the direct light, averaged over the surfaces (**sum**, section 5). Cutting bounces short makes the room too dark.

## 2. Lights in groups, scaled at run time

- Light adds up. PRT rests on this: with light and transfer both in a linear basis, shading becomes a dot product ([Sloan, Kautz, Snyder 2002](https://www.ppsloan.org/publications/shillum_final23.pdf)).
- UberBake's formula is base light + sum of (weight x set). Its weight is the *average* strength of the lamps in a set, so shooting out one of two lamps halves both ([UberBake](https://www.ppsloan.org/publications/seyb20uberbake.pdf), 3.1). **What follows:** lamps that can break or switch alone need their own group.
- Memory is what goes wrong first. Storing every set for every receiver would take gigabytes on large maps, so they keep only receivers that are lit directly or get over 1% of the set's mean bounced light (same, 3.2). Their largest map went from 28 MB to 77 MB with 132 sets (table 1). A room-sized grid has this limit built in.
- Baking a set there covers direct light and two bounces (same, 3.2, figure 4 note). Section 5 says when two is too few.
- **Doors break the adding-up.** n light sets and m doors need (1 + n) x 2^m bakes to be exact. They shipped n + m + 1, each baked with all other doors shut, and treat an open door as one more set with a weight from its angle. Known faults: light passes through the open door leaf, and the shut door returns no bounce (same, 4.1 and 6.2).
- **Modular radiance transfer** joins box-shaped blocks through interfaces, with no bake of the scene itself. An 11-block maze took 0.4 ms on a GTX 480, 2.0 ms on an iPad of 2011; the block library is 4.7 MB plus 1.2 MB for interfaces ([Loos and others 2011](https://www.ppsloan.org/publications/mrtSA.pdf), table 3, section 7). Its limits: no fine indirect shadows inside a block, and poor results for a light too close to a wall (section 8). A ceiling lamp is exactly that case, so it suits us less than a bake.
- Colour: a group baked with white light can be multiplied by any lamp colour per channel, coloured walls included, because each channel is its own linear sum (**sum**). Lamps of different colour in one group cannot be parted later.
- **Order of work matters.** The better L1 formula below is not linear, so groups must be added as raw SH first and turned into irradiance after (**sum**, from the formula's form).

## 3. Leaking through walls

- Cause: blending between probes ignores geometry. A probe inside a wall is dark and that darkness spreads into the room; no finite grid captures the jump at a wall ([Kontkanen and Laine 2006](https://users.aalto.fi/~laines9/publications/kontkanen2006jgt_paper.pdf)).
- **Volumes shaped to the room** are Treyarch's answer. They judged weighting by normal not reliable enough, saw bad artefacts from per-voxel planes and distance fields, and settled on convex shapes set by hand, added and subtracted, tested per pixel. Whole GI and reflections pass: under 2 ms ([Treyarch, SIGGRAPH 2016](https://www.activision.com/cdn/research/Volumetric_Global_Illumination_at_Treyarch.pdf)). Seams between volumes were their next problem, fixed with soft edges. We know our rooms' shapes, so this is the best fit.
- **Validity**: a probe that sees many back faces is inside something. Unity then runs *virtual offset* (bake from the nearest open spot, keep the grid position), then *dilation* (copy from valid neighbours). Both can make new leaks, so an 8-bit mask per probe also pushes the sample away from bad neighbours ([Unity, Enemies, 2022](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Enemies-Ciardi%20et%20al.pdf)). They turned down DDGI's depth test for its run-time and memory cost. Their hard example is a wall of 7 cm.
- Unity's manual advises walls about as thick as the probe spacing ([Unity docs](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/probevolumes-fixissues.html)). Our walls are thinner than 0.5 m, so **one grid across two rooms would leak**.
- **DDGI** stores mean depth per probe and tests visibility. Per probe: 8x8 colour texels at 32 bits and 16x16 depth texels at 32 bits ([Majercik and others 2019](https://jcgt.org/published/0008/02/01/paper-lowres.pdf), section 5 and table 2) = 1,280 bytes without borders (**sum**). Too few probes still leak a little (same, 6.1).
- DDGI's later paper: call a probe "inside" when over 25% of its rays hit back faces; move probes by at most half the spacing; bias the lookup point along normal and view ([Majercik and others 2021](https://jcgt.org/published/0010/02/01/paper.pdf), section 4 and listings).
- **Weight by normal**: multiply each probe's blend weight by max(0, cos) of the angle to the surface normal; it fixes many leaks ([Remedy, 2015](https://advances.realtimerendering.com/s2015/SIGGRAPH_2015_Remedy_Notes.pdf)). It needs eight separate reads in place of one filtered read (**sum**).
- Call of Duty: Infinite Warfare stores visibility per tetrahedron; about 100,000 probes take about 60 MB, much of it visibility ([Iwanicki and Sloan 2017](https://advances.realtimerendering.com/s2017/Precomputed%20Lighting%20in%20CoD%20IW_20_PPS.pdf)). In 2024 the same team called such fixes ad hoc and error prone ([Neural Light Grid](https://advances.realtimerendering.com/s2024/content/Iwanicki/Advances_SIGGRAPH_2024_Neural_LightGrid.pdf)).
- Tatarchuk's irradiance volumes talk (2005) is cited by Treyarch as the base of theirs; its slides could not be opened.

## 4. What to store in a probe

| Form | Numbers per RGB probe | Error (RMSE, three test light probes) | Whole main pass, PS4 1080p |
|---|---|---|---|
| L1 SH | 12 | 0.556 / 0.055 / 0.038 | 5.17 ms |
| L2 SH | 27 | 0.095 / 0.0075 / 0.0076 | 5.31 ms |
| Ambient Dice, cos2 + cos4 | 36, reads 18 | 0.091 / 0.0064 / 0.0061 | 5.26 ms |
| Ambient Dice, YCoCg | 60, reads 15 | 0.041 / 0.0066 / 0.0081 | 5.36 ms |
| flat colour | 3 | not given | 5.08 ms |

All from [Ambient Dice, 2017](https://www.ppsloan.org/publications/AmbientDice.pdf), table 8 and section 4. The authors warn that one error number can mislead. L1 to L2 cost 0.14 ms there (**sum**).

- **L2 is enough for irradiance**: average error under 3% for any light, worst pixel 9%; for the light probes they tested, under 1% and 5% ([Ramamoorthi and Hanrahan 2001](https://graphics.stanford.edu/papers/envmap/envmap.pdf)).
- **Plain L1 can go negative** opposite a strong light. Enlighten shipped it, saw artefacts and moved to a non-linear formula that keeps the energy and range right and is never negative ([Hazel](https://grahamhazel.com/blog/2017/12/22/converting-sh-radiance-to-irradiance/)).
- **Frostbite chose L1** over ambient cube, H-basis, Gaussians and ambient + highlight for its lightmaps, as the best mix of size, cost and quality, with Hazel's formula; 4 bytes a texel compressed, 2.5 in the low mode ([O'Donnell 2018](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc2018-precomputedgiobalilluminationinfrostbite.pdf)).
- **Ringing in L2** is cured by a window solved per probe so the result never goes below zero ([Sloan 2017](https://www.ppsloan.org/publications/shdering.pdf)). It is a bake step with no run-time cost. Lamps near a probe cause the worst of it; leaving direct light out of the probes avoids most (**sum**).
- **Ambient cube**: six colours; a pixel reads three. Half-Life 2 baked bounced light only, on a grid of 4 x 4 x 8 feet ([Valve, 2006](https://cdn.akamai.steamstatic.com/apps/valve/2006/SIGGRAPH06_Course_ShadingInValvesSourceEngine.pdf)). Treyarch used it in 2016 for its three filtered reads. The Ambient Dice paper says it reproduces irradiance poorly.
- **Octahedral**: DDGI's 8x8 colour map alone is 256 bytes, against 24 for L1 in half floats (**sum**). It pays when probes update every frame, not for a still bake.
- **Size for us** (**sum**): a room of 4 x 4 x 3 m at 0.5 m is 9 x 9 x 7 = 567 probes. L1 in half floats, 24 bytes: 13.6 KB a group. L2, 54 bytes: 30.6 KB. Eight L1 groups: 109 KB. Added into one live grid, a pixel pays for one grid only.

## 5. Bounces, samples, noise

In a closed space of even albedo r, bounce n carries r^n, so bounced light = r / (1 - r) times direct. A study of lamps indoors gives this series for a sphere, and puts indoor surfaces at about 0.1 to 0.9 ([Lamps, walls and eyes, 2017](https://arxiv.org/pdf/1703.01843)). All figures here are a **sum** from it:

| Albedo | Bounced / direct | Total / direct | 1 bounce | 2 | 3 | 4 | 6 | 8 | 10 |
|---|---|---|---|---|---|---|---|---|---|
| 0.5 | 1.00 | 2.00 | 50% | 75% | 88% | 94% | 98% | 99.6% | 99.9% |
| 0.7 | 2.33 | 3.33 | 30% | 51% | 66% | 76% | 88% | 94% | 97% |
| 0.8 | 4.00 | 5.00 | 20% | 36% | 49% | 59% | 74% | 83% | 89% |

(the percentages are the share of all bounced light reached after that many bounces)

- So two bounces give half the bounced light in a white room. Use 8 to 10, or stop early and add the tail as the last bounce x r / (1 - r). Openings count as albedo 0, so open stalls and markets need far fewer (**sum**).
- Size of the effect: an 800 lumen lamp in the 4 x 4 x 3 m room (80 m2 of surface) gives an average bounced light of lumens x r / ((1 - r) x area) = 10, 23 and 40 lux for albedo 0.5, 0.7, 0.8 (**sum**). A bare lamp lights the floor 2.5 m below by about 10 lux direct (**sum**), so the bounce is as strong or stronger.
- **Albedo values matter more than samples.** 0.8 in place of 0.7 gives 1.7 times the bounced light (**sum**).
- Rays per probe in the sources: Treyarch 4,096 per voxel ([2016](https://www.activision.com/cdn/research/Volumetric_Global_Illumination_at_Treyarch.pdf)); DDGI 64 per probe per frame, built up over frames ([2019](https://jcgt.org/published/0008/02/01/paper-lowres.pdf), table 2).
- Noise falls with the square root of rays: if one ray varies by about its own mean, 256 rays leave 6%, 1,024 leave 3%, 4,096 leave 1.6% (**sum**; the real spread must be measured).
- Frostbite: indoor scenes need more rays than outdoor; use a Halton sequence, a random shift per point, and stop on measured error. It assumes 1 million rays a second per CPU core, and over 200 core-hours for an 8 megapixel lightmap ([O'Donnell 2018](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc2018-precomputedgiobalilluminationinfrostbite.pdf)).
- **Time for us** at that rate (**sum**): 567 probes x 1,024 paths x 8 rays = 4.6 million rays, about 5 s a core per group by brute force. Wasm speed is unknown and must be benched. Bounce by bounce, rays do not multiply with groups: one ray can carry every group's value.
- Later bounces can be cheaper: at 50% reflectance each can take a quarter of the rays for the same error ([Ward and others 1988](https://rose-hulman.edu/Class/csse/csse451/Papers-basic%20ray%20techniques/Ward-A%20ray%20tracing%20solution%20for%20diffuse%20interreflection.pdf)).
- Denoising: Intel's library has a lightmap filter that takes SH data too ([OIDN](https://www.openimagedenoise.org/documentation.html)). It works on images; nothing read covers small 3D grids. More rays is the simpler answer at 567 probes.

## 6. Lightmaps against probes

- For lightmaps: memory follows surface area and lookup is cheap; good on big plain surfaces. Against: poor on small or bushy objects ([Iwanicki and Sloan 2017](https://advances.realtimerendering.com/s2017/Precomputed%20Lighting%20in%20CoD%20IW_20_PPS.pdf)). They also need a second set of UVs and clean charts, and Frostbite bakes on simple stand-in meshes for that reason ([O'Donnell 2018](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc2018-precomputedgiobalilluminationinfrostbite.pdf)).
- For probes: one store lights walls, stock, furniture and people. God of War moved to volumes for scenery, characters and effects alike ([GDC 2019 abstract](https://gdcvault.com/play/1026323/The-Indirect-Lighting-Pipeline-of); talk not seen), and Unity's Enemies uses no lightmaps ([slides](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Enemies-Ciardi%20et%20al.pdf)).
- Against probes: contact detail is lost. Call of Duty adds self-visibility per vertex, and spaces model grids at 1.5 m and the world grid at 1.0 m at its densest ([UberBake](https://www.ppsloan.org/publications/seyb20uberbake.pdf), 2.2). **So 0.5 m is finer than a shipped game used**; 0.75 to 1 m is worth trying.

## 7. Cheaper ways

- **One formula per room**: lumens x r / ((1 - r) x area), as a flat colour. Almost free, no bake, right on average (**sum**). It misses the brighter patch near the lamp and colour bleeding. A fit for Low and Medium, and a check on the bake. MRT's first mode is much the same thing, an "intelligent ambient term" that fails gently ([2011](https://www.ppsloan.org/publications/mrtSA.pdf), section 8).
- **Radiosity**: split the room into patches and solve the energy balance, all bounces at once ([Goral and others 1984](https://people.computing.clemson.edu/~ekp/courses/dpa8090/assets/papers/1984Goral.pdf)). For a box of a few hundred patches this is noise-free and a **real rival to path tracing** (**sum**). Furniture is harder.
- **AO with interreflection**: a cubic fit from AO and albedo gives back the light plain AO removes; 0.5 ms on PS4 at 1080p with half-resolution AO ([GTAO, 2016](https://www.activision.com/cdn/research/Practical_Real_Time_Strategies_for_Accurate_Indirect_Occlusion_NEW%20VERSION_COLOR.pdf)). It assumes even light all round, so it cannot carry a lamp's light to the ceiling. Good *on top of* probes.
- **Reflective shadow maps**: one bounce, and nothing blocks the bounced light; about 400 samples ([Dachsbacher and Stamminger 2005](https://users.soe.ucsc.edu/~pang/160/s13/proposal/mijallen/proposal/media/p203-dachsbacher.pdf)). A lamp that shines all round needs a full set of maps, every frame (**sum**).
- **Screen-space GI**: 1.2 to 2.6 ms on an RTX 2080, and the bounced light vanishes when the lit surface leaves the screen ([Therrien and others 2023](https://arxiv.org/pdf/2301.11376)). Looking up at a ceiling puts the lit floor off screen, so **it fails on the very case asked for** (**sum**).
- **Radiance cascades**: 3 ms on a GTX 1050 in Path of Exile 2, in screen space. In full 3D its author calls the storage very costly, growing with the cube of the scene ([Sannikov, draft](https://github.com/Raikiri/RadianceCascadesPaper/raw/main/out_latexmk2/RadianceCascades.pdf), 4.2, 4.3). Made for light that changes every frame; ours mostly switches.
- **DDGI every frame**: 2.6 ms on an RTX 2080 Ti with hardware rays ([2019](https://jcgt.org/published/0008/02/01/paper-lowres.pdf), table 2). Not open to WebGL2.

## 8. What this says against the leading idea

1. **"Path trace each probe" is the weak part.** Gather bounce by bounce from stored surface light, or solve radiosity for simple rooms. Keep a plain path tracer as the reference to check against.
2. **A plain 0.5 m grid leaks** through our thin walls. It needs one grid per room, cut to its shape, probes held off surfaces, bad probes found by back faces, and a soft hand-over at doors.
3. **Doors and shutters are not linear.** Pick a few states and accept the error, as UberBake did.
4. **Things that move do not change the bake**: a person or a moved table casts no bounced shadow. AO has to cover it.
5. **A lamp that is moved needs a new bake.** Scaling covers brightness, colour and on/off only. That matters in the editor and for lamps players place.
6. **Light near the lamp is steep.** Keep direct light out of the probes; a lamp close to the ceiling makes a bright patch smaller than the grid, which must come from the live direct light.
7. **It may be more than is needed.** The one-line formula gets the average right. Test the bake against it first, side by side; if the gain is small, only High and Ultra should carry the bake.

Nothing read says the idea is wrong. Suggested form: L1 with Hazel's formula, one grid per room, groups added as SH into one live grid when a lamp changes, 8 or more bounces, direct light left to the present clustered lights.

## 9. Could not be read

- Tatarchuk, *Irradiance Volumes for Games* (GDC 2005): the old ATI address and the archive gave nothing.
- Hobson, *The Indirect Lighting Pipeline of God of War* (GDC 2019): abstract only.
- Silvennoinen, *Large-Scale Global Illumination in Call of Duty* (2021): [abstract](https://research.activision.com/publications/2021/09/large-scale-global-illumination-in-call-of-duty) only.
- The Geomerics CEDEC 2015 slides on L1: read through Hazel's post and Frostbite's slides instead.
- McGuire's light field probes (GDC 2017): the file came down incomplete. McAuley's Ragnarok talk (GDC 2023): blocked.
- Sloan's *Stupid SH Tricks* opened, but its ringing part was not studied; the 2017 paper was used.
- Formulas and pictures in PDFs did not come through as text; numbers above come from text and tables only.
