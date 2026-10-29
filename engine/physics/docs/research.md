# Research: Euphoria-style bodies, a nervous system, crashes and impacts

Gathered 26 Oct 2026 for Kobina's brief: a physics sub-module of the game engine, usable by any game, with a ragdoll
playground, a car crash playground and an impact playground; human and animal dummies driven by motion capture for
common moves and by an AI nervous system for reactions, "natural motion's euphoria is the goal". Everything below is
summarised in my own words; each item names its source (list at the end). **[inf]** marks my inference or arithmetic,
not a figure read from a source. Where the code uses a number, the code says so.

## 1. Where Euphoria came from

- NaturalMotion grew out of Torsten Reil's work in Oxford's Department of Zoology. Two papers carry the idea:
  - Reil and Massey (2001, Oxford Zoology): central pattern generators (CPGs: spinal rhythm circuits) plus simple
    reflexes, with the right mechanical body, are enough for stable biped walking on flat ground, without "higher"
    control centres [1].
  - Reil and Husbands (2002): recurrent neural networks evolved by a genetic algorithm walk a 3D rigid-body biped in a
    real-time physics engine; no proprioception was needed for straight walking; a simple sound sensor gave direction.
    They call it the first evolutionary optimisation of a 3D physically simulated biped [2].
- Reil's TED 2003 talk: build the human from the inside out, bones, muscles and a nervous system; the walking network is
  modelled on the spinal circuitry that controls human walking [3][4].
- So "AI" in Euphoria means a simulated nervous system: sensors in, a controller that decides, muscles out, every
  physics step. In the shipped product the controllers are engineered behaviours, not one big learned network
  (sections 2 and 3); the evolved-network origin shows in its CPG-driven behaviours (writhe, windmill, pedal, kick).

## 2. How NaturalMotion structured it (their patent and their tools)

**Patent US 2013/0222433, "Animation processing" (NaturalMotion; Danny Chapman, Thomas Lowe)** [5]:
- Three modules per update: a **behaviour module** that turns input parameters into a target configuration, a
  **controller module** that drives the body parts towards it, and a **physics module** that applies virtual forces,
  torques and wrenches.
- The behaviour module runs **abilities** (their word): balance, hazard protection (see an approaching object, evade or
  block it), wound response (a hand goes to the wound), pointing, looking, aiming. New abilities are added without
  touching the others.
- When several abilities want the same limb, the target is a **weighted combination** of their configurations; the
  weights say how strongly each ability acts.
- Control is **per limb** (arm, leg, spine, head: any chain of parts). A limb controller turns targets into joint
  values, by default with inverse kinematics; controller gains (strength, damping) and per-target weights go with each
  target. The same limb controllers serve any body plan.
- **Reference space**: behaviours are written once for a reference character in metres; each real character has scale
  factors for mass, length and time (the time factor from how long it takes to fall its own height), computed offline.
  Forces scale as mass x length / time^2. This is how one behaviour serves a child, an adult and a giant.

