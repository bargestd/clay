# Trees that break, and fruit on them

Research for Accra Flight, 11 Dec 2026. No game code changed. Where the game already does something, the worklog is
named; everything else is cited. Numbers marked *derived* are my arithmetic from the cited inputs, not published.

**Where we start from.** In game mode a car's jolt against a trunk sends a shake event to the page, and a trunk under
0.6 m across snaps and falls. The fallen tree is drawn by the vegetation materials from the plant's packed numbers, and
the standing copy is left out by a list of 32 places in the shaders (impostors and shadows too). Natively a 0.3 m trunk
breaks at 40 km/h and a 0.7 m one stops the car. The whole tree tips about its foot, its turn damped as the branches
drag (`docs/worklog/game-session.md`, 25 Oct). A plant is 6 bytes: 24 bits of position, 3 of species, 5 of size, 5 of
crown shape, 3 of tone, drawn with six shared models (`docs/worklog/vegetation-session.md`). The work below adds a cut at
any height, limbs that come off, fruit, and the tuning that ties breaking to wood strength.

## 1. What games actually do

| Game / engine | What breaks | How, as far as sources show |
|---|---|---|
| **Crysis (CryEngine 2)** | Trunks cut at any height by bullets, palms fall | "Procedural breaking and physics interaction" was part of the vegetation system ([GPU Gems 3 ch. 16](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html)). One observer saw no canned cut points, only a smallest log length ([Polycount](https://polycount.com/discussion/comment/772064)): informal, not official. |
| **CryEngine 3/5** | The same, documented | A Boolean cut mesh is subtracted from the render and physics mesh at the hit, and the engine re-triangulates the hole with the cut shape's material and UVs. Trunks need the `wood_breakable` surface type and a sealed proxy, and must LOD down to LOD0 to break. Fronds stay on the broken pieces. Cost grows with the boolean shape's complexity, the number of booleans per object and the number of shooters ([Boolean Destructibles](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1310904), [Tree and Bush Setup](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1310838)). Branches bend on locator bones (`branch%_$`), and the jointed breakables have joint strength proportional to the contact area ([Breakable Objects](https://www.cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1310849)). |
| **Far Cry 2 (Dunia)** | Leaves and branches shot off, trees snap and regrow | Bullets strip leaves and branches until the foliage is nearly bare ([Kikizo preview](https://games.kikizo.com/news/200803/002_p1.asp)). "Trees that snap apart and then regrow over time" ([Giant Bomb](https://giantbomb.com/wiki/Games/Far_Cry_2)). Fire spreads through vegetation ([Game Developer](https://gamedeveloper.com/game-platforms/interview-how-i-far-cry-2-i-s-fire-fuels-spreads)). |
| **Bad Company 2 (Frostbite 1.5)** | Trees felled by explosives and vehicles | "Fell trees, and reshape the terrain" ([Battlefield Wiki](https://battlefield.fandom.com/wiki/Destruction)). Trees topple and splinter as a missile goes through them ([GamesRadar](https://gamesradar.com/battlefield-bad-company-2-first-look)). No public technical talk on trees; DICE's SIGGRAPH talk covers buildings ([Kihl 2010](https://www.advances.realtimerendering.com/s2010/Kihl-Destruction%20in%20Frostbite(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf)). For BF3, EA's material covers buildings, not trees ([EA](https://www.ea.com/en-gb/news/destruction-in-battlefield-3)). |
| **Just Cause 3 (Havok)** | Vegetation flattened by driving; a forest can be levelled by explosions | Physics-driven, not scripted ([PC Gamer](https://pcgamer.com/grappling-with-the-chaos-of-just-cause-3/3), [GamesRadar](https://www.gamesradar.com/why-just-cause-3-all-about-destruction-explained-avalanche)). |
| **GTA V (RAGE)** | Lamp posts, signs, small props; trees solid | Breakables are fragments (`.yft`): physics groups tied to bones, children with mass and inertia, a destroyed variant ([Sollumz docs](https://docs.sollumz.org/documentation/fragments.yft)). Lamp posts are made to give way; a moderately thick tree "would be difficult to do even with a tank" ([Game Developer](https://www.gamedeveloper.com/game-platforms/grand-theft-game-design-part-1---props)). The GTA wiki has trees indestructible apart from a few in Vice City and San Andreas ([gta.wiki](https://gta.wiki/w/Trees)). |
| **MudRunner / SnowRunner** | Small trees snap, big ones can be winched out | A per-tree `BreakOffThreshold` ([mod notes](https://www.mudrunnermods.com/?p=39498)). Trees that "stretch like a spring" and fling the truck back are reported ([Focus forum](https://forums.focus-home.com/post/28377)). That is the bend-before-snap behaviour, and the warning that it needs damping. |
| **BeamNG.drive** | In the base game trees bend, nothing breaks | Static forest items ([BeamNG forest format](https://docs.beamng.com/modding/levels/level_formats/forest/), [forum](https://www.beamng.com/posts/24568/)). Breaking comes only from a third-party mod ([Breakable World](https://www.modland.net/beamng.drive-mods/other/breakable-world.html)). |
| **Zelda: BotW** | Thin and medium trees chopped into a log; thick ones never; fruit knocked down | ([Zelda Wiki](https://zeldawiki.wiki/wiki/Woodcutting)). A clear design rule: a size limit, a swap to a log body, and fruit as its own pickups. |
| **Teardown, RDR2, Ghost Recon Wildlands/Breakpoint, Euro Truck Simulator 2** | No primary source found on tree breaking | Teardown's voxels have no structural integrity ([PC Gamer](https://pcgamer.com/teardown-review)). I found nothing official for the others, so nothing is claimed. |
| **Unreal (common pattern)** | Instanced foliage cut or knocked down | On a hit, remove the instance and spawn an actor with the same mesh and transform. Instances cannot simulate themselves, and more than about 1,000 tree actors became a large cost ([UE forum](https://forums.unrealengine.com/t/interact-with-foliage-at-run-time-cut-down-trees-remove-foliage-etc/34830), [UE forum](https://forums.unrealengine.com/t/simulating-a-falling-tree-on-foliage-instance/783818)). |

**What repeats across them.** (a) The instance is hidden and a dynamic stand-in takes over; nobody simulates the
forest. (b) A size gate decides what can break at all: GTA none, BotW thin and medium only, our game under 0.6 m. (c)
The cut is either at an arbitrary height (Crysis, CryEngine Boolean) or at authored joints (fragments, jointed
breakables). (d) Leaves and splinters are particles. (e) Broken state is kept, sometimes regrown (Far Cry 2).

## 2. Doing it with instancing

**Hiding.** We already do this: a list of 32 broken places in a uniform, checked by the plant shaders, impostors and
shadow passes, costing two uniform tests a vertex when the list is empty (`game-session.md`). Keep the list bounded
and extend each entry from "hidden" to *state + cut height + limb mask* (§5). A texture lookup by instance id would
be the alternative once the cap passes about 32 to 64. It is unneeded at our pool sizes.

**Cutting at any height, without new geometry.** The cut is decided by the vertex shader and the same shared model is
drawn twice:
- *Stump*: the plant's own instance with `cutY`. Trunk vertices above `cutY` are collapsed onto the cut plane
  (zero-area triangles, no fragments), and every limb vertex goes with them.
- *Fallen part*: one extra instance of the same model with the fallen body's transform, keeping only what is above
  `cutY`. Below it, vertices collapse onto the plane.
- Straddling triangles end exactly on the plane when `gl_ClipDistance` is used. WebGL2 has it only through the ratified
  `WEBGL_clip_cull_distance` extension ([Khronos](https://registry.khronos.org/webgl/extensions/WEBGL_clip_cull_distance)).
  Where the extension is missing, a fragment `discard` on these few live pieces is acceptable: at most 32 of them, and
  only in their own program variant.
- Vertex collapse leaves an open tube, so a **break cap** closes it: one shared jagged splinter disc, instanced at the
  cut and scaled by the trunk radius at `cutY`. The skeleton gives that radius. CryEngine does the same with a
  predefined cap mesh on broken parts ([Boolean Destructibles](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1310904)).
  Two caps per break, one on the stump and one on the log.

**Limbs.** The bake (`tools/veg/bake.mjs`) writes a 1-byte **limb id** on every vertex, leaves included: 0 for the
trunk, 1 to 31 for first-order limbs and everything on them. This is what Pivot Painter stores per element for wind
(a pivot and a parent index per branch, read from a texture by the shader:
[Epic, Pivot Painter 2](https://dev.epicgames.com/documentation/unreal-engine/pivot-painter-tool-2.0-in-unreal-engine)).
Each limb carries a pivot (base point), a direction, a radius at the base and a mass. That is 32 entries × ~16 bytes a
model, six models, about 3 kB in all (*derived*).
- *Hidden limb*: a 32-bit mask per broken-tree entry, and vertices whose bit is set collapse to the pivot.
- *Flying limb*: the same model drawn once more with "only limb k" and the body's transform. If the bake writes each
  limb as a contiguous index range, the draw covers just that range and costs only the limb's triangles.

**Persistence.** A broken tree is an edit: `{chunk u16, plant index u16, state u4, cutY u8 (1/64 of height), limb
mask u32, rest pose (position 3×f16, packed quaternion 4 bytes)}`, about 20 bytes (*derived*). Keep these in a ring
per session, about 256 entries (5 kB). The oldest fallen trees are cleared out of view and the stump stays. That is
Far Cry 2's regrowth turned into a bound. The cost never grows with how much has been broken.

## 3. Physics tuning

**Strength.** A round trunk breaks in bending when M·c/I reaches the modulus of rupture (MOR). For a solid circle,
I/c = πD³/32, so the resisting moment is **M_crit = (π/32)·MOR·D³**. Forestry wind-risk work uses this, with the green
wood's MOR ([USPTO 11215597](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11215597)). A finite-element
study of Douglas fir models the stem's fibre stress against that limit
([J. For. Sci. 2002](https://jfs.agriculturejournals.cz/pdfs/jfs/2002/02/01.pdf)).
Real stems can buckle earlier when hollow ([PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4217679)). Dry (12 % moisture)
MORs for our species: teak 100 MPa, African mahogany (*Khaya ivorensis*) 79, iroko 86, mango 75, neem 78
([vriksai table from the USDA Wood Handbook](https://vriksai.com/reference/strength-properties)). The handbook's
green tables are in [FPL-GTR-190 ch. 5](https://www.fpl.fs.usda.gov/documnts/fplgtr/fplgtr190/chapter_05.pdf). Living
trees are green, so I use about 0.55 to 0.65 of the dry value, **40 to 60 MPa**, matching the brief's 40 to 80. The
exact green rows still have to be read from that table: the PDF would not load here.

*Derived* resisting moments at MOR 45 MPa: D 0.10 m → 4.4 kN·m; 0.30 m → 119 kN·m; 0.60 m → 950 kN·m; a 1.0 m
mahogany at 50 MPa → 4.9 MN·m.

A 1,300 kg car at 40 km/h carries 14,400 N·s. Stopped in about 0.1 s it pushes about 144 kN, peaking near twice that.
At bumper height (0.5 m) that is about 72 to 144 kN·m at the base (*derived*). So a sapling goes at walking pace, a
0.3 m trunk goes at about 40 km/h, and a 0.6 m mahogany needs about 8× the moment: a truck at speed, or never. That
agrees with the game's present native result (0.3 m breaks at 40 km/h, 0.7 m stops the car), so the formula can
replace the 0.6 m cut-off without changing the feel.

**In Rapier.** Give each trunk collider a contact-force event threshold of `M_crit / h_hit` (h_hit ≈ 0.5 m for cars).
Rapier sums the contact force magnitudes per collider pair and fires an event once the sum passes the threshold
([Rapier docs](https://rapier.rs:443/docs/user_guides/rust/advanced_collision_detection)). The event's contact height
then refines the check, and the cut goes at the contact height or a little above it.

**Bend before snap.** For trees within the near ring, the standing tree is a body on a spherical joint at its foot,
with a motor (a PD spring: "stiffness" and "damping" ([Rapier joints](https://rapier.rs/docs/user_guides/rust/joints))).
Its stiffness comes from the cantilever k = 3EI/L³, with E about 8 to 11 GPa ([vriksai](https://vriksai.com/reference/strength-properties)).
`ImpulseJoint.impulses` exposes the joint's impulse ([docs.rs](https://docs.rs/rapier3d/latest/rapier3d/dynamics/struct.ImpulseJoint.html)).
When impulse/dt × lever passes M_crit, the game removes the joint and the tree falls. Rapier has no built-in break
force, so the game checks this itself. Damp it heavily, to avoid SnowRunner's spring that flings the truck. A tree
that does not break keeps the present shader sway.

**Mass.** Volume ≈ 0.5·(π/4)D²H, with 0.5 as the stem's form factor, and green density ≈ SG × (1 + moisture). For
mango, SG 0.51 at about 85 % moisture gives about 950 kg/m³ (*derived*). A 0.3 m × 12 m trunk is about 0.42 m³, about
400 kg, plus a crown of about 25 %. The crown mass is set at the limb pivots so the fall tips slowly, as the present
damped hinge already does.

**Wind.** Trees break at about 42 m/s whatever their species or size ([Virot et al., PRE 93, 023001](https://link.aps.org/doi/10.1103/PhysRevE.93.023001),
[Physics World](https://physicsworld.com/a/trees-break-at-fixed-wind-speed-irrespective-of-size-or-species/)). The claim
is disputed ([comment](https://researchportal.ip-paris.fr/en/publications/comment-on-critical-wind-speed-at-which-trees-break/)).
Accra's weather does not reach that, so wind drops leaves, twigs and ripe fruit, and breaks trunks only in an authored
storm.

**Cost per body.** Rapier 3D took about 20.6 ms for a 10k-body pyramid
([godot-rapier](https://godot.rapier.rs/docs/documentation/performance)), about 2 µs per body when stacked and in
contact (*derived*). Bevy measured about 4.1 ms per step at 10k colliders
([bevy_phys_profile](https://github.com/sorseg/bevy_phys_profile)). Sleeping bodies are skipped until an awake body
touches them ([Rapier sleeping](https://rapier.rs/docs/user_guides/rust/rigid_body_sleeping/)). About 100 awake debris
bodies cost about 0.1 to 0.2 ms of the physics worker's step (*derived*), off the main thread.

## 4. Fruit

**Placement.** SpeedTree places fruit as Mesh generators on branches, with the branch deforming the mesh, or at Target
points ([Unity SpeedTree docs](https://docs.unity3d.com/speedtree-modeler/manual/mesh-generator.html)). Placing fruit
procedurally with L-systems is described as new research ([EG CGVC 2024](https://diglib.eg.org/bitstream/handle/10.2312/cgvc20241218/cgvc20241218.pdf)).
I found no game that documents its method. For us: the bake writes **fruit sites** per model (up to 128: a point, a
hang direction, a limb id). A plant's seed, its 6 bytes hashed, picks which sites carry fruit and how ripe each is. Per
tree that costs no memory and is always the same.

**How many.** A mature mango gives 100 to 150 kg a year ([UF/IFAS](https://ask.ifas.ufl.edu/publication/mg216)). At
an assumed 0.3 to 0.4 kg a fruit that is 250 to 500 a season, so 40 to 120 hanging at a time is plausible. A coconut
palm makes about one bunch a month, about 14 a year, with 5 to 15 nuts a bunch
([Tetra Pak handbook](https://coconuthandbook.tetrapak.com/chapter/harvesting-and-post-harvest-management)): 3 to 5
bunches up at once, 20 to 50 nuts. A banana plant carries one bunch.

**Drawing.** One instanced draw per fruit kind (mango, orange, coconut, banana bunch) per LOD, from a list the
vegetation worker builds per chunk and the page only copies. Fruit is drawn near only and goes to nothing by
`Quality.fade`; beyond that the crown's own texture carries painted fruit speckles. Impostors need no geometry, the
way GTA V's distant shrubs are plain sprites ([Game Developer](https://www.gamedeveloper.com/game-platforms/grand-theft-game-design-part-1---props)).
Fruit casts no shadow below Ultra.

**Wind.** A pendulum per fruit in the vertex shader. Its pivot (the stalk top) moves with the limb's own wind sway.
On top of that sits a lagged swing θ = A·sin(ωt + φ), with ω = √(g/L) and φ from the site hash. A mango stalk of
10 cm gives T ≈ 0.63 s; a coconut bunch at about 0.5 m gives about 1.4 s (*derived*). A tree's shake event raises A
for a second.

**Falling.** On a shake or break, pick k fruit near the hit from that tree's sites. Mark them dropped in the broken
tree's entry (a 128-bit mask; for a shaken tree that stays standing, a small separate ring). Spawn them as spheres or
capsules from a fixed pool. When they sleep after about 20 s, keep them as static instances until the pool needs the
slot. BotW treats knocked-down fruit as its own pickups ([Zelda Wiki](https://zeldawiki.wiki/wiki/Trees)). A falling
coconut (1 to 2 kg) should hit a car or a person through the existing impact sound and damage paths.

## 5. Recommendation

**Data, decided once in the bake** (six models, about 10 kB in all, *derived*):
- Per model: the trunk skeleton, about 8 segments with height and radius each.
- Up to 31 limbs, each with pivot, direction, base radius, mass, and a contiguous index range.
- A limb id byte per vertex.
- Up to 128 fruit sites.
- The species' green MOR and density, the cap mesh, and one fruit mesh per kind at two LODs.

Nothing is added per tree; the 6-byte placement and its hash supply the rest.

**At run time:**
- One broken-tree table, made of the uniform list extended to state, cutY, limb mask and fruit mask.
- The edit ring (256 × about 20 bytes) for persistence.
- Fixed Rapier pools in the game's physics worker.
- Breaking uses M_crit = (π/32)·MOR·D³ against the contact-force event. The cut goes at the hit height, a cap on each
  side.
- A limb breaks when it is hit directly (by a car roof, a truck or a blast) and its own M_crit is passed, or as the tree
  lands, from its impact impulse.

**Pools and features by preset** (the `Quality.treeBreak` field this would add):

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Broken trees live (bodies) | 8, falls as the present damped hinge | 16 | 32 | 32 |
| Cut at hit height + caps | yes (no limb loss) | yes | yes | yes |
| Bend before snap (jointed) | no | no | near 2 trees | near 4 trees |
| Flying limbs (bodies) | 0 | 8 | 24 | 48 |
| Leaf/splinter particles per break | 0 | 32 | 96 | 192 |
| Fruit meshes drawn to | none (painted) | 30 m, ≤2k | 60 m, ≤6k | 90 m, ≤12k |
| Falling fruit bodies | 0 | 8 | 32 | 64 |

On **Low** a tree snaps with no physics debris: the cut swap, a fall along the present damped hinge, then a static
collider. The stump and log are kept in the ring.

**Expected cost, to be measured before and after with `perf-measure`:**
- *Nothing broken*: the present two uniform tests per vertex, plus the fruit draws. On High that is about 6k
  instances × about 40 triangles, about 0.24 M triangles (*derived*), in 4 to 8 draws. The fruit pendulum adds about
  10 ALU a vertex.
- *Worst case on High*: 32 cut trees (64 instances + 64 caps), 24 limbs, 32 fruit, 96 particles. That is about 130
  extra draws if each piece is drawn alone, or about 6 if they are grouped by model with an instance buffer, which they
  should be.
- *Physics*: about 90 awake bodies, about 0.1 to 0.2 ms of the physics worker's step, and nothing on the main thread.
- The frame loop does not allocate: pools are made at load.

Build in this order, measuring each step:
1. Cut at height plus caps, replacing the whole-tree tip (no new cost).
2. The MOR threshold.
3. Fruit drawing and wind.
4. Limbs.
5. Falling fruit.
6. Bend-before-snap last, only if the plain snap looks wrong in the look check.
