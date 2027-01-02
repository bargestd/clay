# How game engines define what things are made of, and how people author it

Research report, 27 Dec 2026. Every linked page was opened. "Unverified" marks what has no opened source. "Community"
marks what comes from modders, not the studio. "Inference" marks our own reading.

## The short version

No engine studied has one form that says everything about an object. They split it into layers:

1. **A material** ("wood", "sheet metal"): friction, bounce, density, and a name for what kind of surface it is.
2. **An effects table**: when this kind of surface is stepped on, hit, scraped or shot, play this sound, dust and decal.
3. **A breaking recipe** on the object: how much it takes, what it breaks into, how pieces are cleaned up.
4. **A special solver** for what is not rigid (cloth, flesh, water, vehicles), each with settings of its own.

A single panel over all four would be better than what these engines give their users. The data underneath should stay in
these layers, because they are reused at different rates: one "wood" serves thousands of objects.

## 1. Unreal Engine 5

### The material

| Group | Fields |
|---|---|
| Contact | friction, static friction, restitution, combine mode for each, minimum friction impulse |
| Mass | density (g/cm³), raise mass to power (for hollow things) |
| Rest | linear and angular sleep thresholds, sleep counter |
| Softness | soft collision mode and thickness |
| Breaking | strength (tensile, compression, shear), damage modifier |
| Meaning | surface type, debug colour |

