# The GTA V playbook

What GTA V does to hold its picture on modest hardware, why each thing works, and what it is in this game. The GTA V
side is from public sources: frame-capture studies of its renderer and the modding community's documentation of its
file formats. It is a description of approach, not of code. "Here" says whether the equivalent exists (and where),
is planned, or is not built.

The pattern to notice: almost none of this is rendering cleverness. It is bookkeeping, done everywhere and decided
offline.

Contents: content and reuse, level of detail, streaming and memory, visibility, lighting and shading, simulation,
frame pacing, what it means for a new feature.

## Content and reuse

| GTA V | Why it works | Here |
|---|---|---|
| **Archetypes and placements are separate files.** A model definition (geometry, textures, LOD distance, bounds) exists once; map files hold placements that refer to it by name with a position and rotation | A lamp post is paid for once in memory and once in the artist's time, however many stand in the city. Placements are a few dozen bytes | Street furniture: one `InstancedMesh` per model in `src/render/props.ts`, placements from the pipeline. The rule for everything new (`reuse-and-placement.md`) |
| **Texture dictionaries are shared**, with parent dictionaries holding what many models use | A brick texture is in memory once. Draws with the same textures batch | Texture arrays for ground and roads (KTX2); one material per surface family. New models draw from these |
| **Buildings are assembled from repeated pieces** where they can be, with unique geometry only for landmarks | Fewer unique triangles to store, load and draw; instancing | Authored buildings place small parts along facade runs; landmarks are separate Blender models. Parts as shared archetypes is the direction |
| **Props carry variation as data**: tint palettes, a few texture variants | Variety without new models or materials | Per-instance colour (`aTint`), seeded choices from `hash32` |
| **Interiors are faked from outside** (lit windows, shallow rooms) unless the player can enter | A city of real interiors is a second city | Interior mapping in the authored glass shader: a room box per pane |

## Level of detail

| GTA V | Why it works | Here |
|---|---|---|
| **Every object is in a LOD hierarchy**: the detailed model, a low model, and several levels of "super low" models in which many buildings merge into one mesh covering a block, then a district. Each child names its parent and a switch distance | The number of objects drawn stays roughly constant however far you can see: far away, one object stands for hundreds | LOD0 detail, LOD1 shells merged per chunk, far blocks, the built-up carpet on the 40 km ring (`docs/ARCHITECTURE.md` §7.4) |
| **Switch distances are per object**, scaled by a global setting | Big things hold detail longer than small things; one slider scales the lot for weaker hardware | `lod0Radius`, `heroDetailR`, `roadRadius`, `splatFar` per preset. Choice by size on screen is the rule for new things |
| **LOD changes fade through a dither pattern**, which the anti-aliasing smooths | No blending, no sorting, no pop, and the surface keeps writing depth | The screen-door fade (`streamFade`, `uFadeR`) under FXAA |
| **Distant vegetation is flat cards and merged canopies**; near vegetation is instanced | Trees are the highest triangle count per square metre in any city | Planned for M8: instanced species near, impostors far |
| **Shadows are drawn from lower LODs**, and small objects do not cast in far cascades | The shadow pass draws the city again, several times | LOD1 shells cast; small casters only in the nearest two cascades |
| **Collision geometry is separate and simpler**, streamed by its own rules | Physics does not need render detail, and must not change with graphics settings | Planned: a BVH per chunk over the LOD1 shells; the terrain is sampled analytically |

## Streaming and memory

| GTA V | Why it works | Here |
|---|---|---|
| **The map is cut into sections that load around the player** and unload behind, with the far LOD levels always resident | Memory holds a neighbourhood in detail and the rest as stand-ins | 500 m chunks, `minLoadRadius` to `maxLoadRadius`, the overview and ring always loaded |
| **Requests are prioritised** by distance and direction of travel, and stale ones are dropped | The disc or disk is slower than the car; what is ahead must win | Priority by distance, frustum and time to arrival; cancellation in `src/workers/pool.ts` |
| **Fixed-size pools** for every kind of object, sized by configuration | No allocation while playing, no fragmentation, and a hard ceiling that makes overload a design choice (what to drop) instead of a crash | Caps in `Quality`. Fixed arrays for simulation. An explicit drop rule for every pool is the rule for new systems |
| **Textures stream by mip level**: the small mips of everything nearby are resident, the large ones come in for what is close | Texture memory follows what is on screen | Not built. Texture arrays are loaded whole after the city is flyable. A candidate if GPU memory becomes the limit on Low |
| **What can be computed is not stored** per placement, and what is stored is quantised | Map data stays small enough to load fast | Delta-encoded packs; meshes regenerated from seeds rather than cached |

## Visibility

