# Sea and breaking waves: how to make the surf look real, and what fits

Research report 01, 22 Dec 2026. Covers the sea from about 400 m offshore to the point where a broken wave becomes the thin sheet that runs up the
sand. The sand, footprints, splashes and rain rings are other reports.

How to read it: **read** = the source itself was opened; **extract** = only a search summary or abstract was seen; **computed** = worked out here from
the formulas given; **estimate** = a cost nobody has measured; **unverified** = no source found. Repo facts carry a file and line.

**22 Dec 2026: read [06](06-editable.md) first.** Waves, bars, beds, rips and harbours are objects he makes and edits; numbers below are their first values.
His size is calmer: about 0.8 m, sets to 1.2 m.

## 1. The answer in short

1. The sea has no swell and no breaking. The game's waves are 22 m long, 0.3 m high (`src/render/gpuocean/params.ts`). Accra's are about 1.4 m high at
   10 to 15 s, which is 100 m long in 8 m of water. Nothing in the code shoals, steepens, curls or breaks: wave height simply fades to zero over the
   last 4 m (`ocean.wgsl` `ribbonVertex`).
2. The best shipped breaking wave is Horizon Forbidden West's. It is **not simulated**. It is one animated cross-section of a breaking wave, swept
   along pre-placed wave fronts. That is confirmed by the developer's own talk.
3. The recommendation is the same idea, with the hand-placing replaced by physics: a baked travel-time field for each coast, a deterministic train of
   swell in sets, one overturning profile, then a bore that is handed to a shallow-water swash in Rust. Foam is laid down by each wave and ages.
4. **The shape of the sea bed decides whether waves crash.** On the game's present bed a 1.4 m swell breaks 110 m out as a soft spilling wave and
   reaches the sand as a 0.4 m ripple (computed). A steep beach face under a flatter terrace gives a second, plunging break right at the beach. That
   bed costs no frame time.
5. The "distorted" look has at least seven causes in the present shader. Most are free to fix (section 6).

## 2. What real surf does

### 2.1 The rules, with formulas

