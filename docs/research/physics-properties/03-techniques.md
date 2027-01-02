# 03. Techniques, and the numbers each one needs

Read on 27 Dec 2026. A link beside a claim means the page or paper was opened and read. "Unverified" means no source was
opened for it. "Ours" marks a proposal or a sum of our own. Nothing here was timed in this game.

## The short of it

1. **Rapier 0.36 already bends, dents and tears.** It gained ropes, cloth and volumes with plasticity, tearing and cutting on
   24 Sep 2026 ([changelog](https://raw.githubusercontent.com/dimforge/rapier/master/CHANGELOG.md)). The game's physics crate
   is pinned to 0.36.1. Its material fields are the best starting shape for our soft ones.
2. **Two thresholds describe most solids: where it yields and where it breaks.** Close together is brittle, far apart is
   ductile ([O'Brien 2002](https://escholarship.org/content/qt97p2t9vp/qt97p2t9vp.pdf)). No "brittle" switch is needed.
3. **Friction belongs to a pair, not a material.** No combine rule gives both "rubber on wet asphalt" and "steel on ice".
4. **Material sets how long a sound rings; shape and size set its pitch.** That is a rule for choosing recordings.

## 1. Breaking

**Strength and toughness are different numbers.** Strength is resistance to stress; toughness is resistance to a crack
running. Glass and concrete are low in toughness (0.7 to 0.8 and 0.2 to 1.4 MPa·√m) against 50 for a 4340 steel
([Wikipedia table](https://en.wikipedia.org/wiki/Fracture_toughness)). In a brittle material the stored energy is released
into the crack, so it shatters; a ductile one absorbs energy, so it tears
([O'Brien 2002](https://escholarship.org/content/qt97p2t9vp/qt97p2t9vp.pdf)).

For a game (ours): **strength decides whether it breaks, toughness decides into how many pieces.** Energy release per area is
roughly K²/E (textbook relation, unverified): about 8 J/m² for glass, thousands for steel. Use them as ratios, not literally.

| Trigger | What it reads | Good for | Weak at |
|---|---|---|---|
| Impulse or force | the solver's contact force | poles, signs, panes | depends on the step; a resting load can trip it |
| Energy, ½·m·v² (reduced mass) | mass and closing speed before the hit | piece count, sound level | knows nothing of support |
| Stress in bonds | force over bond area | walls, spans, things that sag | needs a support graph and iterations |

Rapier gives the force side ready-made: a contact force event carries the total and largest force, and a `started` flag true
only on the step the threshold is crossed
([docs](https://docs.rs/rapier3d/0.36.1/rapier3d/geometry/struct.ContactForceEvent.html)).

**NVIDIA Blast** is the clearest documented model.

- Support chunks are joined by *bonds* with an area, a normal and a health. A bond at zero health is broken, and islands of
  the graph become new bodies ([introduction](https://docs.omniverse.nvidia.com/kit/docs/blast-sdk/latest/docs/api/introduction.html)).
- Its example material is three numbers: `health` (100), `minDamageThreshold` (0) and `maxDamageThreshold` (1). Capsule
  damage is full inside `minRadius` and falls linearly to zero at `maxRadius`; "impact spread" measures distance along the
  graph instead of through the air. The header says no shipped shader reads that material
  ([header](https://raw.githubusercontent.com/NVIDIA-Omniverse/PhysX/main/blast/include/extensions/shaders/NvBlastExtDamageShaders.h)).
- Its stress solver takes real units: an **elastic limit** (Pa, no damage below) and a **fatal limit** (Pa, breaks at once
  above), each for compression, tension and shear
  ([settings](https://nvidia-omniverse.github.io/PhysX/blast/_build/docs/blast-sdk/latest/struct_nv_1_1_blast_1_1_ext_stress_solver_settings.html)).
  Cost is linear in iterations per frame ([guide](https://docs.omniverse.nvidia.com/kit/docs/blast-sdk/latest/docs/api/extensions/ext_stress.html)).

**Parker and O'Brien 2009** ran corotational tetrahedral finite elements in in-game scenes on Xbox 360, PS3 and PC
([abstract](https://objf.ai/papers/Parker-RTD-2009-08/)). Strain is split into elastic and plastic parts, plastic strain
starts past a threshold and is clamped at a maximum
([student summary](https://rose-hulman.edu/Class/csse/csse451/Research%20paper/2019-summaries/Real-Time%20Deformation%20and%20Fracture%20in%20a%20Game%20Environment.pdf)).
Fine "splinters" of the drawn mesh ride on coarse elements
([class notes](https://pages.graphics.cs.wisc.edu/777-S11/2011/01/23/real-time-deformation-and-fracture-in-a-game-environment)).
The paper was too large for our reader: its toughness values and timings are **unverified**.

**Müller, Chentanez and Kim 2013** keep the object as convex pieces and stamp a designer's fracture pattern at the point of
impact, locally, then find what is no longer supported ([abstract](https://history.siggraph.org/?p=108389)). So the pattern is
art, chosen per material. Timings unverified, for the same reason.

**three-pinata** (the base of the game's wall fracture) advises 10 to 50 fragments, a cheaper 2.5D mode for flat things,
closed meshes, and pre-made pieces kept hidden for instant breaks. It leaves generation limits to the caller and lists no
grain option ([README](https://cdn.jsdelivr.net/npm/@dgreenheck/three-pinata@2.0.1/README.md)).

**Take:** strength, toughness, a pattern name, a piece-size range, a damage radius. Bonds only for things that stand up by
support. **Skip:** run-time finite elements for buildings; per-frame stress on everything.

## 2. Denting and bending

- **Shape matching** (Müller 2005): three numbers, `c_yield` (strain before a permanent set), `c_creep` (rate) and `c_max`
  (limit), with volume restored after. It took 0.008 to 0.096 ms per object per frame in a 384-object scene, on 2005 hardware
  ([paper](https://matthias-research.github.io/pages/publications/MeshlessDeformations_SIG05.pdf)).
- **Ductile fracture** uses the same pair. The test walls ran from an elastic limit of 0.00044 to 0.0044 strain with a plastic
  limit up to 0.486 ([O'Brien 2002](https://escholarship.org/content/qt97p2t9vp/qt97p2t9vp.pdf)).
- **XPBD**: *compliance* is inverse stiffness, divided by the time step squared, which frees stiffness from the iteration
  count. The added cost was typically under 2%
  ([paper](https://matthias-research.github.io/pages/publications/XPBD.pdf)).
- **Small Steps**: many substeps of one iteration beat one step of many. On 150,000 cloth particles, 30 substeps took 13.5 ms
  against 12.4 ms for 30 iterations, with far less stretch
  ([paper](https://matthias-research.github.io/pages/publications/smallsteps.pdf)).
- **Vertex dents for vehicles**: the Dagor engine's guide for War Thunder bakes the difference between a whole and a wrecked body
  into vertex colours, and the shader takes `max_height`, `springback`, `crumple_force`, `crumple_dist` and noise. It asks for
  cuts every 20 to 30 cm. Breakage has its own `hp` and `impulseThreshold`
  ([guide](https://gaijinentertainment.github.io/DagorEngine/projects/wt/wt_designing_vehicle_deformations.html)).

**Take:** yield, a maximum set and springback, read by vertex dents for panels (cheap, plain WebGL2) and by Rapier for the few
bodies that truly bend. **Skip:** soft-body cars.

## 3. Soft bodies and cloth

`SoftBodyMaterial` in 0.36.1 ([docs](https://docs.rs/rapier3d/0.36.1/rapier3d/dynamics/struct.SoftBodyMaterial.html); defaults
the page omits were read in the crate's source):

| Field | Unit | Default |
|---|---|---|
| edge, bend, volume, shape-matching softness | Hz and damping ratio | 30, 10, 30, 10 Hz; ratio 1 |
| `young_modulus`, `poisson_ratio` | Pa; 0 to 0.5 | 10,000; 0.3 |
| `plastic_yield`, `plastic_creep`, `plastic_max` | strain; per second; strain | 0 (off); 1; 1 |
| `edge_plastic_yield`, `_creep`, `_max`, `_flow` | strain; per second; fraction; squeeze, stretch or both | 0 (off); 1; 0.5; both |
| `tear_strain`, `tear_force` | strain; force | none |
| `tear_smoothing`, `interior_strength`, `max_tears_per_step`, `min_piece` | s; ×; count; count | 0; 1; no limit; automatic |

Shape matching is the cheap mode but poor for rope and cloth; volume cells neither tear nor set; self-contact is expensive; a
fine mesh should ride a coarse cage ([guide](https://rapier.rs/docs/user_guides/rust/soft_bodies)). The makers call it a first
release with rough edges possible, and publish **no timings**
([post](https://dimforge.com/blog/2026/09/25/advanced-soft-bodies-for-games-in-the-rapier-physics-engine)). We found no wasm
figure either: measure before promising anything.

Jolt offers compliance per edge, shear and bend
([header](https://raw.githubusercontent.com/jrouwe/JoltPhysics/master/Jolt/Physics/SoftBody/SoftBodySharedSettings.h)), plus
pressure, friction 0.2 and 5 iterations
([header](https://raw.githubusercontent.com/jrouwe/JoltPhysics/master/Jolt/Physics/SoftBody/SoftBodyCreationSettings.h)). Its soft
bodies do not collide with each other or float ([docs](https://jrouwe.github.io/JoltPhysics/)). No reason to switch. Avian was
not studied.

**Take:** frequency and damping ratio, not raw stiffness: they do not depend on mass, and a person can feel "3 Hz". **Skip:** the
FEM feature, still marked experimental in the changelog.

## 4. Liquids and loose ground

- **Floating** needs density and drag. Jolt's helper asks for buoyancy (1 neutral, above 1 floats), linear drag about 0.5 and
  angular drag about 0.01 ([header](https://raw.githubusercontent.com/jrouwe/JoltPhysics/master/Jolt/Physics/Body/Body.h)). For
  boats, Kerner adds water resistance along the hull, pressure drag and a slamming force
  ([part 2](https://www.gamedeveloper.com/programming/water-interaction-model-for-boats-in-video-games-part-2)). Those belong to
  the hull, not the material.
- **Position-based fluids**: 128,000 particles cost 4.2 ms a step on a GTX 680, in CUDA, with viscosity a hand-set 0.01
  ([paper](https://matthias-research.github.io/pages/publications/pbf_sig_preprint.pdf)). It needs a neighbour search each
  step: not for a WebGL2 baseline.
- **Shallow water with particles**: in the boat scene the height field took 19 to 42 ms on the CPU and 2.2 ms on a GTX 480
  ([paper](https://matthias-research.github.io/pages/publications/hfFluid.pdf)).
- **Spills (ours):** a burst of particles on simple arcs, then a stain that grows, runs downhill and dries. WebGL2 can move
  particles on the GPU with [transform feedback](https://developer.mozilla.org/en-US/docs/Web/API/WebGLTransformFeedback).
  Viscosity sets the spread: water is 0.00089 Pa·s
  ([table](https://www.engineeringtoolbox.com/absolute-viscosity-liquids-d_1259.html)), SAE 40 oil 0.43 at 20 °C
  ([table](https://www.engineeringtoolbox.com/dynamic-viscosity-motor-oils-d_1759.html)).
- **Wetness** needs **porosity**: in Lagarde's model a fully porous surface drops to 0.2 of its dry colour, smooth and metal
  surfaces do not darken, and gloss rises; without a map, porosity is guessed from gloss
  ([article](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/)).
- **Sand and gravel** need a slope they rest at (dry sand 35°, damp 40°, gravel 40°;
  [table](https://www.engineeringtoolbox.com/dumping-angles-d_1531.html)) and a rolling drag. A car tyre meets 0.01 to 0.015 on
  concrete, 0.2 to 0.4 on loose sand ([table](https://www.engineeringtoolbox.com/rolling-friction-resistance-d_1303.html)). Skip
  grains; keep heaps, tracks and dust.

## 5. Contact

**Rapier's rules exactly** ([docs](https://docs.rs/rapier3d/latest/rapier3d/dynamics/enum.CoefficientCombineRule.html)): Average
(default), Min, Multiply, Max, ClampedSum (0 to 1), GeometricMean. When two colliders disagree the stronger wins:
**GeometricMean > ClampedSum > Max > Multiply > Min > Average**.

The limits:

- Average gives rubber (0.9) on ice (0.03) 0.47, which is grippy ice (ours). "Min" on the ice fixes it, until the other side
  uses Max or GeometricMean, which outrank it.
- Default friction is 0.5, and static and sliding friction are not told apart
  ([guide](https://rapier.rs/docs/user_guides/rust/colliders)). Real pairs differ: glass on glass is 0.9 to 1.0 still and 0.4
  sliding; rubber on asphalt 0.9 dry and 0.25 to 0.75 wet
  ([table](https://www.engineeringtoolbox.com/friction-coefficients-d_778.html)).
- **The way out is a pair table.** The contact hook can write friction and restitution, one value for a whole manifold
  ([docs](https://docs.rs/rapier3d/latest/rapier3d/pipeline/struct.ModifiableManifold.html)). About 24 surface classes is a
  24 × 24 byte table (ours); the hook's cost is unmeasured.

**Bounce falls with speed.** For steel balls a fit holds near 0.95 at 0.3 m/s and then drops with the fourth root of speed, since
most metal impacts deform it a little ([paper](https://arxiv.org/pdf/cond-mat/0703188)); that gives about 0.47 at 5 m/s (ours).
Rapier applies a fixed value, on the first step of a contact only, unless it is 1 or more
([source](https://docs.rs/rapier3d/0.36.1/src/rapier3d/geometry/contact_pair.rs.html)). So store bounce and the speed it starts to
fall at, and let the hook apply the curve.

**Hunt-Crossley** contact uses one dissipation number in s/m, whose inverse is the top bounce speed; 40 to 50 is nearly dead
([Drake](https://drake.mit.edu/doxygen_cxx/group__contact__defaults.html)). Rapier's contact softness is one setting for the whole
world ([docs](https://docs.rs/rapier3d/latest/rapier3d/dynamics/struct.IntegrationParameters.html)), so it cannot be a material
field today.

**Rolling.** We found no rolling friction in Rapier's guide or source. Box2D's form is easy to copy: greatest torque =
resistance × radius × normal force ([docs](https://box2d.org/documentation/md_simulation.html)).

### What the other engines store

| Engine | Surface fields | Pair rule |
|---|---|---|
| [Box2D v3](https://box2d.org/documentation/md_simulation.html) | friction, restitution, rolling resistance, tangent speed, 64-bit user material id | geometric mean; max for bounce; callbacks |
| [Jolt](https://jrouwe.github.io/JoltPhysics/) | friction, restitution; a material object per sub-shape | geometric mean; max for bounce; callbacks |
| [PhysX 5](https://nvidia-omniverse.github.io/PhysX/physx/5.6.1/_api_build/classPxMaterial.html) | static and dynamic friction, restitution (negative means a springy contact), damping | [average, min, multiply, max; the later wins](https://nvidia-omniverse.github.io/PhysX/physx/5.6.1/_api_build/structPxCombineMode.html) |
| [Bullet](https://raw.githubusercontent.com/bulletphysics/bullet3/master/src/BulletCollision/CollisionDispatch/btCollisionObject.h) | friction, rolling and spinning friction, restitution, contact stiffness and damping | not read |
| [MuJoCo](https://mujoco.readthedocs.io/en/stable/modeling.html) | sliding, torsional, rolling friction ([1, 0.005, 0.0001](https://mujoco.readthedocs.io/en/stable/XMLreference.html)); softness as time constant and damping ratio | higher priority wins, else max; explicit pairs override |

Two ideas to copy: **Box2D's user material id** (the solver keeps a few numbers and an id, the full row lives elsewhere) and
**MuJoCo's explicit pairs** that override the general rule.

## 6. Sound: choosing and shaping recordings

No synthesis is proposed. What the papers say, as rules for recordings:

- **Ring time is the material.** Listeners sorted sounds into rubber, wood, glass and steel mostly by decay, in that order from
  short to long; pitch mattered less, though high pitch pushed answers towards glass
  ([Klatzky, Pai and Krotkov](https://www.cs.ubc.ca/labs/lci/papers/docs2000/pai-KlaPai00.pdf)). Never stretch a wooden recording
  into metal.
- **Damping travels between shapes, with limits.** It suits thick rigid things and may fail for thin shells and loose parts.
  Fitted damping puts wood and plastic together, and steel, glass and porcelain together
  ([Sterling](https://gamma.cs.unc.edu/ProbDampModel/data/pdm.pdf)). From that table a freely ringing 1 kHz tone fades by 60 dB in
  about 0.3 s for wood or plastic and about 3 s for steel, glass or porcelain (ours).
- **Shape and material together set the frequencies** ([FoleyAutomatic](https://www.cs.mcgill.ca/~kry/pubs/foleyautomatic/foleyautomatic.pdf)),
  so recordings need a body type as well: solid, plate, hollow shell, bar. One recording set can serve many materials and sizes in
  theory: Ren, Yeh and Lin moved parameters fitted to one recording to objects of other sizes and shapes
  ([abstract](https://history.siggraph.org/?p=109139)).
- **Size to pitch (ours):** same shape and material, frequency goes as one over length, so rate = (reference mass ÷ mass)^⅓
  (textbook scaling, unverified). Hold it to ±4 semitones and record another size beyond that.
- **Hardness is contact time.** Hard contacts are brief, soft ones long; the shape of the pulse hardly matters
  ([FoleyAutomatic](https://www.cs.mcgill.ca/~kry/pubs/foleyautomatic/foleyautomatic.pdf)). For recordings: a low-pass filter whose
  cutoff rises with hardness and speed. The softer partner rules, as with springs in series.
- **Loudness follows the peak, not the energy**, best judged over about 5 ms
  ([Kumagai](https://www.jstage.jst.go.jp/article/ast1980/2/1/2_1_15/_article)). Level the recordings by short-window peak, then set
  gain from the hit on a decibel scale.
- **Scraping and rolling.** Scrape volume follows √(speed × normal force), and its spectral peaks rise with speed. Rolling is
  the same but low-passed, more so for bigger rollers
  ([FoleyAutomatic](https://www.cs.mcgill.ca/~kry/pubs/foleyautomatic/foleyautomatic.pdf)).
- **Pick by band.** NVIDIA's Boom maps each event to a threshold group, plays a random take from it, and updates only place and
  volume for slides and rolls ([docs](https://docs.omniverse.nvidia.com/kit/docs/omni.audio.boom/latest/index.html)).
- **Variation from few files.** Crackdown 2 used a simple filter to vary one clip where modal methods did not suit it
  ([Microsoft Research](https://www.microsoft.com/en-us/research/?p=186041)).
- **Breaking.** Zheng and James do not model each shard's sound: they swap in ready-made stand-ins and lower the detail for complex
  debris ([Cornell](https://www.cs.cornell.edu/projects/FractureSound/)). For us: one break recording by size and material, plus a
  few debris hits, capped. Red Faction's team worked hard to *suppress* sound and shake in big collapses
  ([GDC notes](https://www.gamedeveloper.com/design/gdc-2009---day-5-4---those-who-seek-destruction-find-luke)).

## 7. Fire, heat, wet and electric

Zelda's "chemistry" has three rules: elements change materials, elements change elements, and materials never change each other
([Thumbsticks](https://www.thumbsticks.com/gdc-17-breath-of-the-wild-science-lies)). Copy that shape: the material row holds a few
constants (burns, conducts, soaks); the entity holds the state (wet 0 to 1, burning, live).

## 8. The proposed fields

Ranges are ours unless linked above. Strengths and stiffnesses for common materials are
[tabled here](https://www.engineeringtoolbox.com/young-modulus-d_417.html), densities
[here](https://www.engineeringtoolbox.com/density-solids-d_1265.html).

### A. Real measured numbers

| Field | Unit | Range | Read by |
|---|---|---|---|
| `density` | kg/m³ | 15 (foam) to 11,350 (lead) | mass, floating, sound size, debris |
| `stiffness` (Young's modulus) | Pa | 10⁴ to 2×10¹¹ | soft bodies (clamped), contact hardness |
| `yieldStrength` | Pa | 10⁴ to 10⁹; none for brittle | dents, permanent bend |
| `breakStrength` (tension) | Pa | 10⁴ to 10⁹ | break test, bonds, tearing |
| `crushStrength` | Pa | defaults to `breakStrength` | concrete, block, brick under load |
| `toughness` | MPa·√m | 0.2 to 175 | piece count, crack reach |
| `friction` | none | 0.02 to 1.2 | default when no pair is given |
| `wetFriction` | × dry | 0.3 to 1 | tyres, feet, slides |
| `bounce`, `bounceSpeed` | none; m/s | 0 to 0.95; 0.1 to 10 | contact hook |
| `rollingDrag` | none | 0.001 to 0.4 | wheels, balls, barrels |
| `porosity` | 0 to 1 | 0 metal, 1 dry earth | wet look, soaking, stains, drying |
| `viscosity` | Pa·s | 0.0003 to 10 | liquids: spread, drag, splash |
| `restAngle` | degrees | 25 to 50 | loose ground: heaps, tracks |
| `ringTime` | s at 1 kHz | 0.05 to 6 | picks and checks recordings, tail fade |

### B. Game feel numbers

| Field | Unit | Range | Read by |
|---|---|---|---|
| `state` | rigid, soft, cloth, liquid, loose | | which solver runs |
| `breakPattern` | shatter, crumble, splinter, tear, snap, none | | fracture |
| `grain` | direction, 0 to 1 | | wood and bamboo splitting |
| `pieceSize` | m, least and most | 0.02 to 2 | fracture, debris, sound size |
| `damageFrom`, `damageRadius` | share of break; m | 0 to 1; 0.1 to 5 | wear before breaking, falloff |
| `dentMax`, `springback` | m; 0 to 1 | 0 to 0.4 | vertex dents |
| `softHz`, `softDamping` | Hz; ratio | 0.5 to 30; 0.05 to 2 | Rapier soft bodies |
| `tearAt` | strain | 0.05 to 3 | cloth, skin, sachets |
| `hardness` | 0 to 1 | | sound filter, spark or thud |
| `roughness` | 0 to 1 | | scrape and roll loops, dust |
| `soundSet`, `loudness` | name; dB | −12 to +12 | audio |
| `dust`, `sparks` | 0 to 1 | | effects |
| `burns`, `conducts` | 0 to 1 | | chemistry |

### C. On the entity, not the material

Mass override, wall thickness or fill (a drum is steel but mostly air), body type for sound, how it is fixed and how strong the
fixing is, hull drag, piece cap per quality preset, and live state (damage, wet, burning). A sheet and a girder share a steel row
and differ here. A small **pair table** (friction, wet friction, scrape set) sits beside the rows.

Converting to the solver (ours): break force = `breakStrength` × fixing area × one global scale; piece count =
hit energy ÷ (toughness term × piece area), capped by the preset. One global scale keeps real ratios while letting feel be tuned.

## 9. Left out, and why

- **Poisson's ratio**: one default of 0.3 does.
- **Separate static and sliding friction**: Rapier has one coefficient. Tyres keep their own slip curve.
- **Per-material contact softness**: a world setting in Rapier.
- **Raw stiffness and damping, XPBD compliance**: derived from Hz and ratio.
- **A brittle switch**: it is the gap between yield and break.
- **Fatigue, creep over days, thermal expansion, magnetism**: no system would read them.
- **Fluid particles, grains, run-time finite elements**: too dear for every preset on WebGL2.

## 10. Not verified

- Toughness numbers and timings in Parker and O'Brien 2009; timings in Müller 2013. Both PDFs were too large to read here.
- Any wasm timing for Rapier soft bodies, or the contact hook's cost.
- K²/E, the cube-root pitch rule and the piece-count formula are textbook or ours, not checked against a source.
- Audiokinetic's Impacter (recordings recombined by mass and speed) refused our reader; worth a look by hand.
- Wheel-sinkage models (Bekker) were seen only in search results and are not used here.
