# Sea and shore, part 3: what touches the sand and the water

Research, 22 Dec 2026. Nothing in the game was changed and nothing was benchmarked. Every cost below that has no source is an **estimate** and is marked so.

How to read the marks: **[C]** the makers said it, or the paper was read. **[X]** taken from an abstract or a search extract; the full text was not opened. **[O]** seen by players or the press only. **[U]** unverified. **[ours]** a value chosen here, to be tuned by eye.

## 1. The short answer

1. **Nothing in the game tells anybody "a foot has just landed here".** The data exists in three workers, and none of them sends it out. That is the first thing to build.
2. **One stream of small events** ("disturbances") feeds everything: prints, ruts, ripples, splashes, drips, sound.
3. **One sand window** on the WebGL2 side: a scrolling texture round the camera. Prints are stamped into it. It is one array texture, so it costs the terrain one texture unit.
4. **One water window** on the WebGPU side, where the sea is drawn: a small wave simulation round the camera.
5. **They meet at the waterline because both are driven by the same numbers**: the swash simulation already runs on the CPU, so the moving edge of the water is known there, every frame, with no read-back. The two GPU devices share no texture and do not need to.
6. **Splashes** are stateless GPU drops plus a sheet for the big ones, sized by speed, mass and width.
7. Low gets prints and rings as plain quads. Medium gets a small sand window and ring quads. High and Ultra get both windows.

## 2. What the game has today

### 2.1 What already presses or marks the ground

| What | Where | What it does | What it lacks |
|---|---|---|---|
| Grass press | `src/render/grassPress.ts:28-40`, `Quality.grassPress` 0/0/64/128 | One-byte map round the camera, 25 cm texels. Street vehicles are drawn into it as boxes straight from the simulation's snapshot texture; 16 game vehicles and 256 stands more | Vehicles only. No feet. Forgets each frame |
| Grass wear | `src/render/grassWear.ts`, `wasm/accra-ground/src/wear.rs` | One-byte map, 64 m, kept in wasm and stamped with tyre segments; laid again from the kept segments as it moves (2,000 segments, 158 us) | Read by grass blades only |
| Tyre marks | `src/game/tyres.ts:60-125, 230-420`, `Quality.tyreMarks` 512 to 4,096 | Game vehicles' marks as strips, with a painted "pressed" section, fading in 2 to 6 minutes | No real depth. No water. The simulated quads leave none |
| Leaf wakes | `src/workers/leaves.worker.ts:31-36`, `wasm/accra-leaves` | A worker reads the vehicles and blows leaves | A good model for a separate effects worker |
| Beach sand | `src/render/terrain.ts:2149-2209` | Damp band, wet band, trampled dimples (`trod`, 2157) and quad ruts (`trk`, 2170), all painted by formula | **Fixed.** Nobody makes them; the wet band does not follow the water |
| Ground windows | `src/render/turfMap.ts:1-22` | A map round the camera kept in spare rows of the ground class texture, because the terrain has no free sampler | Whole numbers only; four reads to smooth it |

The terrain's fragment shader uses **14 of 16 units on Low and Medium and 16 of 16 on High and Ultra** (`terrain.ts:1402-1407`).

### 2.2 Who knows where feet, hooves, wheels and bodies are

| Who | Thread, rate | What is known | What is missing |
|---|---|---|---|
| Player and game characters (up to 8) | `game.worker.ts:27`, 120 Hz, `wasm/accra-phys` | `foot_at[k]` goes from `None` to a place the moment a foot plants (`character.rs:209, 1015-1017`). Bone rows are in the snapshot | The plant is never sent out |
| Game vehicles (up to 16) | same | Wheel contact point and normal exist inside `vehicle.rs` (about 132-144, 690-707). The snapshot has axle heights and skids (`layout.rs:63-65`) | The contact point and wheel load are not in the snapshot. `surface.rs` knows "soft", not "sand" |
| Ragdolls, loose boxes and balls (up to 128) | same | Place, turn, size each step | No water at all: see 2.3 |
| Street and beach people (60 / 150 / 320 / 500) | sim worker, **20 Hz** (`accra-sim/src/lib.rs:35`) | Place, heading, clip, phase (`ped.rs:617-631`) | **No foot positions on the CPU.** The feet exist only in the vertex shader. But `accra-rig/src/clips.rs:22, 109` (`contacts_of`) already finds, for every clip, which foot is down from which frame to which |
| Animals and ridden horses (12 / 24 / 48 / 80) | `wasm/accra-animals`, once a frame | **Exact place and moment of every hoof and paw**: `pose.rs:62`, where `f.up` becomes false and `f.at = goal` | Not sent out |
| Beach quads (2 / 4 / 6 / 8) | sim worker, 20 Hz (`rides.rs`) | Place, heading, speed along a path | No wheels, no ruts |
| Canoes and buoys | place worker, a few times a second (`src/gen/place/buoy.ts`) | Heave, pitch and roll from five points of the sea | No ring, no foam, not a physics body |

### 2.3 Who goes into the water, and what the water can answer