| GTA V | Why it works | Here |
|---|---|---|
| **Frustum culling over a spatial structure**, per map section before per object | Most of the world is rejected in a few tests | Per chunk, with bounds computed in the worker |
| **Occluders authored into the map**: simple boxes and low-poly shapes for big buildings and hills, rasterised on the CPU into a small depth buffer; objects behind them are not drawn | In a city, most of what is in the frustum is behind the next building. No GPU queries, no latency | **Not built.** The candidate when street-level frames are draw-bound: boxes from the pipeline's building blocks, rasterised in Rust (`SKILL.md`, "Culling, in order") |
| **Interiors use rooms and portals** | Nothing outside the visible doorways is considered | No interiors |
| **Reflections draw far less than the main view**: a low-resolution environment map built from the lowest LODs only | Nobody can see detail in a reflection on a car door | One probe per 400 m cell, drawn once and kept, for the authored glass; screen-space reflections only on Ultra |

## Lighting and shading

| GTA V | Why it works | Here |
|---|---|---|
| **Deferred shading**: geometry writes its surface properties once; lighting is done per screen pixel | The cost of a light is the pixels it touches, not the geometry in the scene, so a street of lamps is affordable | Forward rendering (three.js) with a post chain. So real lights per pixel are not affordable here, and the night is built another way: next row |
| **Thousands of distant lights are sprites**, not lights: a point per street lamp and window cluster, placed offline, drawn as tiny quads | The far city at night is the cheapest thing in the frame | The night light texture painted from pipeline data, instanced emissive lamp heads, light pools as screen-space volumes |
| **Distant traffic at night is a stream of light points** following the roads, generated from road data, with no vehicles behind them | Thousands of "cars" for the cost of a particle system | Planned for M9: lights flowing along major roads in the shader, from the lane axes |
| **Sun shadows in a few cascades in one texture**, fitted to the view, with the far ones cheaper | One shadow system for the whole world, with resolution where the camera is | N cascades in one atlas; because this city is static, far cascades are also redrawn only in turn (`sunShadow.ts`) |
| **Expensive screen effects run at reduced resolution** (ambient occlusion at half size, then blurred; soft effects on small buffers) | Soft things do not need full resolution, and cost goes with the square | N8AO at half resolution, the sky at 0.75, the ocean at 0.5 to 1 |
| **The stencil buffer tags kinds of pixel** (sky, terrain, characters, vehicles) so later passes touch only the kinds they apply to | Full-screen passes that skip most of the screen | The sky scissors to its rows; the drains use the stencil. A general pixel-class mask is not built, and is the tool to reach for when a pass should skip the sky or the city |
| **Time of day and weather are one table of numbers** interpolated over the day: fog, sun colour, exposure, grade | One shader for every hour and every weather. Nothing recompiles when the sun moves | Day and night looks as uniform sets. Keep new time-of-day or weather features as numbers in a table, never as shader variants |
| **Anti-aliasing is a cheap post filter** on the weaker settings | A fraction of the cost of multisampling a deferred scene | FXAA, chosen by measurement |

## Simulation

| GTA V | Why it works | Here |
|---|---|---|
| **Ambient population exists only around the player.** Vehicles and pedestrians are created just out of sight ahead and removed behind, from density tables by zone and time of day | The city feels full everywhere and is populated in one place | Planned for M9, with caps per preset (150 to 1,000 vehicles) |
| **Vehicle physics has levels**: full rigid-body near the player; a "dummy" level that follows the road with simplified dynamics; a still simpler level beyond | Full physics for hundreds of cars is impossible; nobody can tell at 150 m | The tiers in `SKILL.md`: full, rails, flow |
| **AI thinks at a rate set by distance and importance**, spread across frames | Decisions do not need 30 Hz, and never all in the same frame | Staggered updates by index stride (`perf-rust-wasm`) |
| **Roads, lanes, junction rules and pedestrian spots are precomputed data**, not found at run time | Path-finding for traffic becomes following a list | Lane axes and signal sites from the pipeline; `Signals.ahead` is a lookup |
| **Animation detail drops with distance**: fewer bones, lower update rates, then none | Skinning is per vertex per character | To do with M9: animation in the vertex shader from a per-instance phase |
| **Fixed pools for peds, vehicles, objects**, with the least important removed first when full | The worst case is designed, not discovered | Caps in `Quality`, fixed arrays in Rust |

## Frame pacing

| GTA V | Why it works | Here |
|---|---|---|
| **Consoles lock to an even rate** below what the hardware could sometimes reach | Even frames look smoother than a higher rate that wobbles | The pacing rule in `perf-gate` (`references/adaptive-quality.md`): the screen's rate, or exactly half of it |
| **Settings scale ranges and densities first**: draw distance, population density, shadow distance, reflection quality | The picture stays whole; it is detailed less far out | The degradation order in the same file |

## What it means for a new feature

Before building, place the feature in this table:

1. **What is its archetype, and what is a placement?** If every instance is unique geometry, find the repeated
   part.
2. **What are its rungs?** Near, mid, far, none, and what it merges into at distance.
3. **What decides it offline?** The pipeline ships ids, classes and placements; the run time follows them.
4. **What is its pool and its cap on each preset, and what goes first when full?**
5. **How is it lit and drawn at night without being a light?**
6. **If it moves: what are its simulation tiers, and where does it spawn and vanish?**
7. **What does it cost when it is off screen, behind a building, or 5 km away?** The answer should be nothing.
