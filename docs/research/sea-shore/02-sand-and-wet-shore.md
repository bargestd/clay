# Sea and shore, part 2: the sand and the wet shore
Research, 22 Dec 2026. Nothing in the game was changed, nothing was downloaded, nothing was benchmarked. Every cost here is an **estimate**. Marks: **read** = the page or paper was opened. **extract** = seen only in a search result; the page was not opened. **unverified** = no source reached, or from memory. **[ours]** = our own code, our own measurement of a file on disk, or a value chosen here to be tuned by eye.

The sand window (R depth, G rim, B turned sand, A wetness) and the CPU swash are settled in [03-interaction.md](03-interaction.md), section 4.3. This report only says what the sand does with those four numbers.
**22 Dec 2026: read [06](06-editable.md) first.** The nine kinds are records he can copy, change and delete, and patches of sand are objects he draws. The colour
stays as now. Both extra scans are on disk (`polyhaven2k/sand_03`, `damp_beach_sand_02`).

**Looked at, 22 Dec 2026** (2K, `pipeline/cache/textures/polyhaven2k/`; pages: [sand_03](https://polyhaven.com/a/sand_03),
[damp_beach_sand_02](https://polyhaven.com/a/damp_beach_sand_02), both CC0):

| Scan | Size | Mean colour (linear) | Slope (deviation) | What it is | Verdict |
|---|---|---|---|---|---|
| `sand_03` | 2.0 m | 0.150, 0.117, 0.078 | 0.16 | even brown colour; soft creases on one side, dips a hand wide on the other | **Loose sand**, as hoped: the depth is in it. The dips repeat plainly, so anti-tiling and turned freely |
| `damp_beach_sand_02` | 1.87 m | 0.107, 0.091, 0.060 | 0.05 | flat, streaked, with large dark stains | **Damp and packed**, after the stains and the two pits are taken out in the pipeline (house rule on big marks); its streaks run down the beach, so not turned |

Both are darker and greyer than Labadi's sand, so both take the colour he kept ("As now"), as the others do.

## 1. The short answer
1. **A grain of sand is smaller than a pixel, even at your feet.** Standing (1.7 m), one 1080p pixel covers about 1.8 mm. A grain is 0.25 to 0.6 mm. No texture can show grains. The look comes from four other things: **form** (dimples, ripples), **a matte way of taking light**, **wetness**, and **sparkle**. Today's beach is weak in all four.
2. **The best trodden-sand scan is already on this disk and unused**: ambientCG `Ground080`, CC0. It is a real beach, covered in overlapping footprints. Today the dimples are made from a scan of *pebbles* turned upside down.
3. **Wetness is one number, A.** It sets colour, roughness, grain relief, sparkle and mirror. Section 5 gives the curve.
4. **Sparkle**: a grid of possible glints fixed to the ground, tied to the pixel's size. **No texture read**, two hashes. The published glint methods add 0.6 to 4 ms on flat ground on a desktop card and are turned down.
5. **Depth**: parallax occlusion mapping near the camera (up to 4 steps on Medium, 10 on High, 18 on Ultra, none on Low), the scan's hollows and the window's
   prints and ruts in one march, then normals, then roughness. No finer mesh. *Changed 23 Dec 2026 on Kobina's word ("I hope we're doing POM to give the
   shore sand the depth look it deserves"): it was one offset read on the scan.* Depths come from the scans' own slopes: 4.1 cm trodden, 3.3 loose, 0.8 crusted.
6. **Nine kinds of sand** from three added layers in one existing array. No new texture unit. About +0.8 MB to download.
7. **No measured colour or grain size for Accra's own beaches was found.** The colour target is the one already set by eye from the owner's Labadi pictures.
8. Added cost on High: **0.1 to 0.2 ms** at a full screen of sand, on top of report 03's 0.45 to 0.8 ms. High has no room, so it must be paid for (section 9).
## 2. What feeds the beach today [ours]
| Part | What it is | Where |
|---|---|---|
| Dry sand | Poly Haven `dense_sand`, CC0, 1.8 m a tile | layer 5, `pipeline/accra_pipeline/textures.py:210` |
| Wet sand | Poly Haven `damp_beach_sand`, CC0, laid at 2.0 m, not turned by the anti-tiling (its streaks run down the beach) | layer 9, `textures.py:214` |
| Shell and shingle | Poly Haven `coast_sand_03`, CC0, 3.0 m. Switched off on Labadi and Laboma | layer 10, `textures.py:215` |
| Dimples | The *shingle* layer's normals, four times larger, turned over | `terrain.ts:2157-2166` |
| Grain | The dry scan again at five times the scale, to 11 m | `terrain.ts:1935`, `fade.ts` |
| Ripples | One cosine, 12 cm apart, everywhere that is not wet | `terrain.ts:2203` |
| Wrack | Two noises, painted brown | `terrain.ts:2183-2201` |
| Wet band | Fixed by height and distance from the water. It never moves with a wave | `terrain.ts:2149-2150` |
| Colour | Dry sand near the water pulled to linear (0.447, 0.35, 0.2275), then tinted | `terrain.ts:1742, 2068` |

- Sizes: albedo 1024², normal and occlusion 512², in three array textures. A normal texel of the dry sand is 3.5 mm.
- Low has none of the beach code. Medium has the wet band but no dimples, tracks, wrack or ripples. High and Ultra have all of it.
- The terrain shader uses 16 of 16 texture units on High and Ultra (`terrain.ts:1402-1408`). The beach is a flat ramp of 0.06, with no berm and no cusps (`terrainSampler.ts:88`).

**Why it looks wrong** (from the code and the scans; no new shots were taken):

| Complaint | Cause |
|---|---|
| "no depth" | `dense_sand` is packed, crusted sand, nearly flat (its slopes average 0.16). The dimples have no parallax and no shadow |
| "not real PBR beach sand" | Sun light falls on it as on plaster (Lambert). Real sand is a rough, scattering surface |
| "no sparkles" | There is no sparkle code |
| "no varieties" | One dry scan everywhere. The others show only in the wash and in shingle patches |
| "walking does nothing" | Report 03 |
### The scans we already have, measured from the files
| Scan (all CC0) | Mean colour, linear | Slope | What it looks like | Verdict |
|---|---|---|---|---|
| ambientCG [`Ground080`](https://ambientcg.com/view?id=Ground080) | 0.462, 0.343, 0.165 | 0.24 | Yellow beach sand, covered in soft overlapping footprints, a few black specks | **Use it.** Trodden sand. Real size not stated; about 2.5 to 3 m judging by the feet |
| Poly Haven [`dense_sand`](https://polyhaven.com/a/dense_sand) | 0.293, 0.218, 0.127 | 0.16 | Tan, packed, crusted, blotched | Keep, for crust and as the mottling |
| Poly Haven [`damp_beach_sand`](https://polyhaven.com/a/damp_beach_sand) | 0.152, 0.119, 0.074 | 0.05 | Grey-brown, smooth, faint streaks, dark spots | Keep, for the wash |
| Poly Haven [`coast_sand_03`](https://polyhaven.com/a/coast_sand_03) | 0.223, 0.194, 0.141 | 0.45 | Small flat pebbles and broken coral | Keep, for shell drift only |
| Poly Haven [`sand_01`](https://polyhaven.com/a/sand_01) | 0.382, 0.306, 0.162 | 0.31 | Pale cracked clay with bits of green | **Not a beach.** Do not use |

These are the 1K files in `pipeline/cache/textures/`. The other Poly Haven scans there (`dirt_floor`, `red_dirt_mud_01`, `brown_mud_dry` and so on) are soil, not sand. `Ground080`'s stored roughness averages 0.66, too shiny for dry sand: ignore it and use the table in section 5.
## 3. What real sand looks like
### 3.1 Dry, damp, wet, filmed
| Fact | Number | Source |
|---|---|---|
| Wet sand is darker for two reasons. Water bends light almost as the sand does, so light goes on into the sand instead of coming back; and light is trapped under the water's skin | | Twomey and others 1986, [abstract](https://opg.optica.org/abstract.cfm?URI=ao-25-3-431), and Lekner and Dorf 1988, [abstract](https://opg.optica.org/abstract.cfm?URI=ao-27-7-1278), extracts. Lagarde says the first suits fine grains such as sand: [Water drop 3b](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/), read |
| Measured wet / dry ratios over many materials | 0.2 to 1.0 | Lagarde, same page, citing Gu and others, read |
| Beach sand brightens as it dries, and **not in a straight line** | tested to about 30% water by volume | Nolet and others 2014, [record](https://agris.fao.org/search/en/records/64746ad779cbb2c2c1af56ca), [data](https://data.4tu.nl/articles/_/12706415/1), extract. The visible-light values were not reached |
| Our two scans, wet over dry | 0.52 red, 0.55 green, 0.58 blue | [ours]. Different beaches, so only a hint |
| Dry beach sand is measured with models that brighten it when the sun is behind you | six beaches, five deserts | 2018 [abstract](https://ui.adsabs.harvard.edu/abs/2018AGUFMEP53E1915W), extract |

**The rule we use for sand under water** [unverified: Lekner and Dorf's form from memory, their PDF refused us; the numbers are worked out here with n = 1.33]:
```
wetDiffuse = dry * 0.493 / (1.0 - 0.472 * dry)      // for each colour channel
```
It gives × 0.63 red, 0.59 green, 0.57 blue for our dry colour. So wet sand is darker **and** slightly warmer. That sits beside report 03's × 0.62 and near our scans' ratio. Lagarde's × 0.2 is for a fully porous material and is too dark for sand.
### 3.2 How fast it dries
| Fact | Number | Source |
|---|---|---|
| Water in the sand, by zone (Egmond, Netherlands) | wash 18 to 25%, tidal flat 5 to 25%, back beach about 3% | extract; the search did not say which of its pages it came from |
| A beach dries in the hours between tides; steep ones faster | 2 to 3 h, or 4 to 6 h | [Seafriends](https://seafriends.org.nz/oceano/beachdry.htm), read; a popular site, not a study |
| Real drying takes over 30 min; a game should use about 1 min. The shine goes before the darkness does | | [Lagarde](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/), read |

**Used here** (report 03's times): A falls with a time of 90 s in the wet band. After a wave leaves:

| A | 1.0 | 0.9 | 0.75 | 0.6 | 0.1 |
|---|---|---|---|---|---|
| Seconds after | 0 | 9 | 26 | 46 | 207 |
| What you see | mirror | mirror gone, still glossy | prints drained | damp, matte | dry |
### 3.3 Accra's own sand: what is known
| Question | Answer |
|---|---|
| Grain size on Labadi, La, Osu, Jamestown, Korle Gonno, Kokrobite, Sakumono, Prampram | **Not found** |
| Nearest: five Ghana beaches, names not given | about 0.25 mm in the dry season, 0.5 mm in the wet; fine to medium grains, moderately sorted. [Abstract](https://aag-annualmeeting.secure-platform.com/a/solicitations/19/sessiongallery/3549/application/10771), extract |
| Nearest open coast with a full study: Grand Popo, Benin | 0.6 mm, steepest slope about 0.14 ([Water 2017](https://www.mdpi.com/2073-4441/9/6/447), through report 01) |
| Colour, measured | **Not found.** Red over blue is 1.18 to 1.31 on screen in the owner's Labadi pictures (`terrain.ts:2066`) [ours] |
| Dark minerals | Zircon, rutile and amphibole in Ghana's Central and Western beaches ([University of Ghana](https://ugspace.ug.edu.gh/bitstreams/51067cc1-1561-4145-a0aa-e555d466831a/download), extract). For Accra: **not found** |
| Litter | 2,697 pieces over 1,000 m² at Sakumono and La Pleasure together; 73% plastic by number; Sakumono the worse ([University of Ghana](https://ugspace.ug.edu.gh/items/6f71e32b-6e5c-45ff-a3c6-dbbb9041f3fa), extract) |
| Sargassum on Accra's beaches | **Not found** in our searches |

**The colour to build to** [ours]: dry sand **linear (0.447, 0.345, 0.273), sRGB 178 159 143**. This is what `terrain.ts` already aims at after its tint. It was set by eye from photographs, so its brightness is not proved.
### 3.4 Does sand really sparkle?
Yes, but little. Worked out here [ours], for quartz grains of 0.4 mm:
- There are about 6 million grains on a square metre. For one flat face to mirror the sun into your eye, it must lean within 0.13 degrees of the right angle. About 3 in a million do. **So at most about 17 sparkles a square metre**, fewer on sand worn round by waves.
- At your feet one sparkle is about 60 times as bright as the sand round it. At 5 m, 7 times. At 10 m, twice. **At 20 m it is lost.**
- Wet grains do not sparkle: the water joins them into one surface.

So sparkle belongs within about 20 m, on dry sand, in the sun or the moon. Any more is glitter.

**His reference (Kobina, 22 Dec 2026)**: "i meant something like what is in this [sand racer]. you occasionally see individual sparkling particles".
Watched on [the page he linked](https://thomasma-labs.com/experiments/sand-sim-racing/app/?solo=), by eye and by comparing two stills a second apart:
- With the view still, the two stills are the same: **nothing twinkles on its own**. A small turn of the view lights a different set.
- About 1 to 3 lit grains a square metre on the side towards the sun, almost none from above or with the sun behind, none in shade.
- Each is 1 to 2 pixels. Most are faint; about one in ten is bright.

It gives no licence or source, so only its behaviour is taken.
## 4. How big games do it
| Game | Beach or sand | Trust |
|---|---|---|
| Journey | Four named parts in the talk's summary: sharpened mips, anisotropic masking, glitter, and a broad "ocean" shine. The talk covers footprints and trails, and showing countless sparkling grains with too few pixels | [SIGGRAPH 2012 page](https://www.advances.realtimerendering.com/s2012/index.html), read; [summary](https://polycount.com/discussion/125544/the-technical-art-behind-journey), extract. Slides not opened |
| Journey, rebuilt by Zucconi | One read of a texture of random directions; it lights where the sun's reflection meets the eye past a threshold; bloom does the rest | [Part 5](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-5/), read. One author's version, not the game's |
| God of War Ragnarök | Deep sand in Alfheim uses the snow system: **hardware tessellation**. It replaced a screen-space parallax whose artefacts could not be fixed. Heavy tessellation on few triangles | [80.lv](https://80.lv/articles/santa-monica-s-senior-programmer-on-how-god-of-war-ragnar-k-s-snow-system-was-made), read. WebGL2 has no tessellation |
| Batman: Arkham Origins (snow) | Relief mapping on consoles, tessellation on PC; under 1 ms for the height map | [slides](https://www.slideshare.net/colinbb/gdc2014-deformable-snow-rendering-in-batman-arkham-origins), read |
| Far Cry 6 | Wetness is on by default for every asset; terrain has a porosity that puddles write into. Sand not mentioned | [Ubisoft](https://www.ubisoft.com/en-us/company/how-we-make-games/technologies/articles/simulating-tropical-weather-in-far-cry-6), read |
| Star Wars Battlefront | Terrain from scanned sets, one library a planet, Tatooine included | [slides](https://www.slideshare.net/slideshow/photogrammetry-and-star-wars-battlefront/60185500), read |
| Uncharted 4 | Lists wetness shading and "particle-driven interaction" | [page](https://www.advances.realtimerendering.com/other/2016/naughty_dog/index.html), read; slides too large to open. Sand: unverified |
| Horizon (Forbidden West, Remastered), Death Stranding 2 | Deformable sand; clear footprints, by one family of system. No method given | [PlayStation blog](https://blog.playstation.com/2024/10/17/horizon-zero-dawn-remastered-a-deep-dive-into-its-enhancements/), [press](https://dtf.ru/hard/3851866-obzor-death-stranding-2-grafika-ps5), extracts |
| Red Dead Redemption 2; Forza Horizon 5 | Tessellated snow; dunes that deform, slow enough that players turn it off | [press](https://vgtimes.ru/tech-and-hardware/141250-kak-sneg-v-igrah-stal-realnym-digital-foundry-prosledili-put-ot-beloy-tekstury-do-obemnogo-sveta.html), [forum](https://forums.forza.net/t/performance-frame-drops-and-stuttering-while-driving-in-the-valle-de-foraneos-dunes-3890320/591410?page=2), extracts |
| GTA VI, The Last of Us Part II, Assassin's Creed Origins and Mirage, Battlefield 1 | Nothing found on how the sand is drawn | unverified |
| Sand-racer, a three.js WebGPU demo | 25 cm sand field round the car inside a 1 m field. **No sand textures**: ripples, glints and tracks from the simulation | [forum](https://discourse.threejs.org/t/sand-racer-real-time-sand-simulation-terramechanics-in-webgpu-three-js-r187-tsl/96255), read |

What they share: a height map that follows the player, wetness as a state, scans for the base. Those with the budget move real vertices. We do the first three.
## 5. The material: values to type in
A comes from the window. Outside the window: `A = max(0.6 * dmp, 0.95 * wetS)`, today's two bands (`terrain.ts:2149-2150`).

| | Dry | Damp | Wet | Film |
|---|---|---|---|---|
| **A** | 0 | 0.6 | 0.9 | 0.97 to 1 |
| Diffuse × dry | 1 | 0.62 | section 3.1's rule: 0.63, 0.59, 0.57 | the same |
| Sand in linear | .447 .345 .273 | .277 .214 .169 | .279 .203 .155 | the same |
| Roughness | 0.96 | 0.80 | 0.15 | 0.05 |
| `accraSpec` | 0.5 | 0.6 | 1.0 | 1.0 |
| Matte spread, sigma | 0.60 | 0.35 | 0 | 0 |
| Grain normal × | 1 | 0.7 | 0.25 | 0 |
| Sparkle × | 1 | 0 (gone by A 0.4) | 0 | 0 |

Colour goes first (A 0 to 0.6) and gloss last (A 0.6 to 0.9), so on drying the shine leaves before the darkness, as Lagarde says it does (section 3.2).
```glsl
// 1. wetness
float kD = smoothstep(0.0, 0.6, A), kW = smoothstep(0.6, 0.9, A), kF = smoothstep(0.93, 1.0, A);
vec3  wetC = dry * 0.493 / (1.0 - 0.472 * dry);
vec3  col  = mix(mix(dry, dry * 0.62, kD), wetC, kW);
col *= mix(1.0 + 0.10 * B * step(0.8, A), 1.0 - 0.18 * B, step(A, 0.8));   // turned sand (report 03): pale halo or dark
float rough = mix(mix(mix(0.96, 0.80, kD), 0.15, kW), 0.05, kF);
float nK    = mix(mix(1.0, 0.7, kD), 0.25, kW) * (1.0 - kF);
float sig   = mix(0.60, 0.35, kD) * (1.0 - kW);

// 2. matte light, sun and moon only: Fujii's form of Oren-Nayar (from memory: unverified, test against Lambert at sig 0)
float s = dot(L, V) - NL * NV, t = s > 0.0 ? max(NL, NV) : 1.0;
float on = (1.0 + sig * s / max(t, 0.05)) / (1.0 + 0.288 * sig);           // multiplies three's Lambert term
```
- **The mirror needs no new code.** Roughness 0.05 and a flat normal, with the light already in the shader: sky probe on High, screen reflections too on Ultra. Water at 45 degrees reflects 2%, at 70 degrees 14%, at 80 degrees 40%. So the sky shows only looking *along* the beach; looking down you see dark sand. Do not raise it to make it show.
- **The film's shape**: where report 03's `pool` is over 0, use the flat normal. On open sand the film follows the slope of the beach, not the grain.
## 6. Form and depth
| Form | Size | How it is drawn |
|---|---|---|
| Fresh prints and ruts | 1 to 5 cm deep | the window, parallax 8 steps to 8 m (High), 14 to 14 m (Ultra): settled |
| Old, slumped dimples | 10 to 30 cm wide, 1 to 3 cm deep | `Ground080`'s normal and height, through the anti-tiling sampler. **In the same march as the window** (parallax occlusion mapping, 23 Dec 2026; the plan was one offset read), in the strongest cell (`atDom`, `atShift`) |
| Wind ripples | 12 cm apart, 6 mm high [ours] | formula, gentle upwind side and steep lee, bent by noise |
| Berm and cusps | berm 0.3 m [ours], cusps about 30 m apart ([Water 2017](https://www.mdpi.com/2073-4441/9/6/447), through report 01) | **not now**: the ground sampler, the swash and the shader must all change together |

```glsl
// ripples: a sawtooth-like wave, bent so that no line runs straight for long, in patches
float u  = dot(wxz, windDir) / 0.12 + (gn3.x - 0.5) * 0.9 + (gn2.x - 0.5) * 3.0;
float ph = fract(u), up = 0.72;                                            // 72% of each ripple is the gentle side
float slope = 0.07 * (ph < up ? 1.0 : -up / (1.0 - up)) * smoothstep(0.0, 0.06, min(ph, 1.0 - ph)) * wRipple * fRip;
```
**Distance decides by the pixel, not by the metre.** From standing height a pixel reaches 6 cm along the sand at 10 m. Ripples 12 cm apart are gone there; dimples of 25 cm are gone by 14 m. From above they last far longer. So fade each by `gdPx`, as the code does today: ripples 0.02 to 0.06, dimples 0.05 to 0.14.

**When a form fades, its roughness must stay**, or the beach turns into plaster 15 m away. Add it to the matte spread:
```glsl
sig = sqrt(sig * sig + 0.24 * 0.24 * (1.0 - fDimple) * wTrod);            // 0.24: Ground080's own mean slope
```

| Distance (High) | What carries the look |
|---|---|
| 0 to 8 m | parallax over the window and the dimples together (23 Dec 2026), ripples, grain, sparkle |
| 8 to 14 m | dimple normals, last sparkles |
| 14 to 140 m | scan colour, kinds by mask, matte spread |
| 140 m and the air | the photograph, the kinds' tints, the wet band and the wrack line. None of it tiles |

**Anti-tiling.** Every scan goes through `atAt`. `Ground080` may be turned freely: feet point everywhere. Its prints are soft, so the blend at cell edges makes more soft dimples, not ghost half-prints. **Clear prints never come from a scan**, only from the window. The pipeline takes its black specks out first: they would repeat. Then the CLAUDE.md shots: straight down from 25, 60 and 150 m, and a slant from 30 m.
## 7. Sparkle
| Method | Reads | Cost found | Steady in motion, without temporal anti-aliasing? | Verdict |
|---|---|---|---|---|
| Random direction texture ([Zucconi's Journey](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-5/), read) | 1 | not given | No: points smaller than a pixel flash. Its mips average the sparkle away | No |
| [Zirr and Kaplanyan 2016](https://research.nvidia.com/publication/real-time-rendering-procedural-multiscale-materials), extract; Chermain and others 2020 | 0; a table | +0.9 to +2.7 ms; +0.8 to +4.1 ms, on flat ground | The first says yes; ghosting reported between levels | Too dear |
| [Deliot and Belcour 2023](https://ar5iv.labs.arxiv.org/html/2306.05051), read | a small random texture; 48 trials a pixel | **+0.6 to +0.8 ms** on flat ground | Yes, and a steady cost | Best quality, still too dear, and needs a unit |
| [Kneiphof and Klein 2025](https://arxiv.org/html/2507.02674), read | twice the environment map | built on the one above | Yes | For glints from the sky: not needed |
| **[Wang and Bowles 2016](https://diglib.eg.org/bitstream/handle/10.2312/sre20161209/049-054.pdf)**, extract | **0** | not reached | Yes: sparkles held at about one pixel, density set by distance | **Chosen, flattened to 2D** |

The costs in rows 2 and 3 are Deliot's own table: RTX 2080, 1080p, one light, less the same picture without glints (0.5 ms). An M3 Pro is slower.

Wang and Bowles cut a 3D grid of seed points with the surface. The beach never overhangs, so a flat grid does. **Changed on 22 Dec 2026 to match his
reference**: the grid holds real, fixed grains, each with a tilt of its own, in place of a density that is re-drawn with the view. This runs on the page's live beach.
```glsl
// one possible grain to a 6 cm cell, fixed to the sand. p: metres from an origin that moves in whole cells. H: half vector
// inv: from ground metres to pixels. ppx: how many pixels a grain is wide
float glint(vec2 p, vec3 H, mat2 inv) {
  vec2 g = p / .06, i = floor(g);
  vec2 at = .2 + .6 * hash2(i + 3.);                                   // where in its cell
  vec2 tilt = (hash2(i * 1.7 + 31.) + hash2(i * 2.3 + 71.) - 1.) * .9; // its face: most lie nearly flat
  float d = length(inv * ((fract(g) - at) * .06));                     // in pixels: round at any slant
  vec2 k = tilt - H.xz / max(H.y, .05);                                // how far from mirroring the sun into the eye
  float a = max(0., 1. - dot(k, k) / .0042);
  return a * a * (1. - smoothstep(.5, 1.3, d / ppx));                  // squared: most faint, a few bright
}
// added to the sun's light: times shadow, dryness, the sun's angle and the distance fade
```
- **Checked on the page**: standing still, two frames are identical to the last bit. The close view shows 14 lit grains, 2 of them bright; the wide view 40, 2 bright.
- **A flash lasts** about a fifth to a third of a second when you walk past sand 2 m away [worked out, ours], so it does not flicker at 60 or 120 Hz.
- Use the game's integer hash, not the page's. The origin must move in whole cells, or the grains jump.
- Past about 10 m the 6 cm cells get smaller than a few pixels: two sizes of cell, crossfaded, for the reach on High and Ultra.
- The moon works the same way, dimmer. **No sparkle from lamps.** Fade: near 8 m, far 14 m on High and 22 m on Ultra, mask 0.3.
## 8. The kinds of sand
Tints multiply the dry colour. `h` is height over mean sea level, `w` metres inland of the water.

| # | Kind | Where | Scan | Tint | Relief | Sparkle /m² |
|---|---|---|---|---|---|---|
| 1 | **Trodden** (the usual state) | berm to the bars, most of Labadi | **`Ground080`** (have) | 1, 1, 1 | dimples 2 cm | 2 |
| 2 | **Loose, dry** | behind the bars, round posts | `sand_03` (add) | 1.05, 1.05, 1.05 | soft creases 1 cm | 3 |
| 3 | **Wind-rippled** | dry, open, little walked: Kokrobite, Prampram | kind 2 and the formula | 1.03, 1.03, 1.03 | 6 mm, 12 cm apart | 3 |
| 4 | **Crusted** | dry sand after rain, yards, car park | `dense_sand` (have) | 0.95, 0.95, 0.94 | flat, 3 mm | 1 |
| 5 | **Damp, packed** | h 0.5 to 1.5 m, A 0.3 to 0.8 | `damp_beach_sand_02` (add) | by A | pits 2 mm | 0 |
| 6 | **The wash** | h under 0.5 m, A over 0.8 | `damp_beach_sand` (have) | by A | none | 0 |
| 7 | **Wrack line** | h 1.5 m, 0.5 to 1.5 m wide, broken | kind 5 under it, real litter and weed on it | 0.88, 0.88, 0.88 | lumps 2 cm | 0.5 |
| 8 | **Shell drift** | patches 1 to 3 m, below the wrack line | `coast_sand_03` (have) | 1.1, 1.08, 1.05 | 1 cm | 5 |
| 9 | **Stained** | dark streaks at the top of the wash; red below bluffs and drains | none: a tint | dark 0.45, 0.45, 0.5; red 1.0, 0.72, 0.55 | none | 1 |

- All tints, heights and sparkle counts are **[ours]**. **Dark streaks start at strength 0.15**: dark minerals are proved west of Accra, not at Accra.

**The masks**, all from numbers the shader already has:
```
wet kinds (5, 6)  : A alone
trod   = clamp(trampledMap + base, 0, 1)                    // report 03's byte map inside its 128 m
base   = bLab * 0.9 + (1 - bLab) * 0.35, less 0.5 over w 45 to 80 m, +- 0.3 by gn1 (22 m patches)
ripple = (1 - trod) * smoothstep(0.45, 0.65, gn1.x) * (1 - kD)
crust  = smoothstep(0.55, 0.7, gn1.x) * (1 - trod) after rain
shell  = smoothstep(0.62, 0.7, gn2.x) * band(h, 0.9, 1.4)
pick   : the two strongest kinds, height-blended (Ground080's crests stand through the loose sand). Never three
```
### Scans worth adding
Sizes are the 2K JPGs, colour + normal + roughness + occlusion + height. The words are the sites' own: **these pictures were not looked at**, so look before choosing. Metres are from [Poly Haven's list](https://api.polyhaven.com/assets?type=textures&categories=sand), sizes from its file pages, both read. **What ships is far smaller**: 512² layers in one compressed file.

| Scan | Licence | Covers | 2K size | For | Site's description |
|---|---|---|---|---|---|
| [`sand_03`](https://polyhaven.com/a/sand_03) | CC0 | 2.0 m | about 12 MB | kind 2 | Gritty beach sand with ripple creases |
| [`damp_beach_sand_02`](https://polyhaven.com/a/damp_beach_sand_02) | CC0 | 1.87 m | 13.5 MB | kind 5 | Wet packed sand, streaks, small pits, dark specks |
| [`playground_sand`](https://polyhaven.com/a/playground_sand) | CC0 | 2.07 m | 14.9 MB | spare for kind 1 | Damp, rough, footprints and leaves |
| [`damp_sand`](https://polyhaven.com/a/damp_sand) | CC0 | 2.04 m | 15.8 MB | spare for kind 5 | Coarse, moist, ripples, pebbles |
| [`coast_sand_04`](https://polyhaven.com/a/coast_sand_04) | CC0 | 3.94 m | not checked | better kind 8 | Coarse sand, pebbles, shell and coral bits |

| Looked at, not used | Why |
|---|---|
| ambientCG Ground093, 095, 097, 098 | **Made by a computer, not scanned** ([list](https://ambientcg.com/api/v2/full_json?q=sand&type=Material&limit=100&include=dimensionsData,tagData), read). The same for [TextureCan Ground 0024](https://texturecan.com/details/215) |
| Sketchfab [Naxos beach](https://sketchfab.com/3d-models/piece-of-sandy-beach-in-pyrgaki-of-naxos-island-a8e0639d57cf43c2bfe41db875b63e42) and [Sunset Beach](https://sketchfab.com/3d-models/sand-at-sunset-beach-1ac0847acae44ffe9c3783be28e82bcf), both CC BY 4.0 | Real footprints, but loose pieces of beach scanned with hand-held apps, not seamless tiles. The second is pebbly and marked "NoAI" |
| CGTrader [scanned footprints](https://www.cgtrader.com/free-3d-models/textures/natural-textures/3d-scanned-seamless-sand-footprints), free, 241 MB | "Royalty free, no AI", not CC0: extract |
| Fab Megascans, ShareTextures; Poliigon, Textures.com, cgbookcase | The first two: their terms stop us shipping the files (`docs/research/stone-surfaces/README.md`) [ours]. The rest: not checked, unverified |
### Where the new layers go
**In the ground's normal array only**, as the stones were done. A new file `ground_normal_sand.ktx2`: today's twelve layers byte for byte, then three new 512² ones: `trodden`, `loose`, `damp`. Each texel: slope in R and G, **height in B, lightness in A**. Colour = the dry colour × the lightness × the kind's tint.
- **One read gives relief, height and shade.** A normal ground layer takes three. **No new texture unit.**
- The colour array must not be touched: it is ETC1S, which shares one codebook, so an added layer changes every other layer (measured for the stones) [ours].
- About +0.8 MB to download and +1 MB on the GPU [estimate, from the stones' two layers at +0.5 MB]. A preset without the new sand loads today's file.
## 9. Presets, cost, order
| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| `sandKinds` | 0: today's ground, plus the wet colour and roughness | 1: kinds 1, 5, 6 | 2: all nine | 2 |
| Dimples | none | normals, parallax to 4 steps | parallax to 10 steps | parallax to 18 steps |
| Window relief (report 03) | none | normal only | 8 steps to 8 m | 14 steps to 14 m |
| Ripples | none | none | yes | yes |
| Matte light | none | yes | yes | yes |
| `sandSparkle`, reach | 0 | one level, 8 m | two levels, 14 m | two levels, 22 m |
| Mirror | sky colour | sky colour | sky probe | probe and screen |
| **Added, full screen of sand [estimate]** | 0.02 ms | 0.05 to 0.1 ms | **0.1 to 0.2 ms** | 0.2 to 0.35 ms |
| Report 03's window and splashes [estimate] | 0.05 | 0.2 | 0.45 to 0.8 | 0.8 to 1.4 |

Where High's share goes [estimate; our notes put a read at 0.03 to 0.05 ms per million pixels, `docs/research/stone-surfaces/03-depth-techniques.md`]: sparkle 0.05 to 0.1, offset read 0.02 to 0.04 (near only), matte light and wetness 0.02 to 0.03, ripples 0.01 to 0.02. The dimple read replaces today's shingle read: no change. **What pays for it on High.** One layer of three reads becomes one of one read for kinds 1, 2 and 5. The two-pass quad-track loop goes inside the window. The painted wrack noise gives way to real litter. **Measure these three first.** If they do not cover it, drop in this order: the offset read, then the sparkle's second level, then its reach to 8 m.

**Order of work**

1. **The light, no new data**: wetness curve, matte light, matte spread with distance. It should change the beach most for least.
2. **`Ground080` in place of the turned-over pebbles.** It is on disk. Look check from 25, 60 and 150 m.
3. **Sparkle.** Film it walking, at 60 and 120 Hz, at noon and by moonlight. A still picture cannot show flicker.
4. The kinds and their masks; then the two added scans.
5. Join to the sand window (report 03, step 3): A, B and the relief.
6. Ripples, stains, shell drift. Then real litter on the wrack line, from the game's own litter system.
7. Medium, then Low. Apart from this: berm and cusps, a separate task with the ground sampler and the swash.
## 10. Turned down
| Way | Why not |
|---|---|
| **A fine mesh round the camera** (1 to 2 cm) | 10 m square at 1 cm is a million vertices, and it must be stitched to a terrain whose finest step is 3.9 m. What the big games do with tessellation, which WebGL2 lacks. Prints 2 to 5 cm deep seen from 1.7 m do not need an outline |
| **Deliot and Belcour's glints** | The best there is, but about 0.6 ms on a stronger card for something seen within 20 m, and a random texture we have no unit for |
| Writing depth from the parallax | Apple's GPU then loses its hidden-surface skip (`docs/research/stone-surfaces/03-depth-techniques.md`) |
## 11. The owner's calls
1. **How yellow?** Pinkish beige (178 159 143, today's aim) or closer to the scans' yellow. One dated photograph with a grey card on Labadi would settle colour and brightness together.
2. ~~Sparkle~~: answered 22 Dec 2026 by his reference: now and then a single grain (section 3.4).
3. **Dark mineral streaks at Accra**: yes or no. A photograph decides.
4. **How dirty** the wrack line is. The study says plastic is most of it.
## 12. Not verified
- **Accra's grain size, colour, minerals, beach slope and sargassum.** Several theses exist; the university's site did not answer.
- The visible-light values of wet and dry beach sand (Nolet 2014). The paper's site refused us; the data are open at 4TU.
- Lekner and Dorf's formula and Fujii's form of Oren-Nayar: written from memory. Check both before building.
- Not opened: Wang and Bowles's full text (its cost, and how it treats motion), Journey's slides, Naughty Dog's slides.
- What the scans marked "add" look like; the real size of `Ground080`; ripple height and spacing at Accra; every cost in this report.