**endorphin 2.x user guide (NaturalMotion's offline tool)** [6] and a static study of its files [7]:
- Solver: MathEngine Karma, velocity-level constraints, **fixed 120 Hz**; one rigid body per bone (28 on the standard
  character, about 88 kg at 1.8 m); ball joints with twist and a two-axis swing cone, knees and elbows as ball joints
  with the swing locked; a soft zone just inside each hard limit.
- Muscles (effectors) are **force-limited PD servos** on twist and swing (stiffness, damping, force limit), solved as
  constraint rows so stiff gains stay stable. Calibration sets range from limp to pose-holding. "Virtual muscles" are
  Cartesian springs from the chest to the hands and from the pelvis to the feet, for reaching and planting.
- Simulation levels per character: keyed, collision only, collision with momentum, full simulation. Switching to full
  simulation carries the animation's velocity in. Animation can be passive (kinematic) or active (muscles follow it).
  Transitions blend simulation back to animation.
- Behaviours come in two kinds: **active** ones act as soon as they start (jump, writhe, body foetal); **conditional**
  ones act only when their condition holds (stagger acts only when unbalanced; catch fall only when falling; balance
  only with feet on the ground and roughly upright). A behaviour targets a set of parts (empty = whole body).
- Its library: balance (centre-of-mass offsets, pelvis height, use arms, a balance threshold past which it hands over to
  stagger); stagger (protective steps, arms windmill, maximum steps); catch fall (arms apart, arm speed, arm strength,
  ground height predicted from the lowest foot); fall back and twist (then catch, or cover the face, or passive arms);
  body foetal; land and crouch; jump; jump and dive; tackle; writhe and writhe in mid-air (amplitude, velocity, phase
  offset, noise and seed: oscillators); legs kick, reach and straighten; hands reach and look at (targets predicted
  along their trajectory and re-predicted when they accelerate); arms windmill; hold (grab on proximity); stiffness and
  damping behaviours. Most variables are 0..1: strength, speed, urgency, stiffness per region, noise.

**GTA V's NaturalMotion messages (as exposed by ScriptHookVDotNet)** [8]: 94 messages; the ones that shape a design:
- **Stiffness is a natural frequency**: body, arm, leg and spine stiffness run about 6 to 16 (defaults 9 to 13), with
  damping 1 meaning critically damped. A stiffness that means the same thing on a light hand and a heavy thigh is a
  frequency, scaled by each part's inertia **[inf]**.
- **Configure balance** (64 values): step height, re-step when the legs end too far apart or too close, leg stiffness,
  swing damping, **oppose gravity** (gravity compensation at hips, knees and ankles), lean and resist acceleration on a
  moving floor, a lean at which it gives up, a centre-of-mass height above the lowest foot below which it gives up,
  **prediction time** (it steps to where the body will be in 0.2 s; a hip prediction of 0.3 s), maximum steps and
  balance time, fall type (ramp the stiffness down), stable speed thresholds, leg-crossing avoidance, foot friction
  multipliers, the knees' minimum bend.
- **Body balance**: arm stiffness, arms out on a push, a backwards auto-turn, head look, spine stiffness, somersault
  damping thresholds.
- **Brace for impact**: brace distance and target prediction time; absorb the impact over a reach time; grab the car
  (strength, distance, angle, hold time, a car speed above which it won't); look at the driver; delay one hand; move
  sideways or away; optional exaggerations ("snap" at leg impact, bonnet and floor) and damping of spin and upward speed
  while on the car; friction help for a glancing spin off the car's side.
- **Catch fall**: torso, leg and arm stiffness (arms strongest), arm offsets for forward and backward falls, spin
  reduction, an "extra sit".
- **High fall**: arms windmill and legs pedal (speeds, amplitude, phase between arms and legs, asymmetry), orient the
  body to the fall direction with a capped helper torque, prepare to land a set time before impact, crash-or-land
  threshold (curl up instead of landing), forward roll, the largest speed still recoverable.
- **Stagger fall**: steps whose lower-body stiffness drops a set amount per step until the character goes down; lean
  into the motion; spine bends with speed; head looks along the velocity; turn towards the velocity.
- **Shot**: "looseness" after a hit (stiffness dips then ramps back), the neck weaker for a moment, conscious pain (spine
  leans and twists towards the wound), reach for the wound after a delay, injured arm or leg handling, a falling
  reaction choice (roll up, catch fall, roll down stairs, smart fall), strength scaled by character strength.
- **Writhe**: per region (arms, back, legs) stiffness, damping, period and amplitude; elbow and knee amplitudes; a blend
  with the current pose; an option to roll over.
- **Character state**: health (dead to alive) and strength (weak to strong) as 0..1, friction scale, collisions, damping
  of cartwheels and somersaults past a threshold.

**Other NaturalMotion-derived sources**
- NeuroMotion (an independent Rust re-implementation of endorphin's physics) [9]: implicit force-capped springs make
  stiff muscles unconditionally stable; a muscle row that only "feels" its own two bodies is far too weak, so the mass
  it moves must count the limb; cap each spring at about 30 Hz for the mass it moves (hands and fingers otherwise ring
  at hundreds of Hz); joint limits get the last word; a planted foot counts as immovable when sizing the ankle (each
  ankle needs about 370 N m/rad to hold a standing body). Its balance is a capture-point ankle strategy (aim the shins
  so the hips shift by the gap between feet and centre of mass, minus twice the capture-point lead, capped at 15 cm);
  catch fall aims both straight arms at the ground 1.5 chest heights ahead, arms strong, legs at a fifth.
- Unreal Engine's Physics Control plugin (Danny Chapman, a co-inventor on the patent above) [10]: controls are damped
  springs from one body to another (parent space) or to the world (world space), with strength, damping ratio (1 is
  critical), extra damping, maximum force and torque, an acceleration mode that makes strength mass-independent, and a
  multiplier per tick; body modifiers set kinematic or simulated, gravity multiplier and the blend between animation
  and simulation.

## 3. Control research the design draws on

- **Generalized biped walking control** (Coros, Beaudoin, van de Panne 2010) [11]: PD tracking of a target pose,
  foot placement from an inverted pendulum, and Jacobian-transpose virtual forces for gravity compensation and speed;
  no per-character tuning, robust to pushes.
- **SIMBICON** (Yin, Loken, van de Panne 2007) [12]: the swing hip's target moves with the centre of mass's position
  and speed relative to the stance foot, which keeps a simple controller balanced.
- **Capture point** [13]: the point on the ground where stepping brings the body to rest, x + v / w0 with
  w0 = sqrt(g / h). Inside the feet: no step needed; outside: step there.
- **Postural strategies** (Horak and Nashner 1986, as reviewed) [14]: ankle strategy for small disturbances on firm
  ground (the body sways as one inverted pendulum), hip strategy for larger or harder ones (a two-segment pendulum
  bending at the hip), stepping beyond that; a continuum, not three switches.
- **Composable controllers / the virtual stuntman** (Faloutsos, van de Panne, Terzopoulos 2001) [15]: each controller
  has pre-conditions (where it can start), post-conditions and an expected outcome; a supervisor picks the controller
  whose pre-conditions hold. Demonstrated protective falls in any direction and several ways of getting up.
- **Falling and landing** (Ha, Ye, Liu 2012) [16]: in the air the body changes its inertia (tucks, extends) to arrive at
  a good angle; landing is impact, roll, get up, spreading the impact over several parts instead of one joint.
- **Muscle-reflex walking** (Geyer and Herr 2010) [17]: reflexes that encode leg mechanics produce human walking and
  muscle activity with no CPG at all, and cope with slopes and ground disturbances. Reflexes can carry much of the load.
- **Get-up**: physically simulated get-ups (Faloutsos [15]; later learned ones) versus game practice: blend into a
  get-up animation from the lying pose (GTA), or pin the ragdoll back onto the animation (Unity's PuppetMaster).

## 4. The nervous system: numbers

- **Stretch reflex** components [18]: M1 (spinal) about 25 to 50 ms, M2 about 50 to 90 ms, M3 about 95 to 120 ms
  (tibialis anterior: 44, 69, 95 ms; wrist flexors: about 25 and 50 ms; thumb: 32 and 49 ms).
- **Automatic postural responses** to a push or a moving floor start at about 100 ms (Horak and Nashner's classic
  figure; my search did not reach the paper's own table, so treat it as the textbook value) **[inf]**.
- **Simple reaction time** (voluntary): 222 ms in young adults, 255 ms in older adults (upper limb, visual) [19].
- **Falls**: 715 to 1200 ms between losing balance and hitting the ground [19]; older adults raise their arms later and
  slower [19].
- **Muscle activation**: a fresh knee extensor's activation rate fitted at about 21 Hz, 11 Hz fatigued [20]; Hill-type
  models use separate rise and decay time constants [20].
- **Force and speed**: eccentric (lengthening) torque 0.85 to 1.32 times isometric; the knee's concentric maximum speed
  866 to 1238 degrees a second (15 to 22 rad/s) [21].

## 5. Bodies: masses, lengths, strength

**Human segments** (de Leva 1996, adjusting Zatsiorsky-Seluyanov; mass as % of body mass, centre of mass as a share of
the segment from its proximal end) [22]:

| Segment | Male mass | Female mass | Male CoM | Female CoM |
|---|---|---|---|---|
| Head and neck | 6.94 | 6.68 | 0.5976 (from vertex) | 0.5894 |
| Upper trunk | 15.96 | 15.45 | 0.2999 | 0.2077 |
| Middle trunk | 16.33 | 14.65 | 0.4502 | 0.4512 |
| Lower trunk (pelvis) | 11.17 | 12.47 | 0.6115 | 0.4920 |
| Upper arm | 2.71 | 2.55 | 0.5772 | 0.5754 |
| Forearm | 1.62 | 1.38 | 0.4574 | 0.4559 |
| Hand | 0.61 | 0.56 | 0.7900 | 0.7474 |
| Thigh | 14.16 | 14.78 | 0.4095 | 0.3612 |
| Shank | 4.33 | 4.81 | 0.4395 | 0.4352 |
| Foot | 1.37 | 1.29 | 0.4415 | 0.4014 |

Radii of gyration (sagittal, transverse, longitudinal, as a share of segment length) are in the same tables and in
`crate/src/creature/human.rs`.

**Dog** (German Shepherd cadavers, 36.8 kg mean) [23]: head 7.70 %, neck 6.61 %, thorax 38.06 %, abdomen 24.15 %,
brachium 2.40 %, antebrachium 1.38 %, manus 0.72 %, thigh 4.51 %, crus 1.50 %, pes 0.82 %, tail 0.80 % (each limb
segment once; hind limbs 6.8 % a side, 2.3 % heavier than the fore). Other quadrupeds (goat, cow) are this plan scaled
**[inf]**.

**Strength** (isometric unless said):
- Knee extension 199.8 N m (men) and 143.5 N m (women); flexion 89.8 and 66.8 N m (trained adults 18 to 41) [24].
- Ankle plantar flexion about 158 and 100, dorsiflexion 54 and 37 (isokinetic, active adults) [24].
- Hip, trunk, shoulder, elbow, neck: not found in absolute numbers in this pass; the code uses textbook-scale estimates
  (hip extension about 250, flexion 150; trunk extension about 220; shoulder 70 to 90; elbow flexion 70; neck 25 to 40
  N m for a 75 kg man) and says so **[inf]**. Strength scales with muscle cross-section, about mass^(2/3) **[inf]**.

## 6. Crashes

- **Crush in a frontal test** (NHTSA NCAP, 56 km/h into a rigid barrier, 2023 to 2025 cars): residual crush 392 to
  643 mm (Equinox EV 392, K4 417, Murano 447, Prius 474, Niro 623, Escalade 643) [25]. Dynamic crush is larger than
  residual (615 against 468 mm in one test) [25].
  - At 56 km/h a 1,500 kg car carries 182 kJ; 0.5 m of crush means an average 360 kN and about 25 g **[inf]**.
- **Campbell's crush model** [26]: force per unit width grows linearly with crush depth, F/w = A + B x; A is the
  threshold below which nothing stays bent, B the slope. Frontal stiffness nearly doubled from 1985 to 2004 and has
  levelled since; SUVs are stiffest, then vans, pickups, sedans [26].
- **BeamNG's soft bodies** [27]: massless beams between mass nodes, each a damped spring that deforms permanently past
  one force (beamDeform) and breaks past a higher one (beamStrength); close together the part is brittle (glass), far
  apart it is tough.
- **Pedestrians** [28]: five trajectories (Ravani): wrap, forward projection, fender vault, roof vault, somersault. Which
  one depends on the front's shape and height, the speed and where the person's centre of mass sits: a low bonnet
  takes the legs and wraps the body onto it; a tall flat front (truck, bus) throws the body forward.
- **Motorcycles** [29]: a hit to the front wheel (or hard braking) pitches the bike rear-up and throws the rider over the
  bars ("topside", the most injurious); rider and bike separate and follow different paths; the rider's travel is an
  airborne phase then a slide or tumble.
- **Two-wheel balance** [30]: counter-steering (steer briefly away to lean into a turn); a bicycle can be self-stable
  without gyroscopic effects or trail; games map the bar input to a lean target.

## 7. Videos and talks

- TED 2003, Torsten Reil [3][4]: his work from the inside out (bones, muscles, nervous system), walking from a spinal
  network; GTA IV later used it.
- 2009 NaturalMotion interview (PlayStation Qore) [31]: an overview of euphoria in Rockstar's and LucasArts' games. Its
  auto-captions are not retrievable without YouTube's token, so only the description was read.
- GDC 2007/2008, LucasArts, The Force Unleashed [32]: euphoria characters balance, stumble and grab onto the scenery to
  save themselves; outcomes are not scripted.
- GDC 2014, David Rosen (Wolfire), An Indie Approach to Procedural Animation [33]: few keyframes, spring interpolation,
  IK and ragdoll behaviours.

## Sources

1. Reil, T., Massey, C. (2001). Biologically inspired control of physically simulated bipeds. *Theory in Biosciences*
   120, 327–339. https://link.springer.com/article/10.1007/s12064-001-0026-8
2. Reil, T., Husbands, P. (2002). Evolution of central pattern generators for bipedal walking in a real-time physics
   environment. *IEEE Trans. Evolutionary Computation* 6(2), 159–168.
   https://www.semanticscholar.org/paper/Evolution-of-central-pattern-generators-for-bipedal-Reil-Husbands/ff3122f20e0832cdad158e0b29a9d25237a1dd7c
3. TED2003, Torsten Reil: Animate characters by evolving them. https://www.ted.com/talks/torsten_reil_animate_characters_by_evolving_them
4. Same talk on YouTube (TED channel). https://www.youtube.com/watch?v=ySRvKzZsDqw
5. US 2013/0222433 A1, Animation processing (NaturalMotion Ltd). https://patents.google.com/patent/US20130222433
6. NaturalMotion endorphin user guide (2.x), behaviour events and behaviour library chapters (unofficial mirror).
   https://pdfcoffee.com/endorphin-user-guide-pdf-free.html
7. NeuroMotion, "How endorphin's physics works" (static study of endorphin 2.5.2's files).
   https://github.com/Rick007110/NeuroMotion (docs/endorphin-physics.md)
8. ScriptHookVDotNet documentation, GTA.NaturalMotion namespace (ConfigureBalance, BodyBalance, BraceForImpact,
   CatchFall, HighFall, StaggerFall, Shot, BodyWrithe, InjuredOnGround ...).
   https://nitanmarcel.github.io/shvdn-docs.github.io/namespace_g_t_a_1_1_natural_motion.html
9. NeuroMotion docs: physics-design.md, behaviours.md. https://github.com/Rick007110/NeuroMotion
10. Unreal Engine Physics Control: PhysicsControlComponent, PhysicsControlData.
    https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PhysicsControlComponent ,
    https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PhysicsControlData
11. Coros, S., Beaudoin, P., van de Panne, M. (2010). Generalized biped walking control. *ACM TOG* 29(4).
    https://www.cs.ubc.ca/~van/papers/2010-TOG-gbwc
12. Yin, K., Loken, K., van de Panne, M. (2007). SIMBICON. https://www.cs.ubc.ca/~van/papers/2007-siggraph-simbicon.pdf
13. Capture point as a stepping target (review in a model-predictive capture point paper).
    https://arxiv.org/html/2307.13243v3
14. Ankle, hip and stepping strategies after Horak and Nashner (1986), reviewed in
    https://pmc.ncbi.nlm.nih.gov/articles/PMC5144705 and https://pmc.ncbi.nlm.nih.gov/articles/PMC4065169
15. Faloutsos, P., van de Panne, M., Terzopoulos, D. (2001). Composable controllers for physics-based character
    animation. https://www.cs.ubc.ca/~van/papers/2001-siggraph-composable.pdf
16. Ha, S., Ye, Y., Liu, C. K. (2012). Falling and landing motion control for character animation.
    https://faculty.cc.gatech.edu/~sha9/projects/ha2012flm/index.html
17. Geyer, H., Herr, H. (2010). A muscle-reflex model that encodes principles of legged mechanics produces human walking
    dynamics and muscle activities. https://dspace.mit.edu/handle/1721.1/70926
18. Stretch reflex components: https://pmc.ncbi.nlm.nih.gov/articles/PMC2231172 ,
    https://www.science.gov/topicpages/s/stretch+reflex+response
19. Reaction time and arm responses in falls: https://www.frontiersin.org/journals/aging-neuroscience/articles/10.3389/fnagi.2022.819576/full ,
    https://pmc.ncbi.nlm.nih.gov/articles/PMC7054927 , https://dx.doi.org/10.3390/brainsci12070953
20. Penasso, H., Thaller, S. (2018). Model-based analysis of fatigued human knee extensors.
    https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6028922/ ; Hill's muscle model https://en.wikipedia.org/wiki/Hill%27s_muscle_model
21. Torque-velocity of knee extension (compilation): https://www.science.gov/topicpages/e/extension+angular+velocity ;
    Yeadon et al. https://dspace.lboro.ac.uk/2134/6342
22. de Leva, P. (1996). Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters. *J Biomech* 29, 1223–1230;
    tables as published by the BMClab: https://github.com/BMClab/BMC/tree/master/data (BSPmale_ZdeLeva.txt,
    BSPfemale_ZdeLeva.txt)
23. Jones, S. et al. (2018). Inertial properties of the German Shepherd Dog. https://pmc.ncbi.nlm.nih.gov/articles/PMC6195294/
24. Knee: https://doaj.org/article/6a064fa043ba438795c06424001a0335 ; ankle:
    https://www.wjgnet.com/2218-5836/full/v16/i10/108858.htm
25. NHTSA NCAP final reports (vehicle database), e.g. https://nrd-static.nhtsa.dot.gov/vehdb/15509/reports/M20250100%202025%20Cadillac%20Escalade%20NCAP%20Final%20Report.pdf ;
    dynamic against residual crush: https://engrxiv.org/preprint/download/7697/12575/10872
26. Vehicle crush stiffness coefficients (Campbell; trends): https://jsheld.com/insights/articles/the-latest-research-findings-on-vehicle-stiffness-coefficients
27. BeamNG beams: https://documentation.beamng.com/modding/vehicle/sections/beams/ , https://wiki.beamng.com/Beams
28. Pedestrian post-impact kinematics (Ravani et al., SAE 811024): https://saemobilus.sae.org/content/811024 ;
    https://dynalook.com/conferences/11th-european-ls-dyna-conference/pedestrian-safety-head-impact/validation-of-thums-human-model-throw-distance-in-pedestrian-accident-scenarios
29. Motorcycle pitch-over (Frank et al., SAE 2008-01-0164): https://saemobilus.sae.org/content/2008-01-0164 ;
    https://etsc.eu/wp-content/uploads/ETSC-FIM-December-2023-Jesper-Christensen.pdf ; https://tarorigin.com/art/Arich/
30. Motorcycle lean and counter-steering: https://arxiv.org/pdf/1611.03857 ; game mapping, US patent 10307670.
31. Euphoria developer interview, 2009: https://www.youtube.com/watch?v=BtUwD_yGoSI
32. GDC 2007 coverage: https://www.gamespot.com/articles/gdc-07-tossin-stormtroopers-with-lucasarts/1100-6167167/ ,
    https://slashdot.org/story/07/03/08/187225/gdc-lucasarts-and-the-force-unleashed
33. https://gamedeveloper.com/design/video-an-indie-approach-to-procedural-animation