Source: [PhysicalMaterial, Python API](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PhysicalMaterial).
Strength is in megapascals ([PhysicalMaterialStrength](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PhysicalMaterialStrength)).
The material also carries tyre friction scales, and combining defaults to the average of the two
([reference](https://dev.epicgames.com/documentation/en-us/unreal-engine/physical-materials-reference-for-unreal-engine)).

The **surface type** is only a label from a project-wide list. Epic's own pages disagree on its length:
[30](https://dev.epicgames.com/documentation/en-us/unreal-engine/physical-materials-reference-for-unreal-engine) or
[62](https://dev.epicgames.com/documentation/en-us/unreal-engine/physical-materials-user-guide-for-unreal-engine).

### Where it hangs, and which one wins

It can be set on a render material, a material instance, a static mesh, or each body of a character's physics asset. The
winner depends on the kind of collision query
([user guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/physical-materials-user-guide-for-unreal-engine)):

| Query | First | Otherwise |
|---|---|---|
| Simple shape | override on the placed actor | the mesh's or body's simple collision material |
| Triangles ("complex") | the render material's physical material | n/a |

The guide's text is inconsistent about whether the actor override reaches triangle queries: it lists it in the precedence,
then says the override does not affect complex traces. That confusion is itself a finding.

**Masks** give one mesh several materials by painting. The setup is a texture of up to eight fixed colours, a mask asset, a
physical material per colour, a checkbox on the mesh, and triangle tracing
([forum guide](https://forums.unrealengine.com/t/physical-material-masks/156605)). Users there report scarce documentation,
changes needing an editor restart, and crashes when displaying masks in 5.1 to 5.3.

### From surface to footstep

- Epic's tutorial: an animation event traces down, reads the physical material, looks it up in a data asset mapping
  material to sound, and falls back to a default. New surfaces need no code
  ([tutorial](https://dev.epicgames.com/documentation/en-us/unreal-engine/artist-11-add-footstep-sounds-to-a-character)).
- Lyra adds a step: surface type maps to a gameplay tag, the tag joins a set of contexts, and the effects library is chosen
  from the set ([generated source reference, third-party](https://indxzero.github.io/ue544cvarwiki/articles/surfacetypetocontextmap)).
  Epic's own Lyra page for this was not found.
- An experimental [SurfaceEffects plugin](https://dev.epicgames.com/documentation/unreal-engine/API/PluginIndex/SurfaceEffects)
  now exists, described as context-driven. It has no usable documentation yet.

### Breaking: Geometry Collections

A mesh is fractured in the editor into pieces grouped in **clusters**. A **connection graph** links neighbours, and a link
breaks when an impulse exceeds its limit; force fields can weaken links
([overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/destruction-overview)).

| Setting | Meaning |
|---|---|
| Damage model | thresholds typed per cluster level, or derived from [material strength and connectivity](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Chaos/EDamageModelTypeEnum) |
| Damage threshold | per level, or per piece size |
| Use material damage modifiers | the material scales the typed thresholds |
| Density from physics material | mass comes from the material |
| Remove on sleep, removal duration | pieces shrink away once at rest |

Source: [UGeometryCollection](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/GeometryCollectionEngine/UGeometryCollection).

**The gap:** a developer wanted roof tiles, wood and stone in one building to break at different strengths. Epic staff
answered that a collection supports one physical material, with no easy threshold per piece or per material; splitting the
building into several collections in one cluster group is a valid workaround
([thread](https://forums.unrealengine.com/t/best-way-to-configure-a-geometry-collection-to-allow-for-different-damage-thresholds/2404784)).

### Not rigid

- **Cloth** has its own density, stiffnesses, friction and drag
  ([UChaosClothConfig](https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/ChaosCloth/UChaosClothConfig)).
- **Flesh** turns a mesh into tetrahedra, authored in a node graph. Epic calls live simulation expensive and pairs a coarse
  live mesh with cached results ([overview](https://dev.epicgames.com/documentation/unreal-engine/chaos-flesh-overview)).
- **Buoyancy** approximates a body by spheres with a hand-set coefficient. The page does not mention density or physical
  materials, so a heavy material does not sink by itself (inference). `r.Water.DebugBuoyancy 1` draws the spheres
  ([buoyancy](https://dev.epicgames.com/documentation/en-us/unreal-engine/water-buoyancy-component-in-unreal-engine)).

## 2. Unity, Godot, O3DE, Roblox

| Engine | On the material | Missing or notable |
|---|---|---|
| [Unity](https://docs.unity.com/en-us/engine/6000.0/manual/physics-section/physics-overview/collision-section/collider-surfaces/class-physics-material) | dynamic and static friction, bounciness, two combine modes | no density, sound, surface kind or strength |
| [Godot](https://docs.godotengine.org/en/4.8/classes/class_physicsmaterial.html) | friction, bounce, rough, absorbent | the same gaps |
| [O3DE](https://docs.o3de.org/docs/user-guide/interactivity/physics/nvidia-physx/materials) | friction, restitution, density, compliant contact, debug colour | materials per face on triangle meshes |
| [Roblox](https://create.roblox.com/docs/reference/engine/datatypes/PhysicalProperties.md) | density, friction, elasticity, a weight for each of the last two, acoustic absorption | physics and look share one material |

When two Unity materials ask for different combine modes, the order is
[Maximum, Multiply, Minimum, Average](https://docs.unity.com/en-us/engine/current/manual/physics-section/physics-overview/collision-section/collider-surfaces/combine).

**What teams bolt on.** A Unity collider holds one physics material, so submeshes cannot differ; the advice is to split the
mesh or build extra colliders ([forum](https://discussions.unity.com/t/is-it-possible-to-apply-different-physics-materials-to-various-submeshes/236395)).
Two add-ons show the usual fixes:

- One open-source manager looks the surface up **from the albedo texture** under the hit triangle, blends terrain layers by
  weight, and has a default surface ([source](https://raw.githubusercontent.com/llamacademy/surface-manager/main/Assets/Scripts/SurfaceManager.cs)).
- Impact CFX maps physics materials to its own ([manager](https://roadturtlegames.com/impact-cfx/documentation/impact-cfx-manager))
  and chooses effects by **tags** with include, exclude and fallback lists rather than a full grid
  ([materials](https://roadturtlegames.com/impact-cfx/documentation/materials)).

**Roblox has the clearest inheritance found.** Four levels, most specific first: the part's own values, the custom
material's, the global override's, the base material's. Custom materials inherit physics from their base, and there is a paint
tool for applying them ([materials](https://create.roblox.com/docs/parts/materials.md)).

## 3. Source: the classic single table

One text entry per surface holds physics, sound and gameplay together
([Valve's header](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/public/vphysics_interface.h)):

| Group | Fields |
|---|---|
| Physics | friction, elasticity, density (kg/m³), thickness (for sheet materials), dampening |
| Audio character | reflectivity, hardness factor, roughness factor |
| Audio thresholds | rough, hard, hard velocity |
| Sounds | step left/right, impact soft/hard, scrape smooth/rough, bullet, rolling, break, strain |
| Gameplay | max speed factor, jump factor, game material code, climbable |

Two ideas here are worth a lot:

- **No pair table.** Each surface has its own hardness and roughness, and thresholds pick between its own soft and hard, or
  smooth and rough, sounds. A hard impact needs both enough hardness and enough speed (same header).
- **Material per triangle.** Each collision triangle stores a 7-bit material index (same header).

The [srctools parser](https://srctools.readthedocs.io/en/latest/modules/surfaceprop.html) shows entries reading properties
from a parent and a "default" always existing. Valve's own wiki refused our fetch, so its exact wording on `base` is
**unverified**.

**Breaking is a second table**, `propdata.txt`, referenced by the model
([Valve's code](https://raw.githubusercontent.com/ValveSoftware/source-sdk-2013/master/src/game/shared/props_shared.cpp)):

| Key | Does |
|---|---|
| `base` | applies the parent first; the child's keys replace only what they name |
| `health` | how much it takes |
| `dmg.bullets`, `dmg.club`, `dmg.explosive` | multiplier per kind of damage |
| `explosive_damage`, `explosive_radius` | what it does when it goes |
| `breakable_model`, `breakable_count` | a shared family of chunks, used when the model has no pieces of its own |
| `fire_interactions` | flammable, explosion-resistant, ignites at half health |

The code warns, naming the model, when `base` matches nothing. It sizes chunks from the bounding box, and console settings
can cap pieces per break and per frame. Two "override" entity classes skip
the table's health and explosion values, so the placed thing's own values stand (inference): a per-instance override.

**Source 2**, seen through s&box (that link between the two is from general knowledge, unverified): a surface asset has a base surface, friction, elasticity, density, rolling resistance,
bounce threshold, drag when submerged, sounds, impact and scrape effects, splatter decals, common prefabs and tags
([Surface API](https://sbox.game/api/Sandbox.Surface.md)). It is the old table turned into an asset.

## 4. CryEngine: the matrix

**Surface types** hold friction, elasticity, a pierceability number from 0 to 15, and breakage: break energy, hit points, hole
size, shard density, piece lifetime, crack decals, particles. **Material Effects** is a separate grid with a row and a column
per surface type; each cell names an effect with sound, decal and particles. The grid must be edited in Excel. The manual
lists as a known issue that it breaks easily when row and column order drifts. `mfx_debug` checks the grid and `mfx_reload`
reloads it live ([manual](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1310761)).

It has five ways to break or bend, each fitting a kind of object
([Physical Breakage Systems](https://www.cryengine.com/docs/static/engines/cryengine-5/categories/23756813/pages/24282347)):

| System | Fits (examples are ours) |
|---|---|
| Breakable joints: parts held until a joint must pass on too much impulse | furniture, sheds, signs |
| Boolean subtraction: a cut shape taken out of the mesh | tree trunks, concrete |
| Planar breaking: a jittered grid of shards | glass, boards |
| Cloth slicing | tarpaulins, flags |
| Deformable: a soft skeleton wakes only on a strong impulse, runs a few frames, then reshapes the mesh | car panels, sheet metal |

The last is the most useful pattern for dents: nothing is spent until a hard hit.

## 5. GTA V (community-sourced throughout)

A modder's file reader lists the columns of the game's `materials.dat`
([CodeWalker source](https://raw.githubusercontent.com/dexyfex/CodeWalker/master/CodeWalker.Core/GameFiles/Resources/Bounds.cs)):

| Group | Columns |
|---|---|
| Physics | friction, elasticity, density, softness |
| Tyres | tyre grip, wet grip, tyre drag, top speed multiplier, heats tyre |
| Bullets | penetration resistance, see through, shoot through, shoot-through effect |
| Feedback | effects group, disturbance type, rumble profile, noisiness, weapon reaction, no decal, porous |

What stands out, all from the same source:

- **Many materials, fewer effects.** Each material names an *effects group*; effects and debug colour hang off the group.
- **The collision mesh carries more than a material.** Each entry packs an 8-bit material, a procedural id, room id,
  pedestrian density and flags. The procedural id spawns things such as street litter
  ([Sollumz](https://docs.sollumz.org/documentation/collisions.ybn)).
- **Separate collision for separate jobs**: ordinary, a finer one for bullets, one for procedural spawning (same page).

**Fragments** are the breakable objects. Each separable part has a bone, a collision and a strength; −1 means it never
comes off but still swings ([bone physics](https://docs.sollumz.org/documentation/fragments.yft/bone-physics),
[prop setup](https://docs.sollumz.org/documentation/fragments.yft/prop-setup)). The modding tool computes each part's mass from
material density times volume ([collision physics](https://docs.sollumz.org/documentation/fragments.yft/collision-physics)).

**Vehicles** add a handling sheet: mass, percent submerged, separate multipliers for collision, weapon, deformation and
engine damage, and how strongly material grip affects traction
([HandlingData](https://nitanmarcel.github.io/scripthookvdotnet/scripting_v3/GTA.HandlingData.html)). Dent radius and depth
live in a different file ([guide](https://eddlm.github.io/Handling-Tools/guide)).

## 6. Three others with something distinct

- **Teardown** ties material to a palette slot and ranks 13 materials from soft to unbreakable, with a table of which tool
  affects which ([modding guide](https://teardowngame.com/modding/)). A blast is three radii, for soft, medium and hard
  ([API](https://teardowngame.com/modding/api.html)). Anyone can understand it at a glance.
- **Breath of the Wild** keeps state apart from movement. Elements (fire, water, ice, wind, electricity) change materials and
  each other; materials never change each other ([GDC 2017 report](https://www.thumbsticks.com/gdc-17-breath-of-the-wild-science-lies)).
  Wet, burning and electrified need no pair table.
- **Battlefield 6** picks destruction effects from the object's visual material and drives audio with the same parameters
  ([EA](https://www.ea.com/en/news/how-battlefield-6-redefined-destruction)). Frostbite had earlier dropped per-part UV damage
  masks because authoring was too slow; artists place spheres instead
  ([SIGGRAPH 2010 slides](https://www.slideshare.net/DICEStudio/siggraph10-arrdestruction-maskinginfrostbite2)).

## 7. Sound

- **The Force Unleashed** reduced over 300 simulation materials to about 30 *sound materials*. Its rigid-body side used a
  spreadsheet grid, and one hit could layer a source sound, a target sound and a pair-specific sound, in small, medium and
  large ([article](https://designingsound.org/2010/04/14/audio-implementation-greats-7-physics-audio-part-2/)).
- **Tears of the Kingdom** gives an object no dedicated sound: a wagon is its wheels, frame and chains together, shaped by
  size and material ([Game Developer](https://www.gamedeveloper.com/audio/tears-of-the-kingdom-s-sound-designers-unintentionally-made-a-physics-engine-for-sound-)).
- **Middleware pattern**: three events per effect (hit, slide loop, roll loop) plus a normalised 0 to 1 intensity, with a
  voice pool, stealing and a per-frame queue ([Impact CFX with Wwise](https://roadturtlegames.com/impact-cfx/documentation/wwise)).
- **Modal impact**: a recorded hit is analysed into resonant modes and varied live. It used less memory than many clips and
  shipped in Crackdown 2 ([Microsoft Research](https://www.microsoft.com/en-us/research/?p=186041)).
- **Unverified**: Wwise switches, Impacter and SoundSeed Impact (Audiokinetic refused our fetch), FMOD parameters (the page
  came back empty), and any first-party Unreal modal impact feature (none found).

## 8. Schema questions, answered

| Question | What the engines do | Reading |
|---|---|---|
| Inheritance | Roblox four levels; Source `base` with only the changed keys | copy both |
| Several materials on one object | per triangle (Source, GTA, O3DE); per body (Unreal characters); painted mask (Unreal) | per part first, per triangle for big static meshes; skip masks |
| Pair table or per material | grid (CryEngine, Force Unleashed); per material plus thresholds (Source); tags (Impact CFX) | per material, with a short list of pair exceptions |
| How contact numbers mix | average by default, with a documented order on conflict | one rule for the whole game |
| Liquid | a separate system everywhere we looked, never a surface setting (inference) | a "kind" that picks the solver |

**Instances that come alive.** Unreal users are told to remove the instance and spawn a real physics mesh in its place
([forum](https://forums.unrealengine.com/t/hierarchical-instanced-static-mesh-destroying-instances-having-gravity-applied/2077964)).
Epic built a system whose API can turn an actor [back into a lightweight instance](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LightWeightInstanceBlueprintFunctionLibrary),
but a forum member reports it is [no longer supported](https://forums.unrealengine.com/t/are-lightweightinstances-still-supported/2706961),
with no Epic statement there. No source found describes the return trip well; treat it as ours to design.

**Our engine, Rapier.** Density or mass gives the rest from the shape; there is one friction number, not two; dynamic triangle
meshes are discouraged ([colliders](https://rapier.rs/docs/user_guides/javascript/colliders)). Force events are opt-in
per collider with a threshold, which suits both "did it break" and "how loud"
([events](https://rapier.rs/docs/user_guides/javascript/advanced_collision_detection_js)). A material per triangle is not
covered on either page.

## 9. The authoring experience

**A typical Unreal session** (assembled from the pages above): make a physical material; name a surface type in project
settings; assign it on the render material and again on the mesh's simple collision; fracture the mesh in another mode; set
thresholds there; map surface to sound in a data asset; press Play and hit it. That is six places for one object.

| Need | What exists |
|---|---|
| See materials in the world | O3DE and Unreal materials have a debug colour. Unreal's documented collision views colour by [object category](https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-modes-in-unreal-engine), not material; no such view was found |
| See what fired | CryEngine overlays each effect and can filter to one by name ([manual](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1310761)) |
| Find gaps | a community Unreal tool has a [missing physical materials scan](https://forums.unrealengine.com/t/project-optimise-tool-to-help-find-potential-problems-and-optimisations-in-your-projects/1251822) |
| Apply quickly | Roblox's [paint tool](https://create.roblox.com/docs/parts/materials.md) |

**Common complaints**

1. **Silent defaults.** Years of reports that hits return the default surface although a material was assigned
   ([thread](https://forums.unrealengine.com/t/physical-material-surface-type-problems/281606)).
2. **Two collisions, two answers.** Simple and triangle queries read different slots (section 1).
3. **One material per breakable** (section 1).
4. **Grids that rot** when edited by hand (section 4).
5. **Good numbers are hard to find.** The GTA tool's guide suggests copying them from a similar game model
   ([bone physics](https://docs.sollumz.org/documentation/fragments.yft/bone-physics)).

## What to copy, what to avoid

### Copy

1. **One material library, about 30 to 40 entries, with a parent each.** Children store only what differs. *Source `base`,
   Roblox, the Force Unleashed's 30.*
2. **Four levels, most specific wins: this placed thing, the asset or its part, the material, the parent.** Show beside each
   value where it came from, with a reset. *Roblox's order; the "where from" label answers complaints 1 and 2.*
3. **Default the material from what is already known** (the render material or generator kind), so built walls, roofs and
   roads get one with no work. *Unreal's render-material link, the Unity texture lookup, Battlefield 6.*
4. **Material per part, breaking strength per part.** Tin roof, block wall and glass on one house must differ. *Epic's
   one-material limit is the lesson; GTA's bone strength is the model.*
5. **Mass from density × volume, with a sheet thickness.** Hollow and sheet things are otherwise far too heavy. *Source
   thickness, Unreal's mass power, the GTA tool.*
6. **Sound per material by event** (step, soft and hard hit, scrape, roll, break, strain), chosen by hardness and speed; a hit
   plays both sides. **Pair exceptions are a short list**, not a grid. *Source thresholds, Force Unleashed layering, Impact CFX tags.*
7. **A hardness ladder in plain words** (soft, medium, hard, unbreakable) as the first control, real numbers under
   "Advanced". *Teardown.*
8. **"Kind" as the top choice**: rigid, sheet that dents, breakable, cloth, soft body, liquid, creature, vehicle. It decides
   which other fields show. *CryEngine's separate systems; Unreal's separate cloth, flesh and water settings.*
9. **State apart from material**: wet, burning and electrified as elements acting on materials. *Breath of the Wild.*
10. **Dents that cost nothing until a hard hit.** *CryEngine deformables.*
11. **Budgets in the schema**: pieces per break and per frame, lifetime, voice cap. *Source caps, Unreal removal, Impact CFX
    queue. This also fits our fixed cost per preset.*
12. **A test bench in the editor**: drop it, hit it at three speeds, drag it, shoot it, sink it, hear it, without leaving the
    panel. No engine page read shows one in a single place; it is the biggest gain for a non-specialist.
13. **A "colour by material" view with missing ones in a loud colour, and a list of everything on the default.** *O3DE's debug
    colour, the community scan, complaint 1.*
14. **A log of what fired**: click an impact, see both materials, the speed, the sound chosen and why. *CryEngine's overlay.*

### Avoid

1. **A full grid of every surface against every other.** At 40 materials that is 1,600 cells. *CryEngine's own known issue.*
2. **Different slots for simple and exact collision.** One lookup, one answer. *Unreal.*
3. **Falling back quietly.** Fall back, but show it. *Unreal threads; Source's named warning is the better habit.*
4. **Painted physics masks** as a first tool. *Unreal's eight colours and restarts.*
5. **Separate files for halves of one idea.** *GTA's dents and damage; Unreal's six places.*
6. **Real-unit strengths as the only control.** Megapascals mean little to an author. *Unreal's strength struct.*
7. **Live soft bodies for the crowd or traffic.** *Epic caches flesh for cost.*

## Not verified

- Valve's wiki text for surface properties and prop data (fetch refused); the SDK code was used instead.
- Wwise, FMOD and Unreal modal audio details (section 7).
- GTA V actual values and Rockstar's own tools: community reading only.
- Decima, Snowdrop and Red Dead Redemption 2: nothing primary found in this pass.
- How any shipped game returns a live prop to an instance.