| Rule | Formula | Source |
|---|---|---|
| Wave speed at depth `h` | `ω² = g k tanh(kh)`, `c = ω/k`; shallow water `c = √(gh)` | [Coastal Wiki, shallow-water wave theory](https://www.coastalwiki.org/introduced/Shallow-water_wave_theory) (read) |
| Shoaling (height grows as speed falls) | `Ks = √(cg0/cg)`, `cg = (c/2)(1 + 2kh/sinh 2kh)` | same |
| Refraction (crests turn to face the beach) | `sin α / c` stays constant along a ray; `Kr = √(cos α0/cos α)` | same |
| Height before breaking | `H = H0 Ks Kr`. In shallow water this gives `H ∝ h^(-1/4)`, which is Green's law | same page for the first; the second follows from it |
| Breaking depth | `H_b ≈ 0.78 h_b`; the real range is about 0.4 to 1.2 | same |
| Steeper bed, larger ratio | `γ_b = 1.06 + 0.14 ln ξ_b`; plunging waves break at a ratio about 20% higher | [Coastal Wiki, breaker index](https://www.coastalwiki.org/introduced/Breaker_index) (read) |
| Breaker type (Iribarren number) | `ξ = tan β / √(H/L0)`, `L0 = gT²/2π` | [Iribarren number](https://en.wikipedia.org/wiki/Iribarren_number) (read) |
| Loss after breaking | energy flux falls toward that of a stable height `0.4 h`, at a rate `0.15/h` | [Dally et al. 1985](https://data-ww3.ifremer.fr/BIB/Dally_etal_JGR1985.pdf) via the [Coastal Engineering Manual](https://coastalengineeringmanual.tpub.com/Part-II-Chap4/Part-II-Chap40010.htm) (extract) |
| Bore collapse on the sand | uprush speed `V = 2√(g D0)`, reach `V²/(2gβ) = 2 D0/β`, time `V/(gβ)` | [Coastal Wiki, swash](https://www.coastalwiki.org/introduced/Swash) (read) |

Breaker types, using the number at the break point `ξ_b`:

| `ξ_b` | Type | Look |
|---|---|---|
| under 0.4 | Spilling | foam starts at the crest and slides down the front; long, soft |
| 0.4 to 2.0 | Plunging | the crest throws a lip, a tube closes, a hard crash |
| over 2.0 | Surging | no real break; the water slides up the beach |

These limits are not sharp. A lab study on a 1:10 slope found the number alone is a poor guide near the edges ([JMSE
2020](https://www.doi.org/10.3390/JMSE8040296), extract). So blend between the shapes, never switch.

### 2.2 The stages of a plunging wave

| Stage | What happens | Timing |
|---|---|---|
| 1. Steepen | back stays long, front face shortens and goes vertical | 2 to 3 s before breaking (our choice, unverified) |
| 2. Lip | a sheet leaves the crest and falls freely | fall time about `√(2H/g)`: 0.45 s for 1 m, 0.64 s for 2 m (computed) |
| 3. Impact | the lip lands ahead of the toe and traps a tube of air | in a 0.87 s lab wave, 149 to 170 ms after the jet forms |
| 4. Splash-up | the landing throws up a second wave, sometimes a third | in that lab wave at about 0.20, 0.44 and 0.58 of a period after impact |
| 5. Collapse | crest height falls by a little over half | within 0.8 of a period after impact |
| 6. Bore | a rolling white front runs on at about the wave's speed | until the beach, or until it re-forms in deeper water |
| 7. Swash | the bore collapses into a thin sheet, slows, stops | uprush up to 2 to 3 m/s |
| 8. Backwash | the sheet runs back and meets the next bore | 20 to 40% longer than the uprush |

Stages 3 to 5 are from [Erinin et al. 2023, JFM](https://doi.org/10.1017/jfm.2023.379) (read). That was a deep-water lab wave, so for surf scale the
fall by `√(H/g)`, not by the period (our reading). Stages 7 and 8 are from [Coastal Wiki, swash](https://www.coastalwiki.org/introduced/Swash) (read).

More shape facts that help an artist or a curve:

- The front face of a plunging wave is close to a **parametric cubic curve** ([Longuet-Higgins
  1982](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/parametric-solutions-for-breaking-waves/6513918A73FA0255C3D51BA2CCDF8DBB),
  extract). This is why one cubic is enough for the inside of the tube.
- In the field the tube matches that theory at first, then gets longer and flatter. It is bigger on a steeper bed and in shallower water ([O'Dea et
  al. 2021](https://par.nsf.gov/biblio/10362192), abstract).
- The roller on a bore's front has a slope anywhere from about 4° to 18° in the field and about 12° in the lab (summary of a search that included
  [this WHOI paper](https://www2.whoi.edu/staff/elgar/wp-content/uploads/sites/153/2024/05/152.pdf); exact page not opened).

### 2.3 Sets, currents and foam

- **Sets.** Waves come in groups, from every few minutes to half an hour or more, with a random number of waves in each ([Scientific
  American](https://www.scientificamerican.com/article/why-do-waves-always-break), read).
- **Undertow.** Below the troughs water flows back out. Osborne and Greenwood measured up to about 0.20 m/s on a barred beach in storms (found by a
  search of [ICCE papers](https://icce-ojs-tamu.tdl.org/icce/article/view/4446); exact page not opened).
- **Rips.** Regular spacing of 50 to 500 m; waves break less over the deeper rip channel, so a rip shows as a dark gap in the white ([Coastal Wiki,
  rip current](https://www.coastalwiki.org/introduced/Rip_current), read). One New Zealand beach averaged about 0.7 m/s ([Brander and Short
  2000](https://data-ww3.ifremer.fr/BIB/Brander_Short_MG2000.pdf), extract).
- **Foam life.** Open-sea whitecap foam decays roughly exponentially, in 0.2 to 10.4 s, and larger patches last longer ([Callaghan et al.
  2012](https://data-ww3.ifremer.fr/BIB/Callaghan_etal_JGR2012.pdf), extract). Foam from strong breaking can last many seconds to minutes ([University
  of Washington lab study](https://digital.lib.washington.edu/researchworks/items/769f7cb7-2a3e-4abd-8f03-3a8e8c668f9f/full), extract). No surf-zone
  figure in seconds was found.
- **Foam brightness.** Fresh dense foam reflects about 55% of visible light. Averaged over its life, foam reflects about 22%, give or take 11 ([NASA
  whitecap note](https://oceancolor.gsfc.nasa.gov/data/reprocessing/r2009/whitecap) and [Frouin et
  al.](https://frouingroup.ucsd.edu/Aw_Chl/REFRENCES/Frouin_2000GL012657.pdf), extracts). So foam is **light grey, not white paper**, and old foam is
  much darker than new.

## 3. Accra's own coast, in numbers

| Quantity | Value | Source and trust |
|---|---|---|
| Mean wave height Hs | 1.40 m, period 10 to 15 s | [Addo 2018](https://bioone.org/doi/full/10.2112/SI81-011.1), extract |
| Same, second source | 1.39 m, mean period 10.91 s, from S and mostly SSW | [University of Ghana thesis](https://ugspace.ug.edu.gh/items/3da27443-95be-49c2-9db1-e392ab11e518), extract |
| Nature | long swell from far south; local wind waves carry only about 5% of the energy | [Almar et al. 2015](https://data-ww3.ifremer.fr/BIB/Almar_et_al_CSR2015.pdf), extract |
| Season | monthly Hs about 1.26 to 1.62 m; strongest Apr to Oct, peak Jun to Sep | [Coasts 2026](https://www.mdpi.com/2673-964X/6/1/8), extract |
| Tide | twice a day; about 0.62 m neap, 1.26 m spring | [Appeaning Addo](https://www.researchgate.net/publication/202184138_Changing_morphology_of_Ghana's_Accra_coast), extract; one source swaps the labels |
| Labadi as a surf spot | exposed beach break, lefts and rights, best swell from S, rocks to watch, sea 29 °C | [surf-forecast](https://www.surf-forecast.com/breaks/Labadi-Beach), read |
| Rips | present at most Accra beaches, stronger on the exposed parts near La | [ghana-net](https://ghana-net.com/greater-accra-beaches), extract |
| Cold upwelling seasons | major Jul to Oct, minor Jan to Mar | [FAO](https://www.fao.org/4/N8622E/n8622e02.htm), read |
| Beach slope, grain size, breaker type, surf width at Labadi | **not found** | unverified |
| Nearshore turbidity or Secchi depth at Accra | **not found** | unverified |

The nearest measured beach is **Grand Popo, Benin**, on the same swell. It is a low-tide terrace with a steep upper face: Hs 1.36 m, Tp 9.4 s, tide
0.8 to 1.8 m, sand 0.6 mm, steepest slope about 0.14, cusps about 30 m apart, flash rips over the terrace ([Water
2017](https://www.mdpi.com/2073-4441/9/6/447), [surf-swash
study](https://bioone.org/journals/journal-of-coastal-research/volume-75/issue-sp1/SI75-070.1/Surf-Swash-Interactions-on-a-Low-Tide-Terraced-Beach/10.2112/SI75-070.1.full),
[flash
rips](https://bioone.org/journals/Journal-of-Coastal-Research/volume-81/issue-sp1/SI81-012.1/Controls-on-Flash-Rip-Current-Hazard-on-Low-Tide-Terraced/10.2112/SI81-012.1.full),
extracts). Using it as a stand-in for Labadi is our inference. One surf page calls Labadi a short, dumpy beach break
([surfnerd](https://surfnerd.com/surf-forecast/labadi-beach/G7JGWNcTcRZRxeHED), extract), and Ghanaian papers call Accra's beaches low in slope
(extracts, no figures). A flat terrace with a steep face would fit both.

### 3.1 What those numbers mean in the game (computed)

Swell of 12 s, the game's present bed (0.035 slope for 20 m, then 0.3 m plus 1:50):

| Offshore height | Breaks at | Depth | Height there | Crests in the surf at once | Time to the sand |
|---|---|---|---|---|---|
| 1.0 m | 80 to 92 m out | 1.9 to 2.1 m | 1.5 to 1.7 m | 2.3 | 27 s |
| 1.4 m (mean) | 110 to 125 m | 2.5 to 2.8 m | 2.0 to 2.2 m | 2.8 | 34 s |
| 1.8 m | 138 to 156 m | 3.1 to 3.4 m | 2.4 to 2.7 m | 3.3 | 39 s |
| 2.2 m (big set) | 166 to 185 m | 3.6 to 4.0 m | 2.8 to 3.1 m | 3.7 | 44 s |

The low figure uses linear shoaling, the high one Komar and Gaughan's formula `H_b = 0.39 g^0.2 (T H0²)^0.4` ([Le Roux
2007](https://data-ww3.ifremer.fr/BIB/LeRoux_CE2007.pdf), extract). Speed is 4.9 m/s at the break, with about 60 m between crests there. Refraction
takes most of the angle out: swell 40° off the beach in deep water arrives about 10° off it. One paper says the coast faces about 250°; take the
bearing from the game's own shoreline instead, since it varies along the city.

**The bed is the main control.** Same swell, three beds, heights after breaking from the loss rule in 2.1:

| Bed | Tide | First break, 1.4 m swell | At the beach |
|---|---|---|---|
| Game today | mean | 110 m, `ξ_b` 0.21, spilling | 0.37 m bore at 20 m out; no crash |
| Terrace: 0.11 face to 1 m deep, flat to 45 m, small bar at 60 to 70 m | mean | 108 m, 0.30, spilling | re-forms at 42 m, then **breaks again 6 m out, 0.5 m high** |
| Same terrace | +0.6 m | 87 m | **second break 4 m out, 0.9 m high, `ξ_b` 1.4, plunging** |
| Steep face: 0.11 to 1.6 m deep, then 1:35 | +0.6 m | 1.0 m swell: one **1.5 m plunging break 12 m out** | hard dump on the beach |

**The bed for calmer waves (22 Dec 2026, evening; computed, not measured).** With the 0.8 m he chose, the terrace above does **not** crash at high
tide: the wave breaks softly 28 m out and only white water arrives. A search of 1,000 or so shapes in the page's surf model (`page/surf.js`; five tides,
waves of 0.6, 0.8 and 1.2 m) found the cause: the terrace is too long and the trough behind it too shallow for the wave to re-form. The bed to build
at the open beaches, as distance from the mean waterline and depth under it:

| Distance | 0 m | 9 m | 14 m | 24 m | 35 m | 50 m | 115 m |
|---|---|---|---|---|---|---|---|
| Depth | 0 | 1.1 m | 1.2 m | 1.9 m (trough) | 1.45 m (bar) | 1.9 m | 2.4 m, today's bed from here |

It crashes at the beach in 19 of 20 mixes of tide (-0.6 to +0.6 m) and wave (0.6 to 1.4 m), 3 to 10 m out and 0.5 to 1.25 m high; the one that does not is
1.2 m at the top of the tide. Today's bed crashes in none of the 20. A deeper terrace (1.7 m) scores a little higher, but puts people out of their
depth beside the beach. The sea session repeats the check with its own wave code before the bed is baked, and each beach's own shape is checked the
same way.

So the crash the owner wants is a **high-tide shore break on a steep face**, plus a far line of spilling white water. The tide becomes a free variety
control: high water dumps, low water spills far out.

Run-up for the mean swell is about 1.2 m up, or 19 m along a 0.06 slope (Stockdon's formula, [Coastal Wiki,
run-up](https://www.coastalwiki.org/introduced/Wave_run-up), read; numbers computed). The game's swash is capped at 13 m (`vendor/chain.js:232`).

**Water colour.** No measured figure exists that we could find. The game's sea is lagoon turquoise with clear sand showing. Swell-stirred sand in the
surf should make the water inside the break sandy green-brown and nearly opaque. That is reasoning, not a source: set it from dated photographs of
Labadi.

## 4. What games and engines do at the shore

| Game or engine | What is known | Trust |
|---|---|---|
| **Horizon Forbidden West** | One animated cross-section of a breaking wave, stored as a displacement texture: across the wave on one axis, age of the wave on the other. A compute shader lays rows of quads along each wave front, finds the age, and displaces them. The fronts are authored as curves, baked to a grid, streamed with the world. A strength row per front opens gaps. The section began as a Houdini tank sim but ended hand-animated. **One section serves every breaking wave in the game.** They wished for more triangles near the lip and for better surface foam than per-vertex | [Malan, SIGGRAPH 2022](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Water-Malan.pdf), read in full; no frame times given |
| Guerrilla, after it | wave simulations stored as approximation curves that can overhang and change topology, for an open world budget | [SIGGRAPH 2024 talk](https://history.siggraph.org/?p=160711), abstract only |
| **Killzone 3** | pre-animated Houdini wave meshes played back, 20,000 to 30,000 polygons an ocean; shore distance by ray cast; foam added at sharp crests and faded; splash events exported at the points where waves met the shore | [SideFX](https://www.sidefx.com/community/guerrilla-games-killzone-3/), read |
| **The Last of Us Part II** | the beach's curling wave has its own part in a talk on the game's water | [GDC 2021](https://www.gdcvault.com/play/1027072), description only; method not public in what we read |
| **Uncharted** (3 and before) | a fixed function of place and time, so every machine agrees; crash waves are an extruded curve profile moved and scaled; foam from two flow-mapped layers half a cycle apart, their phase offset over space to hide the pulse | [GDC 2012 slides](https://www.slideshare.net/slideshow/water-technologyofunchartedgdc2012/12977478), read |
| **Call of Duty: WWII** | Normandy surf at 60 fps from Houdini ocean and FLIP data | [80.lv](https://80.lv/articles/creating-real-time-oceans-for-call-of-duty-wwii?amp=1), read; no method detail |
| Sea of Thieves | FFT sea; foam at crests and round objects; light through crests by a choppiness mask; no breaking waves described | [SIGGRAPH 2018](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf), read |
| Assassin's Creed III | tiling precomputed waves; coast foam baked offline at about 8 m a texel; wave height ramped by shore distance | [fxguide](https://www.fxguide.com/?p=38193), read |
| Far Cry 5 | water lit and composited in one compute pass; cost follows the water's pixels | [GDC 2018](https://gdcvault.com/play/1025033), extract; nothing on surf |
| Unity HDRP | a "shore wave" deformer: a moving height bump with a breaking range that adds foam and takes 70% of the height; no overhang | [Unity manual](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/water-deform-a-water-surface.html), read |
| Crest (Unity) | the seabed acts on a wave where the water is less than half its length deep; Gerstner waves on a spline for shores; its manual says realistic shoreline waves are still an open problem | [Crest 4 manual](https://crest.readthedocs.io/en/4.20.1/user/shallows-and-shorelines.html), read |
| KWS2 (Unity) | shore waves from pre-baked particle sims | [80.lv](https://80.lv/articles/incredible-ocean-simulation-set-up-in-unity-with-kws2-real-time-water-system), extract |
| KeraFlow (Unreal add-on) | claims shoaling, bending, a C-shaped lip, sets, swash and spray that follows the lip | [vendor's forum post](https://forums.unrealengine.com/t/brahoule-studio-keraflow-water-plugin/2834591), read; claims untested, no timings |
| GTA V, GTA VI, RDR2 | no developer source. The GTA VI trailers show breaking waves and beach foam; every claim of how is a fan's inference | [example](https://gtaintel.com/news/gta-6-water-physics-and-ocean-tech), read |
| Assassin's Creed Black Flag, Origins, Odyssey, Shadows; Crysis; Death Stranding 1 and 2; Ghost of Tsushima, Yotei; Avatar; Forza Horizon 5; Far Cry 6; Hitman; Hogwarts Legacy | nothing public found on their shore waves (one or two searches each) | unverified |

**What this says.** Everyone with a convincing breaker moves a **stored profile**. Nobody we could find runs a live 3D or shallow-water simulation for
the main break. The rest fade a height field near the shore and paint foam.

## 5. Techniques, and whether they can break a wave

| Technique | Can it overturn? | Verdict here |
|---|---|---|
| Tessendorf FFT, with a depth-aware spectrum ([Horvath 2015](https://doi.org/10.1145/2791261.2791267), extract) | No | keep for the open sea and as chop riding on the swell |
| Gerstner waves with depth | Curls slightly, then crosses itself | far field on the cheap presets only |
| Phase from shore distance or travel time ([Peachey 1986](https://doi.org/10.1145/15886.15893), paper and DOI not opened; [a modern worked example](https://bitreal.github.io/Technical-Art-Blog/2026/03/04/ocean_waves_shader.html), read) | No, but gives correct arrival, bending and bunching | **yes: this places the crests** |
| Swept breaking profile (Horizon) | **Yes** | **yes: this is the break** |
| Water Wave Packets; [Water Surface Wavelets](https://visualcomputing.ist.ac.at/publications/2018/WSW/) (page read) | No | good for wakes and reflections, wrong tool for surf |
| Shallow water equations ([Chentanez and Müller 2010](https://matthias-research.github.io/pages/publications/hfFluid.pdf), read) | No. Fronts turn into bores; they spawn splash particles where `∣∇η∣ > 0.45 g Δt/Δx`, the surface rises faster than 4 m/s, and curvature is under −4 | **yes, but only for the swash**. Their 128×128 beach took 9.9 ms a frame in all on a GTX 480, of which 0.75 was the height field |
| Shallow water plus a particle sheet for the lip ([Thuerey et al. 2007](https://matthias-research.github.io/pages/publications/breakingWaves.pdf), read) | Yes, by a separate sheet | 40 to 75 fps on small grids in 2007; the lip is a loose patch, hard to shade as one surface |
| Bulk flow plus Airy waves ([Jeschke and Wojtan 2023](https://doi.org/10.1145/3592098), read) | **No, and the authors say so** | over 40 fps with rendering, about 100 fps for the simulation alone, on an RTX 2080 Max-Q laptop: far over our budget |
| Boussinesq in the browser ([Celeris-WebGPU](https://celeris.discourse.group/t/celeris-webgpu-theory-source-code/26), read; [paper](https://arxiv.org/abs/1611.05984)) | No; breaking is an energy loss term | superb physics, height field only. Useful offline to check our bed shapes |
| Animator-chosen slices driving a 3D solver ([Mihalef et al. 2004](https://diglib.eg.org/items/5898eea9-9584-4ce7-ae51-e4b3cf908000), extract) | Yes | offline |
| Whitecap coverage from the Jacobian, pre-filtered ([Dupuy and Bruneton 2012](https://doi.org/10.1145/2407746.2407761), read) | n/a | right for far whitecaps: it does not shimmer. Its authors note it leaves out decay |

## 6. Why the shore water looks distorted

Read from the code and from this session's own shots (`docs/research/sea-shore/page/img/`: `surf_low.jpg`, `edge_down.jpg`, `oblique30.jpg`). Causes 1
to 6 are read in the shader; how much each adds to the picture has not been isolated by a test.

| # | Cause in our shader | Where (`vendor/shaders/ocean.wgsl`) | Fix | Cost |
|---|---|---|---|---|
| 1 | **Refraction slides too far.** The offset path is column × up to 20, and the screen clamp is 8% of the frame: about 150 px at 1080p. In 20 cm of water the sand should move a few centimetres | 974, 979, 1019, `REFR_CLAMP` 496 | limit in metres: `offset ≤ 0.35 × depth`, then project; fade by `saturate(depth/0.3)`. Scaling the offset by depth is the standard cure ([Catlike Coding](https://catlikecoding.com/unity/tutorials/flow/looking-through-water/), read) | 0 |
| 2 | **Refraction can pick up the wrong thing.** A tap is refused only by a mask, never by depth | 1025 to 1028 | compare depth at the tap; if it is nearer than the surface, use the straight tap. The mask idea is [GPU Gems 2, ch. 19](https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-19-generic-refraction-simulation) (read) | under 0.02 ms (estimate) |
| 3 | **Foam stretches and slides with the sheet.** Its pattern coordinate is the material coordinate × a stretch held to 0.6 to 3 times rest. Beyond that the pattern smears: 24 m of material sits on about 4 m of beach at rest | 1139, 1142 | pattern in world metres, moved by the flow with **two phases half a cycle apart** that each reset, start offset by noise ([method](https://catlikecoding.com/unity/tutorials/flow/texture-distortion/), read; [Valve 2010](https://www.advances.realtimerendering.com/s2010/Vlachos-Waterflow(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf), extract) | one more plate read |
| 4 | **A net of light that should not be there** (Kobina, 22 Dec 2026). Two drifting noise tiles, 13 and 8.7 m, tied to no wave, full strength from 25 cm of water | `causticWeb`, and its use in the fragment's focus line | **take it out** (section 6.1). This replaces the earlier plan to scale it by depth | a saving |
| 5 | **The sheet has no shape of its own.** Wave normals are faded out in the swash (`1 − sbF`) and nothing replaces them, so a moving bore front is lit as flat | 867 | normal from the bore's own height, from the swash columns' slope | 0 |
| 6 | **Foam is a cut-out.** The threshold runs over 0.15 of the pattern, one flat white, no relief | 1143, 1144 | section 7.6 | about 0.05 ms (estimate) |
| 7 | Two wave patterns cross at the join between the sea grid and the shore ribbon | 563, 618 | one surface from offshore to the sand (section 7) | with the surf mesh |

The refraction target may also be drawn at a fraction of the frame (`index.ts:81`). That blurs the sand most where it is nearest. Test full size
within 30 m of the shore.

### 6.1 Second look, 22 Dec 2026: the caustics, and what else makes no sense

Kobina: "our current water has caustics at the shore. which does't make sens. look for other issues as well". Looked at in the running game on
High: Labadi, Jamestown, Tema, Korle; clear and in rain; light and strong wind; day and night; above and under water. Nothing in the game was changed.

**The net was isolated**: one paused frame, `sCaustics` 1 and then 0 (`page/img/net_on.jpg`, `net_off.jpg`). Nearly all of the bright pattern goes, and
the water reads as sandy coastal water. **Why it cannot be there**: a net needs the sun's direct light, a surface smooth enough to focus it and water
clear enough to carry it. Wave focusing models say they assume ideal conditions and give an upper limit
([Hieronymi and Macke 2012](https://os.copernicus.org/articles/8/103/2012/os-8-103-2012.pdf), extract). Breaking waves carry large volumes of air into
the water, and that changes how light gets through ([Shi and others 2010](https://www1.udel.edu/kirby/papers/shi-etal-icce10.pdf), extract). No
measurement of the water's clearness at Labadi was found.

**Decision**: no net on the sea or the lagoons, seen from above or below. Two places may keep one, faint, made from the real waves and only in
direct sun: a swimming pool, and a dive outside the surf on a calm day. Neither is part of this work.

| # | Fault | Cause (read in the code) | Fix |
|---|---|---|---|
| A | **The sea ignores the weather.** In heavy rain it stays turquoise, sunlit and netted beside dark wet sand; no rings; the same waves at 2 and 14 m/s | `host.ts` `render()` is given the sun's direction, two sky colours and a glow. Nothing writes the sea's parameters from `weather.ts` | pass rain, cloud cover and wind: cover dims the direct sun and its glint, wind drives chop and whitecaps, rain gives rings and roughness |
| B | **Nothing shades it**: boat, pier, person or cloud | no shadow term in `ocean.wgsl` or `composite.ts`; `cloudShadow` returns 1.0 | near: the game's shadow map, applied where the sea is composited (the depth is known there), to the sun's part only. Far: cloud cover |
| C | **Harbours have beaches.** A turquoise ring round every quay, breakwater and islet | `terrain.py` `seabed`: depth is a function of the distance to land and nothing else | a line layer of quays and breakwaters; the bed falls straight to a floor there. At Tema 16.9 m at the new quay, 17.4 m in the turning basin, 18.7 m in the channel ([Baird Maritime](https://www.bairdmaritime.com/amp/story/marine-projects/dredging/meridian-completes-phase-one-of-tema-port-expansion-in-ghana), extract); 12 and 14 m at the older berths ([the same](https://www.bairdmaritime.com/marine-projects/dredging/tema-port-dredging-targets-14-metres), extract) |
| D | **Korle Lagoon is clear emerald** | `inland.ts`: the lagoon look takes the river preset's body colour | a look of its own: dark, murky, nearly no waves. It is described as black and among the most polluted waters on earth ([Wikipedia](https://en.wikipedia.org/wiki/Korle_Lagoon), extract). Other lagoons are judged one by one |
| | **His answer on colour, 22 Dec 2026: "Keep the turquoise".** Rows C and D stand (harbours, Korle). In row E the clearness of the surf stays as it is | | |
| E | **Two different seas, above and below.** Under water the net is several times larger and the water is clear for tens of metres beside a surf beach, with boulders and weed on what should be bare sand | `terrain.ts` has its own under-water net and fog; the sea has another set | one table of clearness and colour, read by both; turquoise kept |
| F | **The bed folds along the bottom of the screen**, like a kaleidoscope | the refraction read past the frame's edge is mirrored (it was clamped, which smeared) | shorten the bend as it nears the edge, so it never reads outside |
| G | **From 10 to 150 m the net turns to static** | sub-pixel lines, no filtering | gone with the net |
| H | **Night is a dim day.** Navy water under a grey sky, foam as flat brown-grey land, the net still faintly drawn, a moon path no cloud hides | the sea has its own full moon opposite the sun (`host.ts`), its own night colour, and no clouds | moonlight and sky from the game's sky; foam lit by them |
| I | **Whitecaps are confetti from the air** at any wind | not driven by wind | cover by wind speed (Monahan and O'Muircheartaigh's law is the usual one; **not opened here**), drawn out along the wind |
| J | **Buildings stand in the water** at Tema and Korle | **not found out**: the map, the land's edge or the ground | check the two places against the real ones first |
| K | Bare brown bed shows through a wedge of surface with the eye exactly at the waterline | not traced | look again once the surf mesh is in |

A, F and the net go first: they are the cheapest and change the most. All costs are unmeasured, by his rule on the beach.

## 7. Recommended architecture: "arrival-time surf"

One sentence: **bake how long a wave takes to reach every point of the coast, send a repeatable train of sets through it, let Rust work out once per
wave where it breaks, draw each wave as one strip with an overturning profile, and hand its bore to the swash.**

```
PIPELINE (once)            RUST WORKER (once a wave, ~12 s)       GPU (each frame)
coast bake, 512 m tiles -> wave tracks: position, height,      -> surf strips (vertex shader)
 travel time, depth,       break time, type, per column           -> foam age + foam sheet
 shoaling, direction    -> swash columns, 60 Hz                -> spray, mist
profile table (one)     -> surf_sample(x,z,t) for physics
```

### 7.1 Baked per coast (pipeline, Rust)

- Coordinates: `y` along the shore, `s` metres offshore. Grid 4 m × 2 m, `s` from 0 to 512 m. Only sandy coast gets a tile; harbours, rocks and
  lagoons keep today's sea.
- Solve `|∇τ| = 1/c(h,T)` from the open sea inward by fast sweeping, for T = 12 s and three directions (S, SSW, SW).
- Shoaling and refraction factor `A = H/H0` by carrying energy flux along the same rays, smoothed over about 30 m so rays that cross do not spike.
- Store four 16-bit values a texel: `∂τ/∂s`, `τ` at the outer edge, `A`, depth `h`. A 512 m tile is 128 × 256 × 8 B = 262 kB a direction, streamed
  with the world. Blend the two nearest directions.
- **Fix the bed first.** The shape in "The bed for calmer waves" (section 3): face about 0.12 down to 1.1 m, a short terrace, a trough of 1.9 m, a bar at 35 m with a gap every 100 to 200 m. The gaps are
  the rips. Today's 0.035 bed gives no beach break (3.1).

### 7.2 Swell train and wave tracks (Rust, in the worker)

Every number comes from the wave's index and the world position by hash, so every machine and every replay agrees.

```
birth(n)   = n*T + 0.12*T*hash(n)                         # T = 12 s
group      = 12 to 25 waves long, from hash(set)           # 2.5 to 5 min between sets
H0(n)      = Hs * (0.55 + 0.75*env(n)) * (0.9 + 0.2*hash)   # env: 0 in the lull, 1 mid-set
H0(n,y)    = H0(n) * (0.8 + 0.4*noise(y/60 m, n))         # opens gaps along the crest

track(n): for each column y (256 columns, 2 m apart, round the camera):
  E = 1;  t = birth(n) + tau_out(y);  broken = false     # E = share of the energy left
  for s from s_out down to s_hand (depth 0.3 m):
    h = bed(y,s) + tide
    H = H0(n,y) * A(y,s) * sqrt(E)
    if not broken and H > gamma*h:      # gamma = clamp(1.06 + 0.14 ln xi_b, 0.6, 1.1)
        broken = true; t_break = t; type = smoothstep(0.3, 0.9, xi_b)   # 0 spills, 1 plunges
    if broken:
        E -= 0.15/h * (E - (0.4*h / (H0(n,y)*A(y,s)))^2) * ds
        if H < 0.42*h: broken = false   # re-forms; may break again on the beach face
    c = c_lin(h);  if broken: h2=h+H/2, h1=h-H/2; c = min(sqrt(g*h2*(h1+h2)/(2*h1)), 1.3*sqrt(g*h))
    t += ds * dtau_ds(y,s) * c_lin/c
  resample to 128 even steps of time: (s, H, t_break, type)
  keep s_n at least 0.6*H behind the wave ahead; if they meet, the smaller one's H goes to the larger
```

- Output: one layer of a `256 × 128 × 8` RGBA16F array, 262 kB, sent **once a wave**, not once a frame. Eight waves live at once: 2.1 MB.
- A wave that breaks twice needs a second `t_break`. Store it by swapping the pair when the second break starts.
- Columns are addressed in a ring, so walking along the beach only computes the new ones.
- Cost: about 33,000 steps a wave. Estimate 1 to 2 ms of worker time every 12 s. Nothing on the main thread but the upload.
- The tables in 3.1 used a flat `gamma` of 0.78. The bore speed rule is the classic jump relation. Papers on real surf say simple shallow-water speed is a poor predictor and offer better fits
  ([Tissier et al. 2011](https://data-ww3.ifremer.fr/BIB/Tissier_etal_EJMB2011.pdf), extract), hence the cap.

### 7.3 The profile: one table, made from a formula

`P(u, q, type)` gives the offset of a point across the wave. `u` runs back to front in 96 steps. `q` is the stage, from `b = t − t_break` seconds.
Bake it once in Rust to a small texture (96 × 64 × 2 types, RGBA16F, 98 kB; a second one holds surface angle and foam). Units: heights in `H`, the
unbroken shape's length in `1/κ`.

```
unbroken    z = H sech²(κ x),   κ = sqrt(3H / 4h³)          # solitary wave; x>0 is shoreward
steepen     front half: κ_f = κ / mix(1, 0.28, smoothstep(-3 s, 0, b))
fall time   t_f = sqrt(1.9 H / g);   j = clamp(b/t_f, 0, 1)
lip tip     x = 0.12H + v t_f j,  z = 0.97H − ½ g (t_f j)²,  v = 1.15 * type * H / t_f
top of lip  cubic from crest (level) to the tip, arriving along the tip's velocity
inside      cubic from the tip, control points deep behind it, to the toe at x ≈ 1.0H
splash-up   second hump 0.7H*type high ahead of the tip, b from t_f to 2.1 t_f
bore        blend from 0.9 t_f to 2.2 t_f to: flat top, front 2.2H long, lumpy, height = track H
```

**Checked:** these curves were drawn at twelve stages for a 2 m wave in 2.5 m of water in a throwaway script. They steepen, throw a lip, close a tube,
splash up and settle into a bore. By eye, nothing crosses before impact. The inner face pinches to a sliver just at impact, so hide that instant with
spray. `type`, the 1.15 throw and the 3 s are look controls, not physics. A spilling wave uses the same rows with a short lip (under 0.15H) that turns straight into foam sliding down the front.

### 7.4 The mesh: one strip a wave

- Strip `n` covers from halfway to the wave behind to halfway to the wave ahead. Strips meet exactly, so there is no overlap, no blending and no seam.
  **This replaces the ribbon and its join.**
- Along the shore: 320 columns, 0.35 m apart at the camera, growing 2% a column, about 400 m each way.
- Across: 96 rows, about 50 of them on the lip and tube. Horizon's team said too few triangles there was a regret.
- 5 strips = 154,000 vertices, 307,000 triangles on High: 5% of the 6 million budget.
- Vertex shader: read tracks `n−1, n, n+1` at time `t`, get the crest position, height and stage, read the profile, add small chop from today's layers
  (faded on the lip), offset `t_break` by ±0.3 s of 4 m noise so the lip folds unevenly along the crest.
- Normal from the table's angle and the difference between neighbouring columns. Draw both sides: the tube is seen from inside.
- Start as a plain vertex shader. It is the same code in GLSL and WGSL. Move it to compute only if it is drawn more than twice.
- The far sea grid is cut at `s = 400 m` and swell fades in over the outer 100 m, matching its height and slope there.

### 7.5 Bore to swash (Rust, 60 Hz, in the worker)

Port `vendor/chain.js` (313 lines, main thread today) and drive it with bores in place of a level smoothed over one second.

- 256 columns across the camera's window, 96 cells each from depth 0.3 m to the top of the run-up. Shallow-water step with HLL fluxes, wet/dry front,
  friction, 4 substeps, SIMD over columns.
- Inflow at the edge: `h = h0 + η_n(t)`, `u = c·η/h`, from the same track and profile. That sharp front is the crash on the sand.
- Expected reach: `2 D0/β`. A 0.5 m bore on 0.06 gives 17 m; friction cuts it. Lift the 13 m cap to about 22 m.
- Backwash meets the next bore by itself; that makes the small standing jump and foam line people know.
- Output: 256 × 96 × (height, speed, foam, wetness), 16-bit: 196 kB a frame. Estimate 0.3 to 0.6 ms of worker time.

### 7.6 Foam: laid by the wave, then it ages

How it looks close up (three layers, raised front, bubbles) is in [05](05-references-and-boats.md), section 2.

**Base version, no buffer, every preset.** The last broken wave to pass a point tells how old the foam there is:

```
age   = t − (time track n passed this s)           # track n = last bore to pass
cover = strength(n,y,s) * exp(−age / life),  life = mix(3 s, 14 s, strength)   # our values; see 2.3
```

| Age | Look | How |
|---|---|---|
| 0 to 1 s | thick, bright, lumpy | dense plate as **height**: own normals, self-shade in the hollows, reflectance 0.55 |
| 1 to 5 s | torn sheets with round holes | mid plate; holes grow as cover drops |
| 5 to 14 s | lace and streaks drawn out toward the sea by the backwash | sparse plate, stretched at most 2:1 along the flow; reflectance falls to about 0.2 |
| after | thin lines parallel to the shore; scum line at the last run-up | swash columns leave cover where speed is near zero |

- Soften the threshold with distance: `smoothstep(e, e + max(0.15, pixel width))`. Past about 80 m show cover as an even tint, no pattern.
- Go through the project's anti-tiling sampler and its generic fade. Check straight down from 25, 60 and 150 m.
- Under opaque foam skip the sand refraction and the caustics. That pays for part of the foam.

**High and Ultra add a buffer** in shore coordinates, 1024 × 384 RGBA8 (cover, age, thickness, bubbles), updated in WGSL at 30 Hz: move by the water's
speed, add from bores, splash-ups, people and objects, then age. This gives swirls, wakes and streaks. It resets nothing when the camera turns,
because it is fixed to the shore.

**Light in the wave.** The lip is a thin sheet, so light comes through it: `exp(−thickness × absorption)` × sun behind the wave, using the thickness
in the profile table. Sea of Thieves does a cheaper version with a crest mask
([source](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf), read). Behind a bore the
water is full of air and sand: raise scatter with cover, so it goes milky green-brown and hides the bed.

### 7.7 Spray and mist

Seeded from tracks, not from a simulation: at the lip edge while it falls, at the landing line for 0.3 s, at each splash-up, and off the crest in an
offshore wind. Three kinds: torn sheets (stretched sprites that face their velocity), drops, and a low mist card per 8 m of breaking crest. Position
is a closed formula of seed and time, so the vertex shader does it with no buffers. Caps: High 3,000, Ultra 8,000, Medium 600, Low 0. Draw at half
resolution with soft depth. It also hides the closing tube.

### 7.8 One answer for physics

`surf_sample(x, z, t) → height, velocity, breaking, foam, depth`, in Rust, from the same tracks and table.

```
(y, s) = coast(x, z);  n = wave whose strip holds s (at most 8 checks)
x_c = s_n(y,t) − s;    height = P_top(x_c, q)                       # outer surface, single valued
u   = c·η/h in the wave;  c inside the roller;  minus 0.2 m/s undertow seaward of the bores
in_tube = x_c is under the lip                                       # for the camera and swimmers
```

Boats, bodies, balls and swimmers use this. A bore pushes at `c`, so it knocks a person down, and drag carries them in. At the sand it reads the swash
columns. Estimate: well under 1 µs a call; cap the callers.

### 7.9 How it looks from each place

| From | What is seen |
|---|---|
| Eye level on the sand | sets on the horizon, an outer white line, a glassy face that rises and folds near the beach, spray, a sheet up the sand |
| In the water, 1 m high | the wave blocks the horizon, light through the lip, then foam all round |
| 30 to 60 m up | crests bend to the shore and bunch up; broken ones trail lace; dark rip gaps |
| 150 m and up | 3 to 4 white lines parallel to the beach that move. No lip rows, no pattern: 24 rows a strip, cover as tint |

### 7.10 Presets

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Renderer | WebGL2 | WebGL2 | WebGPU sea | WebGPU sea |
| Columns × rows × strips | 128 × 32 × 4 | 192 × 48 × 4 | 320 × 96 × 5 | 448 × 128 × 5 |
| Lip | no; front goes steep, then foam | short lip | full | full |
| Foam | age formula, one plate | age formula, two plates | + buffer | + buffer, relief |
| Spray | 0 | 600 | 3,000 | 8,000 |
| Refraction | none: tint by depth | none: tint by depth | full size near shore | full size near shore |
| Swash | 64 columns | 128 | 256 | 256 |

The cheap version is the **same tracks and the same table** in GLSL, so waves arrive in the same place on every preset. It needs a vertex-shader read
of 16-bit float textures, which WebGL2 has. One field, `Quality.surf` 0 to 3, and nothing is loaded inland.

## 8. Cost (all estimates; nothing was measured)

High, 1080p, standing on the beach. The sea there costs 2.6 ms today (`docs/worklog/water-session.md`, 10 Oct).

| Part | GPU ms | Note |
|---|---|---|
| Strips, vertices | 0.10 to 0.20 | replaces the ribbon |
| Strips, extra pixel work over today's water | 0.10 to 0.30 | foam relief, lip light |
| Foam buffer at 30 Hz | 0.05 to 0.10 | |
| Spray and mist, half size | 0.15 to 0.40 | worst when the camera is inside it |
| Full-size refraction near shore | 0.00 to 0.15 | |
| Saved: no refraction or caustics under foam, no ribbon | −0.10 to −0.30 | |
| **Net** | **about +0.1 to +1.0** | gross 0.4 to 1.15, at or under the 1 to 2.5 ms asked for |

**Warning.** The project's own budget gives one always-on effect 0.5 ms on High, and says High has **no headroom** until a fresh bench
(`.claude/skills/perf-gate/references/budgets.md`). So steps 1 to 5 below land first, near zero net; spray and buffer wait for a saving or the owner's
word.

## 9. Build order: most picture for each ms

| # | Step | GPU ms | Gain |
|---|---|---|---|
| 1 | Distortion fixes 1 to 5; surf-zone water colour from photographs | about 0 | large |
| 2 | Foam as grey, lit, soft-edged, three ages | 0.05 | large |
| 3 | New bed: face, terrace, bar with gaps | 0 | large; without it nothing crashes |
| 4 | Swell sets and tracks; strips with bores, no lip | 0.1 to 0.2 | **largest: the sea starts arriving** |
| 5 | Bores drive the swash, in Rust | 0 | large at your feet; also frees the main thread |
| 6 | Overturning lip and splash-up | 0.05 | large near the beach |
| 7 | Light through the lip | 0.03 | medium, large at low sun |
| 8 | Spray and mist | 0.15 to 0.4 | large for the crash |
| 9 | Foam buffer | 0.05 to 0.1 | medium; needed for wakes round legs and boats |

Sound should follow the same tracks: rumble from breaking length, a hit at `t_break + t_f`.

## 10. Risks

| Risk | Guard |
|---|---|
| Rays cross at headlands and rocks; spikes and folded strips | smooth the baked field; end tiles before rocks; fade height to 0 there. Others warn that crests along a shore field need gentle curves ([forum](https://forums.unrealengine.com/t/shore-detection-for-water-surfaces/64505/29), read) |
| All waves look alike | height, type, `t_break` and lip noise differ per wave and per column; sets and tide on top |
| Lip against the scene: the composite assumes one water height a pixel | the strips must write real depth; test people behind, under and in the lip |
| "Under water" test wrong inside the tube | use `in_tube` |
| Bed change moves people, boats and props standing in shallow water | re-check placements; a 0.11 face is chest deep at 11 m |
| Bores catching each other | the merge rule in 7.2 |
| Labadi may not have this profile | everything is per tile; one survey or drone photo set changes it |

## 11. Rejected (besides depth-faded FFT or Gerstner waves alone, which is what we have and cannot break)

1. **A live 2D simulation for the whole surf** (shallow water or Boussinesq, as in Celeris). It is a height field, so it cannot throw a lip; the best
   recent one says it cannot handle breaking. 400 m × 800 m at 0.5 m is 1.3 million cells with several steps a frame. It needs time to settle, drifts
   between machines, and physics would have to read it back from the GPU. We keep the idea only for the swash.
2. **Baked fluid simulations as wave meshes or flipbooks** (Killzone 3, WWII style). Beautiful for one camera. But the data is tied to one bed,
   repeats visibly on a long beach, weighs tens of megabytes a beach (our estimate), and physics cannot ask it questions. Horizon began there and
   ended with one hand-shaped profile.

## 12. Not verified

- Labadi's slope, bar, sand size, breaker type, surf width and water clarity. No source found.
- Accra wave and tide figures are from abstracts and search extracts; the papers were behind walls or timed out.
- Every cost in sections 7 and 8. Foam lives in 7.6, the throw and steepening times in 7.3.
- How The Last of Us Part II, Red Dead Redemption 2, GTA V and VI and the games in the last row of section 4 make their surf.
- KeraFlow's claims. Crest 5's paid shallow-water package: its manual was not reached.
- The full papers of Dally 1985, Longuet-Higgins 1982, Tissier 2011, Horvath 2015, Callaghan 2012 and Peachey 1986.