- Beach people have wander points at heights of 0.02, 0.28, 0.5 and 0.78 m (`pipeline/accra_pipeline/beach.py:995-1040`). So they stand **ankle deep at most**. Nobody wades or swims.
- Nine horses and the quads go along the sand, clear of the sea.
- The player can walk or drive in, down the sea bed. **The physics has no water**: no drag, no float, no swim, no "I am in water" flag (a search of `wasm/accra-phys/src` finds none).
- `sampleWaveHeight` and `sampleWaveLevel` (`vendor/chain.js:282, 260`) give the open sea's height in JavaScript. `levelAt` (`scenes.ts:93, 149`) gives an inland water level. Only the camera and the floating boats use them.
- **The swash is a CPU simulation** (`vendor/chain.js`): 160 columns over 160 m of shore, 64 nodes each. The last node is the waterline (`chain.js:12, 184`). It runs on the **main thread** (`host.ts:560`), within 200 m of the shore, at about 1 ms a frame, with up to 1 ms more on the GPU (`docs/worklog/water-session.md:157-159`).
- The sea already has a foam map that follows the camera: 512 texels over 160 m, so 31 cm each (`vendor/ocean.js:31`, `foam.js`). Right for breakers, too coarse for legs. The film has its own (`shaders/filmfoam.wgsl`).
- On Low and Medium the sea is a flat plane (`ocean: 0`, `quality.ts:1697, 1716`).

### 2.4 Code that can be used again

| Piece | Use |
|---|---|
| `src/render/fountain/vendor/fountain/pool.ts` | Wave equation in two swapped textures with walls, foam and curvature. The model for the water window |
| `.../fountain/drops.ts` | Drops worked out from a seed and the clock: no state, no CPU. The model for the splash drops |
| `.../river/water.ts:660-690` | Foam and pile-up round rocks. The model for the ring round a leg |
| `.../river/boil.ts`, `river/fluid.ts` | Not for us: the first reads back from the GPU, the second is a full 3D fluid |
| `src/human/wet.ts:34, 73-96` | Adam's wetness: takes the water's height on the body, soaks below it, dries by surface. The game never gives it a water height |
| `src/human/dirt.ts` | Adam's dirt, which has `sand` |

### 2.5 Rain and sound

- Rain is streaks in a box plus one number, `uWet` (`weather.ts:119`, `materials.ts:42-63`). **No rings on the sea, no splashes on the ground, no calming of the waves.** Painted puddles have a noise ripple only.
- Sound has 17 one-shot kinds (`wasm/accra-audio/src/layout.rs:60-88`). **No footstep, splash, wade or drip.**

## 3. How others do it

### 3.1 Ground that takes prints

| Game or paper | Method | Numbers | Mark |
|---|---|---|---|
| Batman: Arkham Origins | Actors drawn **from below** into a height map; blurred; refilled a little each frame. Relief mapping on consoles, tessellation on PC | Up to 512 texels a surface; under 1 ms on the old consoles; 2 to 4 MB | [C] [slides](https://www.slideshare.net/colinbb/gdc2014-deformable-snow-rendering-in-batman-arkham-origins) |
| Company of Heroes 2 | Moving objects drawn from above into a track map, additive. Bumps on DX10, tessellation on DX11. A second map picks mud under the snow | They warn that footprints need many texels per metre | [C] [slides](https://www.slideshare.net/proyZ/daniel-barrero-coh2renderingtech) |
| Rise of the Tomb Raider | Deformation kept apart from the snow mesh; compute plus tessellation | None in what was read | [C] [abstract](https://history.siggraph.org/wp-content/uploads/2022/10/2015-Talks-Michels_Labs-R_D-Rendering-Techniques-in-Rise-of-the-Tomb-Raider.pdf) |
| God of War (2018) | Parallax in the pixel shader, with visible faults | | [C] [80.lv](https://80.lv/articles/santa-monica-s-senior-programmer-on-how-god-of-war-ragnar-k-s-snow-system-was-made) |
| God of War Ragnarök | Capsules carve a height map every frame; only the chunks in the changed area are tessellated; debris meshes on top. The same system does deep sand | As fast as the old one or faster, on PS4 | [C] same page |
| Ghost of Yōtei | Particles and geometry drawn into a displacement buffer; GPU particles can read it | | [C] [post](https://blog.playstation.com/?p=411201) |
| Spintires: MudRunner | Mud as a height field: 128 x 128 for each 16 m block (12.5 cm). The CPU makes primitives from the wheels, the GPU draws them in. Fine tracks are separate strips with parallax | Only blocks near the truck are live | [C] [article](https://www.gamedeveloper.com/programming/mud-and-water-of-spintires-mudrunner) |
| Horizon (Frozen Wilds, Remastered) | Snow, later sand | Method not published | [C] that it exists, [U] how. [post](https://blog.playstation.com/2024/10/17/horizon-zero-dawn-remastered-a-deep-dive-into-its-enhancements/) |
| Death Stranding 2 | Clear prints in sand, said to come from Horizon's system | | [O] [forum copy of a review](https://www.neogaf.com/threads/death-stranding-2-on-the-beach-ps5-ps5-pro-digital-foundry-tech-review.1685625/post-270557851) |
| Red Dead Redemption 2 | Trails that last | No technical source found | [O] [press](https://gamingbolt.com/15-tiny-but-amazing-red-dead-redemption-2-details-you-need-to-see/12) |
| Assassin's Creed III ([press](https://geeks3d.com/20121123/assassins-creed-iii-pc-technology-video)), The Last of Us Part II ([credit](https://joakimstigsson.artstation.com/projects/18neO2)), GTA VI, Forza Horizon, Far Cry, Ghost of Tsushima, Uncharted 4 | Snow prints in the first two | Nothing found that says how | [U] |

**What the papers give us**

- **Sumner, O'Brien and Hodgins 1999** [C] ([paper](https://arxiv.org/pdf/2302.08683)): columns of sand; what a foot pushes away is partly packed down and partly moved to a rim, then slopes slide to a set angle. Their sand: inner slope 0.8 rad (46 degrees), outer slope 0.436 rad (25 degrees), 0.3 of the volume moved out. Mud 0.41, snow 0. Grid 1 cm. They show the same print at 20, 10, 5 and 2.5 mm: the overall shape stays, only the edge sharpens. Sand falling off a lifted foot follows an exponential.
- **Alvarado and others 2022** [C] ([paper](https://www.frontiersin.org/articles/10.3389/frvir.2022.801856/full)): depth from the foot's force and the ground's stiffness. Dry sand 1.5 to 3 MPa, contact time 0.15 s, mud 0.5 to 0.75 MPa.
- **Grant and others 2024** [C] ([paper](https://researchonline.ljmu.ac.uk/24141/8/Human%20walking%20biomechanics%20on%20sand%20substrates%20of%20varying%20foot%20sinking%20depth.pdf)): 21 people walking on real sand. Heel and big toe sink 2.1 and 3.4 cm in wet building sand, 2.7 and 4.3 cm in dry building sand, 4.1 and 5.2 cm in play sand. So **the toes go deeper than the heel, by 1 to 1.5 cm**, and dry fine sand takes about twice what wet sand takes.
- **D'Août and others 2010** [X] ([listing](https://peeref.com/works/6613931)): heel depth follows the peak pressure; further forward, how long the pressure lasts counts too.
- **Damp sand holds an edge**: strongest at about 1% water by volume; under about 0.2% no bridges form between grains [C] ([Pakpour 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3412320)). So dry prints slump and damp prints are crisp.
- **Wet sand goes pale round a foot**: pressed grains spread apart and pull the water down [C] ([Kabla and Senden 2009](https://kalab.emma.cam.ac.uk/publications/Kabla2009.html)). When the foot lifts, it looks wet again ([DoITPoMS](https://doitpoms.ac.uk/tlplib/granular_materials/wet_sand.php), [X]).
- **Wheels**: Bekker's rule, pressure = (kc / b + kphi) z^n; n from 1 to 1.53 in one study [X] ([thesis](https://dspace.ncl.ac.uk/jspui/bitstream/10443/714/1/oliveira-peca82.pdf)). The usual dry sand values (n 1.1, kphi 1,528) are from memory and **[U]**, but they give 4.9 cm for a bare foot at 55 kPa, close to Grant's measured play sand.
- Onoue and Nishita 2003 [X] ([listing](https://www.sciweavers.org/node/142193)) and Li and Moshell 1993 (through Sumner) were not read. Barrett and others was not found.

### 3.2 Water that answers

| Game, engine or paper | Method | Numbers | Mark |
|---|---|---|---|
| ToyShop, 2006 | Drops drawn as points into a wave texture; two steps a frame; normals from the result. One tile for the whole world. The authors note that drawing objects into it gives wakes | 256 x 256 | [C] [chapter](https://advances.realtimerendering.com/s2006/Chapter3-Artist-Directable_Real-Time_Rain_Rendering_in_City_Environments.pdf) |
| Tessendorf's iWave, 2004 | Wave equation with a 13 x 13 kernel, so long waves outrun short ones; a mask for obstacles; the mask's edge as the source makes a V wake | 128 x 128 above 30 fps on a 1 GHz CPU | [C] [chapter](https://jtessen.people.clemson.edu/reports/papers_files/Interactive_Water_Surfaces.pdf) |
| Chentanez and Müller 2010 | Shallow water grid that follows the player; bodies push water by the volume they sweep; spray where a body's skin crosses the surface fast enough | 128² grid step 0.75 ms on a GTX 480; bodies 2 to 3 ms, on the CPU | [C] [paper](https://matthias-research.github.io/pages/publications/hfFluid.pdf) |
| Crest | Wave simulation over FFT waves; bodies as spheres; fades in the shallows; foam where pinched | 60 Hz, Courant number 0.7, damping 0.05 | [C] [docs](https://crest.readthedocs.io/en/4.20.1/user/waves.html) |
| Sea of Thieves | Foam where things cut the surface, found by **comparing depths in a window round the camera**, then blurred and fed back. Also at feet in streams | | [C] [abstract](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf) |
| Planet Coaster 2 | Compute shader; guests write their displacement and speed into the grid; foam carried by the flow. **Beach waves run on the CPU with SIMD**, because guests react to them | 1 m cells for the CPU part | [C] [article](https://gamedeveloper.com/programming/deep-dive-crafting-detailed-and-dynamic-water-in-planet-coaster-2) |
| MudRunner | Two 8-bit textures; wheels drawn in; foam, height and mud spread to the neighbours | About 14,000 small drops in one shot | [C] article above |
| Wave particles, 2007, and Uncharted 3 | Rings carried by points; never unstable. Uncharted 3 uses them in tiles; ripples from people are not described | One boat at about 170 fps in 2007 | [C] [page](http://www.cemyuksel.com/research/waveparticles/), [slides](https://www.slideshare.net/slideshow/water-technologyofunchartedgdc2012/12977478) |
| The Last of Us Part II | A talk on "edge ripples" and beach waves | Not described on the open page | [C] that it exists, [U] how. [page](https://www.gdcvault.com/play/1027072/) |
| Horizon Forbidden West | Baked breaking waves. They say surface foam on the beach and round bodies is what they would improve | Interaction left out of the talk | [C] [slides](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Water-Malan.pdf) |
| Atlas | A GDC talk on wakes and explosions in the sea | File too large to open here | [U] [slides](https://gpuopen.com/gdc-presentations/2019/gdc-2019-agtd6-interactive-water-simulation-in-atlas.pdf) |
| GTA V ([frame study](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/), silent on ripples), Far Cry 5, RDR2, Crysis, Hitman, Just Cause, Half-Life: Alyx | | No source found on their ripples | [U] |

**Web examples.** Evan Wallace's WebGL water is a 256² float texture: speed += 2 x (mean of 4 neighbours - height), speed x 0.995, and a moving ball adds the volume it leaves and takes the volume it enters [C] ([code](https://raw.githubusercontent.com/evanw/webgl-water/master/water.js)). three.js's WebGPU water is a 128² grid with 100 ducks that read it on the GPU, **with no read-back** [C] ([example](https://threejs.org/examples/webgpu_compute_water.html)).

**Wakes.** A slow boat's wake opens 19.5 degrees each side whatever its speed. Above a hull Froude number of about 0.5 it narrows, to about 7 degrees for the fastest boats [C] ([Rabaud and Moisy](https://ar5iv.labs.arxiv.org/html/1304.2653)).

### 3.3 Splashes, and coming out

- **A wetted smooth ball makes no real splash below a few m/s; a water-repelling one does at much less.** Two glass balls at 5 m/s, one treated: one a tiny plop, one a big splash. Size does not change the threshold [C] ([Duez 2007](https://arxiv.org/abs/cond-mat/0701093)). Clothes, hair, fur and sandy skin are rough, so ours always splash [ours].
- **The cavity closes after t = 4/3 x sqrt(D / g)**, whatever the speed, at a depth of about v / 2g. That is for water-repelling balls of 4 to 10 mm [C] ([paper](https://arxiv.org/html/2509.03928v1)). The jet comes after. For a foot that is 0.13 s, for a body 0.25 s, for a car 0.5 s (we carry the rule far past the sizes tested).
- **The jet's height follows the Froude number first** [C] ([paper](https://arxiv.org/html/2412.16508v2)).
- **Which way drops fly**, from Chentanez and Müller [C]: split the body's speed against the water into the part along its skin's normal and the part along the skin; the drop gets 0.86 of the first, 0.10 to 0.23 of the second, and 0.17 to 0.61 of the whole speed mirrored upward. The number of drops grows with speed above a threshold.
- **Coming out**: The Last of Us Part II draws dripping water as GPU particles joined into ribbons, with the falling drops as a separate effect; drops cling and then let go [C] ([report, Japanese](https://www.4gamer.net/games/364/G036471/20210722007/)). Far Cry 6 gives characters and vehicles a local wetness for being under water, on top of the rain's [C] ([article](https://www.ubisoft.com/en-us/company/how-we-make-games/technologies/articles/simulating-tropical-weather-in-far-cry-6)).

### 3.4 Rain

- **Lagarde** [C] ([post](https://seblagarde.wordpress.com/2013/01/03/water-drop-2b-dynamic-rain-and-its-effects/)): one 256² ripple normal tile a frame for the whole world, four layers, one more switched on for each quarter of the rain. 0.14 to 0.15 ms on the old consoles. Mip maps made the ripples vanish.
- ToyShop used 5,000 to 8,000 splash particles from one filmed milk drop, flipped and scaled at random [C].
- **How many drops land** (worked out here from the [Marshall-Palmer](https://en.wikipedia.org/wiki/Raindrop_size_distribution) spread and a standard fall speed): 5 mm/h: about 740 drops over 1 mm on each m² a second, 60 of them over 2 mm. 25 mm/h: 2,500 and 430. 50 mm/h: 4,000 and 890. Far too many for events. **Rain is drawn by formula, never simulated drop by drop.**
- **Rain calms short waves**, and more rain does not calm them much more: the same at 108 and 141 mm/h, above a weak threshold near 30 mm/h [C] ([Peirson 2013](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/abs/raininduced-attenuation-of-deepwater-waves/F5FD5A69D7DEA3C9845C5A266CCD5309)). Older tests disagree with it on strength.
- **Pits in dry sand**: width = 1.74 (rho g)^-0.17 D^0.32 E^0.17, depth one fifth of the width [C] ([Zhao 2015](https://arxiv.org/pdf/1407.7420)). A 2 mm drop makes a pit 10 mm wide and 2 mm deep, a 4 mm drop one of 20 mm. Too small for the window: it is a grain of the sand, not a print.

### 3.5 The swash over a print

- **A single swash usually moves little sand.** Most events on one sandy beach moved under 50 kg per metre of shore, the mean about 1 kg [X] ([Blenkinsopp 2011](https://researchportal.bath.ac.uk/en/publications/swash-zone-sediment-fluxes-field-observations/)). Some change the bed by 1 to 2 cm at once [X] ([Bath](https://researchportal.bath.ac.uk/en/publications/bed-level-change-over-individual-swash-cycles-on-sand-and-gravel-/)).
- **No study was found that counts the waves it takes to wipe a print.** By those numbers a 3 cm print should survive the first wave, softened, and go in two to five. **[ours]**: rims go first, then the toes, then a shallow oval that holds water, then nothing. Check it against a film of a beach before fixing it.
- The backwash lasts longer than the uprush [X] ([Hughes and Baldock 2004](https://data-ww3.ifremer.fr/BIB/Hugues_Baldock_JGR2004.pdf)), so the wiping is mostly seaward.

### 3.6 Vehicles and horses

- Wheels in shallow water: MudRunner spawns drops from wheel speed and depth by script, in chunks of 16 [C]. No measured source was found for quad spray or for a horse in the surf **[U]**.
- No measured hoof print depths in sand were found **[U]**. By Bekker's rule a walking horse (about 190 kPa) would sink 15 cm, which is too much; cap it at 7 cm dry, 4 cm damp, 2.5 cm wet [ours].

## 4. The recommendation

```
 accra-phys 120 Hz   accra-animals 1/frame   accra-sim 20 Hz
   feet, wheels,        hooves, paws           crowd's feet,
   bodies, boxes                               quads' wheels
        \                    |                     /
         +------- three rings of 32-byte events --+
                             |
                  shore worker (Rust: wasm/accra-shore)
                  1 steps the swash (ported from chain.js)
                  2 sorts each event: dry, damp, wet, film, water
                  3 sizes prints and splashes, keeps the prints
                  4 writes one small frame packet
                   /                          \
        WebGL2: sand window,            WebGPU: water window,
        splash drops, sound             the sea, the film
```

### 4.1 The event

```rust
#[repr(C)]                 // 32 bytes; one ring of 1,024 per writer (32 kB), one writer, one reader, no locks
struct Disturb {
  x: f32, z: f32,          // from the shared origin
  y: f32,                  // the sole's or the wheel's lowest point
  t: f32,                  // when (a 20 Hz writer sends plants ahead of time, with their moment)
  dir: f32,                // heading; for a wheel, the last contact is (x - len sin dir, z - len cos dir)
  kind: u32,               // 8 bits kind, 8 bits size, 8 bits flags (left, sliding, running), 8 bits owner
  press_or_v: f32,         // ground: pressure (kPa). Water: speed against the water (m/s)
  mass_or_len: f32,        // ground: slide or roll length (m). Water: the mass that counts (kg)
}
```

| Writer | What is added |
|---|---|
| `accra-phys` character | At `character.rs:1017`, when `foot_at[k]` was `None`: send the plant. While down and moving over 2 cm: send a slide |
| `accra-phys` vehicle | Contact point and load, one segment a wheel per 4 cm rolled |
| `accra-phys` bodies | A water test on each body part: bottom below the level by 2 cm, and it was not before: **in**. The other way: **out** |
| `accra-animals` | At `pose.rs:62`: send the hoof or paw |
| `accra-sim` people | A small table made once from `contacts_of`: for each clip, foot, from frame, and where the ankle is from the body's root. When the phase passes `from`: place = body + turn x (offset x stride). About 10 kB for all clips [estimate] |
| `accra-sim` quads | Four wheels from the axle and track; one segment each per step |

People within 20 m walking at two steps a second give one or two events a frame. A trotting horse gives six a second. This is small. **The caps are for crowds and crashes, not for the usual day.**

### 4.2 The one function both sides use

```
water_at(x, z, t) -> (level, film_thickness, speed)      // Rust, in accra-shore, shared with accra-phys
  s   = metres landward of the still shoreline           // the coast field the host already has
  tip = tips[column(x, z)]                                // the swash's last node
  s < junction : level = sum of the wave layers (sampleWaveLevel, ported)
  s < tip      : the film: thickness and speed between the chain's nodes
  else         : dry; damp if s < high_water[column], which falls back slowly
```

**This is how the two windows meet.** The worker steps the swash, then sorts every event with the same tips. The page sends those tips to both devices in the same frame. The sand is wiped exactly where the sea is drawn. A foot in a film under 15 cm goes to both: a ring on the water and a print under it.

**Condition.** If the shore report (part 2) moves the swash to a GPU shallow water simulation, the tips are no longer on the CPU and this breaks. Then a coarse CPU swash must stay as the game's truth, as Planet Coaster 2 does for its beaches, and the GPU one must follow it.

### 4.3 The sand window (WebGL2)

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Layers | none: 64 quads | 1 x 512² | 2 x 1024² | 3 x 1024² |
| Texel and size | | 4 cm, 20 m | 1 cm, 10 m; 4 cm, 41 m | 1 cm, 10 m; 2.5 cm, 26 m; 6 cm, 61 m |
| Memory (RGBA16F) | 0 | 2 MB | 17 MB | 25 MB |
| Relief in the shader | none | normal only | parallax, 8 steps, to 8 m | parallax, 14 steps, to 14 m |

Why 1 cm: at 5 m from the eye a 1080p pixel covers about 5 mm of sand. Sumner's grid was 1 cm too.

**Channels**: R depth (m), G rim (m), B turned sand (0..1), A wetness (0..1). Half floats, because an 8-bit value multiplied by 0.999 never falls. Drawing into them needs `EXT_color_buffer_float` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float)); blending them without a further extension is expected but **[U]**: test it on each target first.

**One texture, never swapped.** Everything is done by blending into it. Scrolling is by wrapping: as the camera moves, only the strip that came in is cleared and stamped again from the kept prints.

1. **Stamp.** One instanced quad a print. The shape comes from a small atlas: bare foot, sandal, shoe, hoof, dog paw, cloven foot, quad tyre, car tyre. **Bake the atlas from the game's own feet and wheels seen from below**, once, in the pipeline: Adam's foot and shoes, the animals' hooves. No person is re-made. Red is the pit, green the rim.

```
depth   = cap(kind, wet) limited: (press / 1528)^(1/1.1)         // dry; x 0.65 damp; x 0.35 firm wet    [ours]
profile = heel 0.78, toes 1.0                                    // Grant 2024
rim     = 0.3 * area * depth / (outline * 0.03)                  // 0.3 from Sumner; about 1.3 cm for a foot
slump   = atlas mip: 2.2 dry, 1.0 damp-edge, 0 damp              // the dry print's collapse, for free
blend   : RGB new over old inside the shape's mask (the last print wins); A untouched
```

2. **The swash draws itself in.** A ribbon of 160 columns x 8 cells, from the still shoreline to the tips. Two draws: multiply RGB by the factors below; then set A to 1 with MAX.

```
k  = exp(-dt * max(|u|, 0.2) / 2.5)      // depth: about a third left after 3 s at 1 m/s     [ours]
kG = k^3                                 // rims go first
kB = k^4                                 // turned sand goes at once
```

3. **Drying**, in slices, one eighth of the window a frame: A falls with a time of 90 s in the wet band and 6 minutes above it; B in 3 s where wet and 60 s where dry; depth and rim in 15 minutes where dry [ours].

**What the terrain does with it**

```
R, G, B, A = window(xz), blended between layers, gone at the last one's edge
height = G - R;  normal from two more reads;  parallax marches on height, near only
colour: x 0.62 as A goes 0 -> 0.6 (damp);  B paler where A > 0.8 (the dry halo), darker where not (damp sand turned up)
rough : dry 0.96, damp 0.8, A > 0.9 : 0.15
pool  = smoothstep(0.006, 0.015, R) * smoothstep(0.75, 0.95, A)   // water standing in the print
        flat normal, roughness 0.05, a little foam where A > 0.97
```

- The pool needs nothing extra: A falls from 1 to 0.75 in 26 s, so prints near the water shine, then drain.
- Inside the window the painted dimples, the painted ruts and the fixed wet band (`terrain.ts:2149-2190`) are switched off. Outside it they stay, and fade in by the generic fade.
- **The feet must sink too**, or people stand on top of their prints: subtract the depth from `foot_g` for the player and from the `ground` function for animals. For the crowd, lower the body by 2 cm on dry sand.

**The texture unit.** The array takes one. On High and Ultra there is none. Give the tiles in the beach band their own build of the terrain program without the inland water frame (`uWaterTex`), which they do not use. A second terrain material exists already (`terrain.ts:396-401`). A tile with both beach and lagoon keeps the old program. If that fails, the spare rows of the class texture are the way out, at four reads a sample.

### 4.4 The water window (WebGPU, WGSL compute)

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Window | none: 16 ring quads | none: 48 ring quads | 256² at 10 cm: 26 m | 512² at 6.25 cm: 32 m |
| Bodies in it | | | 64 | 128 |
| Memory | | | 1.5 MB | 6 MB |

It runs where the sea is drawn, so the result is never copied. Two `rgba16float` textures, swapped: height, speed, foam, spare. A fixed step of 1/120 s: one a frame at 120 fps, two at 60.

```
h   = depth of water here: the bed below the sea's level, or the film's thickness (chain texture)
c2  = 9.81 * clamp(h, 0, 0.25)                       // at most 1.57 m/s: the speed of a 1.6 m ripple
flux= sum over 4 neighbours of 0.5 * (c2 + c2_n) * (eta_n - eta)
v   = (v + dt * flux / dx^2) * exp(-dt / tau)        // tau 1.5 s deep, 0.25 s in the film; 8 cells of sponge at the edge
eta = clamp(eta + dt * v, -0.5 h, 0.25);   h < 1 cm : eta = v = 0
foam= max(foam * exp(-dt / tauF), born)              // tauF 1.2 s deep, 4 s in the film; moved by the film's speed
born= edge ring * smoothstep(0.4, 1.5, speed against the water) + smoothstep(0.8, 2.0, |v|)
```

Stable while c x dt / dx is under 0.7: here 0.13 on High and 0.21 on Ultra. So the clamp could be raised later.

**Bodies** are drawn into a small impulse texture first (one additive quad each), as `pool.ts` does. For a leg, wheel or hull with volume V under water, moved from p0 to p1:

```
eta += V * (W(x - p1) - W(x - p0))      // W: a soft blob whose sum is 1/cell area, radius max(r, 1.5 cells)
in   : + V  (a ring runs out);   out : - V  (a hollow closes)
```

This rises in front, falls behind and adds no water. It is the rule of Chentanez and Müller for round things. (Wallace's ball does the same with the other sign: the water drops where the ball goes in.)

**Wakes come out by themselves.** A wader at 1 m/s is slower than the ripples: rings run ahead, no V. A horse at 3.5 m/s: a V of 27 degrees each side. A quad at 8 m/s: 11 degrees. Real ones are narrower still (about 5 and 6 by Rabaud and Moisy). Good enough for metres of shallow water. **A canoe's or ship's long wake does not fit in 26 m**: a strip behind the hull, by formula, later.

**In the sea's shader**: `ribbonVertex` (596) and `vs_grid` (523) add the height; `surfaceNormal` (719) adds the slope; in `fsMain` the foam joins the sea's own (`foamRaw`, line 917), so it is broken up by the same plates and looks like the same foam. The binding goes in group 1 next to the film's foam. Inland pools and rivers can use the same window with `levelAt` as the level.

**Not iWave's kernel.** It gives truer rings in deep water, but costs 169 reads a cell where this costs 5. In the film the plain equation is the right one.

### 4.5 Splashes

How the drops, the crown and the web are drawn is in [05](05-references-and-boats.md), section 3.

```
E = 0.5 m v^2;  D = width at the surface;  h = water depth there
drops   n  = min(10 * sqrt(E), cap)                                [ours]
velocity   = Chentanez and Müller's rule (3.3)
crown      : radius D/2 + sqrt(D v t), height up to v^2 / 4g, at most 2.5 D;  a sheet mesh if E > 60 J     [ours]
cavity     : eta -= min(v / 2g, h) under D, the same volume put in a ring outside
jet        : at t = 4/3 sqrt(D / g), only if h > D;  height 0.35 v^2 / 2g, at most 2.5 D                    [ours]
in the film (h < 5 cm): no crown, no jet; a low fan along the way the foot goes
```

| What | E | Drops | What is seen |
|---|---|---|---|
| Foot, walking | 1 J | 11 | a flick and a ring |
| Foot, running | 13 J | 35 | a fan ahead |
| Horse's hoof, trot | 27 J | 52 | a burst to the knee |
| Coconut from 12 m | 176 J | 133 | crown, then a jet |
| Person falling 1 m | 730 J | 270 | a big sheet, foam patch 2 m wide |
| Car from 2 m | 28 kJ | cap | all of it |

- Drops are stateless, as in `drops.ts`: start, speed, birth time, seed. They are drawn after the sea is laid over the scene, as the river's plume is.
- When a drop's time is up it is gone; 1 in 8 leaves a dark spot (A = 0.6) in the sand window.
- **Wheel spray**: 40 x speed x depth drops per metre of tyre width a second, thrown back along the tread, plus two bow curls from the front wheels above 3 m/s [ours].
- **The exact constants need a slow-motion film beside them.** The physics gives the order and the timing, not the look.

### 4.6 Coming out

| Phase | How |
|---|---|
| Sheet, first 0.4 s | 4 to 8 stretched ribbons from the lowest edges, by E of the way out |
| Drips | rate = r0 exp(-t / T): T 8 s for skin, 25 s for clothes and fur, 5 s for paint [ours]; Sumner's law for sand falling off a foot has the same form |
| Each drip | a drop, a tiny ring if over water, a dark spot if over sand |
| Wet body | the highest water line on the body, then drying |

**Whose wetness.** The player: give Adam's `wet.ts` the `water` it already asks for. The crowd: one byte per person (the line's height) in the snapshot, but **the shading must come from Adam**, so Adam needs an instanced form of its wetness. That is work in Adam, not in the game. Animals and vehicles: one byte each, and the same darkening as `wetPatch` below the line.

**Physics.** `water_at` also gives the player and the boxes their float and drag: up = 1,000 x 9.81 x volume under water, drag = half x 1,000 x C x area x v² (as in Chentanez and Müller). A player deeper than 1.2 m needs a swimming state. That is a task of its own.

### 4.7 Rain

- **Sea, film, inland water** (WGSL): one 256² ripple tile a frame, made as Lagarde does, read through the anti-tiling sampler. Rings over 2 mm drops at 25 mm/h: about 200 alive on each m² if each lives half a second, so four layers of 14 cm cells. Cells fade by their size on screen, not by mips.
- **Short waves**: the ripple texture's strength x (1 - 0.5 x min(R / 30, 1)) [ours; the levelling-off is Peirson's].
- **Terrain** has no unit for the tile: the same rings by formula, only where the puddle mask or A > 0.9 is above zero.
- **Dry sand**: one number, "pitted", rises over the first minute of rain. It swaps the finest sand normal for a pitted one, and falls as people trample it or as the sand dries.
- **Splashes on the ground**: stateless quads within 12 m, 0 / 150 / 400 / 900.
- `uWet` drives the window's A up everywhere at once.

### 4.8 Sound

| New kind | When | Strength |
|---|---|---|
| `SH_STEP_DRY`, `_DAMP`, `_FILM`, `_WADE` | each plant, by the event's class | pressure or depth |
| `SH_SPLASH` | in, E over 3 J | log E picks small, middle or big |
| `SH_JET` | at the jet's time | E |
| `SH_DRIP` | first 10 s out | rate |
| `SH_WHEEL_WATER` | loop, wheel in the film | speed x depth |

The events are those already made. Sounds go out nearest first under `Quality.sfxVoices`. Recordings are needed.

### 4.9 How long prints stay

- The worker keeps prints in a ring: 64 / 1,024 / 4,096 / 8,192, at 32 bytes (256 kB at most). It ages and wipes them by the same rules, so a strip that comes back is stamped as it would be now.
- 4,096 prints is about **two minutes of 20 people walking**. So the oldest are not lost: they are added to a "trampled" byte map (256², 50 cm, 128 m) which says how thick the old dimples are. It fades in 20 minutes.
- At load the map is filled from the beaches' own paths, so the sand is never clean where people have been.
- Nothing is saved between runs.

### 4.10 Caps and cost

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Events taken a frame | 8 | 24 | 64 | 128 |
| Crowd that prints, within | player only | 10 m | 20 m | 30 m |
| Drops alive | 128 | 400 | 1,500 | 4,000 |
| Crown sheets | 0 | 2 | 6 | 12 |
| Bodies dripping | 0 | 2 | 8 | 20 |
| **GPU, all of it, eye on the sand [estimate]** | 0.05 ms | 0.2 ms | **0.45 to 0.8 ms** | 0.8 to 1.4 ms |
| **Main thread [estimate]** | 0.02 ms | 0.04 ms | 0.05 ms | 0.08 ms |

Where High's share goes [estimate]: terrain reads and parallax 0.2 to 0.35, sea reads 0.05 to 0.1, water step 0.03 to 0.06, stamps, ribbon and drying 0.1, drops at their worst 0.05 to 0.2.

**High has no room.** The sea already adds 2.6 ms to a frame on the beach (`docs/worklog/water-session.md:30`), and High misses its 7 ms gate today, so its allowance is zero without a saving (`perf-gate/references/budgets.md`). What pays:

1. **The swash in Rust in the worker** takes about 1 ms off the main thread. It is the plainest port on this beach, and the events need it there anyway. But it is CPU time: it does not pay for GPU time.
2. **On the GPU**: the painted dimples, ruts and wrack noise go inside the window, and the beach program loses a read. How much is not known. **Measure this first.** If it does not cover the cost, cut parallax to 4 steps within 5 m, then the far layer.

New `Quality` fields: `shoreSand`, `shoreRelief`, `shorePrints`, `shoreWater`, `shoreSplash`, `shoreRain`. All zero costs nothing: no worker, no textures, the old terrain program. Away from a beach the same.

## 5. What was turned down

| Way | Why not |
|---|---|
| **Drawing every body from below into a depth map** (Batman, Company of Heroes 2) | It needs no events, and any shape prints. But every person, horse and car near the camera is drawn once more, skinned, each frame. We have up to 500 people. And splashes, sound and wetness would still need the events |
| **Both windows on the CPU in wasm, sent to both GPUs** | One set of numbers for both, and the physics could read it. But High's sand is 17 MB and each change must be sent; the water would be sent twice a frame. Our notes say partial sends of a busy texture are dear on this machine. The small part that must be on the CPU, the swash, stays there |
| Also: a full 3D fluid (`fluid.ts`) | Fixed box, tens of passes, for a splash that lasts a second |
| Also: decals only | Fine on Low. No pools, no crossing prints, no wiping by the wave |

## 6. Order of work

1. Port the swash to Rust; prove it against the JavaScript, number for number; `water_at` beside it.
2. The event rings: player's feet first, then animals, wheels, crowd. A debug view with a dot at each event.
3. The sand window for High, with the player only. Look check at eye level, from 25 m and beside the water.
4. The ribbon that wipes it. Compare with a film of a real swash.
5. The water window: a leg, a wheel, a hoof.
6. Splashes, then coming out, then sound.
7. Rain. Then Medium and Low. Then the crowd.
8. Float and drag for the player and boxes; swimming apart.

## 7. Open, or not verified

- How RDR2, The Last of Us Part II, Death Stranding, Horizon, GTA VI, Forza Horizon, Far Cry 5, Uncharted 4, Crysis, Hitman, Just Cause and Half-Life: Alyx do either half. Talks exist for some; their slides were not open.
- How many waves wipe a print. Hoof print depth. Tyre rut depth of a quad on a beach. Quad spray.
- The dry sand constants in Bekker's rule.
- That half-float targets blend without another extension on all our targets.
- That beach tiles never need the inland water frame (a lagoon lies near one beach).
- **All costs.** Nothing here has been timed.
- Every value marked [ours] is a starting point for the eye.
