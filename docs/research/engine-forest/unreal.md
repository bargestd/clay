# What Unreal gives, as kinds and extension points

2 January 2027. Web research only. The Unreal pages that state a version say 5.9.

**How to read the evidence.** A link means the page was opened and read through a summarising fetch tool, not checked line by line.
† means only a search excerpt of that page was seen. **Unverified** means no source was opened. **Inference** means a conclusion drawn here.

**Short answer.** Unreal's strength is not its list of features. Nearly every feature is a *type* the user can make more of, its fields show in
the editor without extra work, and a plugin can add a new type beside Epic's own. Clouds are the instructive case: Unreal's own clouds are
easy to restyle, but there is no documented "cloud provider" slot, so a true replacement must reconnect shadows, sky capture and quality by
hand. Unity's HDRP does have that slot, and it is the better pattern to copy.

## A. Feature map

| Subsystem | What the user makes their own of | How it is replaced or extended |
|---|---|---|
| Gameplay framework | Game modes, pawns, controllers, characters | Subclass in C++ or Blueprint; the game mode names the classes used ([framework][gf]) |
| Actor and Component | Actors, as holders of components | Derive from `AActor`, attach components ([actors][actor]) |
| World Partition | Runtime grids, data layers, HLOD layers, streaming sources | Settings per actor and grid; builder commandlets and cell transformers ([WP][wp]) |
| Blueprints | Classes, as node graphs | Extend C++ base classes that programmers mark for Blueprint ([BP][bp]) |
| C++ modules | Code units with declared dependencies | `Build.cs`, module type, loading phase ([modules][mod]) |
| Materials | Materials, and functions shared in a library | Functions with typed inputs and outputs ([functions][mf]) |
| Material instances | Variants of one parent | Constant ones fixed before play, dynamic ones set while running ([instances][mi]) |
| Shared material values | Parameter collections | One Blueprint write reaches every material that reads it; at most two collections a material ([MPC][mpc]) |
| Niagara | Systems, emitters, modules | Own modules as graph or HLSL; data interfaces bring outside data in and can ship in plugins ([Niagara][nia]) |
| Sky Atmosphere | An atmosphere by its physical values | Sky expressions in materials; own unlit dome marked "Is Sky" ([sky][sky]) |
| Volumetric Clouds | A cloud layer and its Volume material | Change the material and component values ([clouds][vc]); see C |
| Post-process volumes | Places with their own look | Bounds or unbound, priority, blend radius and weight ([volumes][ppv]†) |
| Post-process materials | Own screen passes | Chosen insertion point, including replacing the tonemapper ([PP materials][ppm]) |
| Lights | Light functions | A material that masks a light; not on sky lights ([light functions][lf]) |
| Landscape | Sculpting brushes, edit layers | Stacked, reorderable Blueprint brushes ([brushes][lb]) |
| Foliage | Foliage types, from meshes or actors | Meshes are instanced; actors cost more ([foliage][fol]) |
| PCG | Graphs and own nodes | Subclass `UPCGBlueprintBaseElement`† ([API][pcgb]) or `UPCGSettings`† ([API][pcgs]); runtime generation round sources, with scheduling policies ([modes][pcgm]) |
| Animation Blueprint | Graphs, state machines, nodes | A node is two classes: a runtime struct and an editor class ([anim node][an]) |
| Control Rig | Rigs, controls, function libraries | Public functions, Python ([Control Rig][cr]) |
| Motion Matching | Schemas and databases | Choose channels and weights ([motion matching][mm]); own channel classes **unverified** |
| Sequencer | Sequences, event tracks, custom bindings | Bindings by Blueprint or class; Python ([Sequencer][seq]); own track types **unverified** |
| Chaos | Physical materials, fields, destruction | Fields readable by Niagara and materials; Dataflow graphs extended in C++ ([physics][phy]) |
| Enhanced Input | Actions, mapping contexts | Subclass modifiers and triggers ([input][inp]) |
| Behaviour Trees | Trees, tasks, decorators, services | Blueprint base class for each ([AIModule][aim]†) |
| StateTree | Trees, tasks, conditions, evaluators | Subclass Blueprint bases; a schema supplies context ([StateTree][st]) |
| EQS | Queries, generators, tests | Subclass `EnvQueryGenerator_BlueprintBase` ([EQS generators][eqs]†) |
| NavMesh, Smart Objects | Navigable worlds; activities AI can reserve | Only the overview was confirmed ([AI][ai]); extension classes **unverified** |
| Mass | Fragments (data), processors (logic), traits (bundles) | User writes all three; traits are picked in a config asset ([Mass][mass]) |
| MetaSounds | Sound graphs, presets | Graph inside graph; own nodes through a C++ API ([MetaSounds][ms]) |
| Submixes | Mix graph, effect chains | Effects added by plugins ([submixes][sub]) |
| UMG | Widget Blueprints | Made in a visual designer ([UMG][umg]) |
| CommonUI | Style assets, input routing | Layered plugin over UMG ([CommonUI][cui]) |
| Slate | Own UI in code | Framework used for custom interfaces ([Slate][sl]) |
| Data Assets | Own asset classes holding data | Subclass `UDataAsset` or `UPrimaryDataAsset` ([data assets][da]) |
| Data Tables | Tables by own row struct | CSV or JSON import and reimport ([tables][dt]) |
| Gameplay Tags | Own hierarchical words | Settings, tables or C++; queries combine them ([tags][tag]) |
| Gameplay Ability System | Abilities, attributes, effects, cues | Subclass abilities, tasks and calculations ([GAS][gas]) |
| Replication | Which state and calls cross the network | Mark properties and RPCs; the server is the authority ([network][net]) |
| Save games | Own save class | Derive from `USaveGame`; named slots, async ([saving][sav]) |
| Import (Interchange) | Import pipelines and stacks | Blueprint, C++ or Python; stacks per format ([Interchange][ic]) |
| Modelling, Geometry Script | Meshes; procedural mesh actors | Mesh function libraries for Blueprint and Python; Beta ([Geometry Script][gs], [Modeling Mode][mod2]) |
| Insights | Trace events and channels | Own typed events, off unless the channel is on ([tracing][tr]) |
| Automation tests | Unit, feature, screenshot tests | C++ or Blueprint ([tests][at]) |
| Packaging | Launch profiles | Cook by the book or on the fly ([build][pk]) |
| Scalability | Quality groups and levels | Project overrides the engine's ini ([scalability][sc]); own console variables can be flagged as scalability settings ([cvars][cv]) |
| Localisation | Text, string tables, targets | Localisation targets ([localisation][loc]) |
| Source control | Perforce and SVN built in ([source control][scm]) | Provider interface that others implement ([API][scp]†) |

**Pattern.** The user usually gets three levels: *tune* an instance, *compose* a graph, *write* a new node or class. A coder's new node becomes
an artist's new block.

## B. How extension works

**Plugins and modules.** A plugin holds code, content or both. Its descriptor lists modules, each typed: Runtime modules ship with the game,
Editor modules load only in the editor. Plugins state their dependencies, and the project file says which plugins are on. Dependencies go one
way: the project may depend on the engine, never the reverse ([plugins][pl]).

**Subsystems.** Subclass one of the listed types (engine, editor, game instance, local player) and the engine creates and destroys it with its
owner. Epic's stated gain is not having to override engine classes. They reach Blueprint and Python without extra work ([subsystems][ss]).
A world-lifetime subsystem also exists, but was **unverified** here because the page read did not list it.

**Reflection: one declaration, many results.** A `UPROPERTY` line states whether a field can be edited, whether graphs may read or write it,
whether it is saved, and whether it is replicated; metadata gives ranges and names ([properties][up]). This is the most important foundation:
editor, graphs, saving and network all read the same declaration.

**Details customisation.** The panel is automatic. A developer may replace part of it per class or per struct, and what they leave alone keeps
its standard form ([details][det]).

**Editor scripting.** Python sees what is exposed to Blueprint, so a plugin's functions appear there too. It is editor-only and marked
experimental ([Python][py]). Editor Utility Widgets let users build editor tabs from ordinary UI widgets; marked Beta ([utility widgets][euw]).

**Own asset types.** An asset class, a `UFactory` to create it, and an asset definition giving its name, colour and category ([tutorial][ca]†,
[API][ad]†). A custom editor window belongs in an editor module so that it does not ship ([tutorial][ca2]†).

**Drawing.**

- *Scene View Extensions* are classes called at set points in the frame. Confirmed hooks include just before the base pass ([hook][pre]) and
  subscription to named post-processing passes ([subscribe][sub2]): before and after depth of field, motion blur, tonemap and others
  ([enum][epp]). Each decides whether it is active this frame ([base class][sveb]).
- *Render Dependency Graph*: each pass declares what it reads and writes. From that the engine derives order, resource lifetimes and
  transitions, drops passes nobody uses, and validates in development builds ([RDG][rdg]).
- *Global shaders* live in the plugin's `Shaders` folder under a virtual path, and the module loads early ([plugin shaders][ps]). That page
  shows older API names, so check the current ones before copying it.

**Game Features.** Plugins that switch on and off and *add components to existing actor classes*, so the core game need not know about them
([game features][gfp]).

**Marketplace.** Fab is Epic's asset shop ([Fab][fab]); selling code plugins there is **unverified**.

## C. Worked example: every way to have your own clouds

### What the built-in cloud gives

The component takes a **Volume-domain material** and ray-marches it. The engine supplies the layer, lighting, temporal reconstruction,
shadows, aerial perspective and sky capture ([clouds][vc]). Its setters are callable from Blueprint: material, altitude, height, sample scales,
tracing distance, and whether it shows in real-time sky captures ([component API][vca]).

### The routes

| Route | The developer writes | Comes free | Must be supplied |
|---|---|---|---|
| 1. Instance of the default material | Values: layout, shape, storm, scattering ([parameters][vcm]) | Everything | Nothing |
| 2. Own Volume material | Density, colour, phase | Everything around the march | Cheap density test, chosen octaves and shadow method |
| 3. Blueprint-driven | Logic setting component or material values; placed and painted cloud examples exist ([clouds][vc]) | As 1 or 2 | Smooth changes, sensible update rate |
| 4. Niagara Fluids | A simulation from templates | Solver and templates; 3D ones are aimed at cinematics and can be heavy ([fluids][nf]) | Bounds, budget, a renderer; can be baked to a flipbook |
| 5. Heterogeneous Volume | Volume data and a material | Ray-marched light; shadows by project setting; Experimental ([HV][hv]) | Bounds, memory limits; sky capture not covered by the page |
| 6. Local volume in fog | Volume material on particles or meshes | Fog's lighting ([volumetric fog][vf]) | Suits low mist, not a sky (inference) |
| 7. Painted sky dome | Unlit opaque material marked Is Sky | Real-time sky capture ([sky][sky], [sky light][skl]) | Own lighting and motion; no volume; ground shadow by light function |
| 8. Own component and proxy | Game-side component, render-side proxy, mesh or proxy volume | Culling, scene placement, primitive shadow flags ([proxy API][psp]) | Shading, sorting, cloud-to-ground shadow, capture |
| 9. Own pass by view extension | Shaders and graph passes, whole algorithm | A place in the frame, resource handling | Nearly everything in the next table |

Routes 1 to 3 *restyle* Unreal's clouds; 8 and 9 *replace* them; 4 to 7 sit beside them.

### The contract each must meet

| Connection | Built-in cloud (1–3) | Own proxy or pass (8–9) |
|---|---|---|
| **Sun light** | Automatic; the material chooses ray-marched or Beer shadow maps for self-shadow, and up to 2 extra scattering octaves ([clouds][vc]) | Read the sun and atmosphere transmittance and light itself (inference) |
| **Shadow on the ground** | Directional light's *Cast Cloud Shadows*, with resolution and extent ([clouds][vc]) | No documented way was found to write into that map. A light function is the documented stand-in, and Epic names cloud shadows as a use ([light functions][lf]) |
| **Sky light capture** | Real Time Capture takes atmosphere, clouds, height fog and Is Sky domes, spread over nine frames ([clouds][vc], [sky light][skl]) | A custom pass is not on that list. Supply a cheap Is Sky dome version, or reflections will not match (inference) |
| **Depth and transparency** | Handled, except render-target mode 2, which does not intersect opaque meshes ([clouds][vc]) | Read depth, composite at the right hook, reconcile with translucency and fog (inference) |
| **Haze with distance** | Built in | Apply it, or distant clouds look cut out (inference) |
| **Resolution and time** | Built-in low-resolution trace and reconstruction modes ([clouds][vc]) | Own history, per view; an independent write-up keys it by view to avoid clashes between editor viewports ([multipass][mp]) |
| **Data in and out** | Parameters | Declare every read and write to the graph ([RDG][rdg]); a subscribed pass must write the override output when given one ([subscribe][sub2]) |
| **Threads** | Hidden | Game and render threads own separate state; changes are pushed by marking the component dirty ([graphics overview][gpo]) |
| **Quality** | Sample scales and console variables per device profile; no mobile support ([clouds][vc]) | Register own variables with the scalability flag ([cvars][cv]), plus an off state |
| **Editing** | Automatic | Automatic for reflected fields on a component. A view extension has no panel of its own, so it needs a component, asset or settings object in front (inference) |

### The lesson

Unreal separates *what a cloud is* (the material) from *how clouds are drawn* (fixed). It is open at the first and closed at the second. A
developer who wants a different algorithm leaves the system and loses ground shadow, sky capture and quality together.

**Unity's HDRP closes that gap.** A custom cloud is a settings class with a unique ID, a renderer class and a shader
([guide][hdg]); it then appears in the same Cloud Type menu as Unity's own ([guide][hd12]†). The renderer's methods *are* the contract:

- build and clean up resources;
- update once a frame;
- draw, told whether this is for the screen or the lighting cubemap;
- optionally draw a sun cookie, which carries cloud shadow to the ground ([renderer API][hdr]);
- give a hash of its settings, so the cubemap is redrawn only on a change ([guide][hdg]).

These pages are for HDRP 15; the equivalent page for 17 was not found. **This is the model to copy.**

## D. How three others do it

**Unity.** *Renderer features* add a pass at a named point, with fields in the inspector; setup is kept apart from per-frame work
([URP][urp]). *Packages* carry code, manifest and tests ([packages][upk]). *ScriptableObjects* are project assets made from a user's class, with
a create-menu entry from one attribute ([ScriptableObject][so]†).
**Take:** named injection points; "declare a class, get an asset type".

**Godot.** `@export` makes a script variable both saved and shown in the inspector ([exports][ge]). `@tool` runs a script in the editor, with
the warning that its changes have no undo ([tool][gt]). *CompositorEffect* adds a render callback at a stage and asks for what it needs, such as
motion vectors or normals ([class][gce]); Mobile and Forward+ only ([compositor][gc]). *GDExtension* loads native libraries without rebuilding
the engine ([GDExtension][gdx]). *Sky shaders* are the neatest small cloud answer: one shader is run for the background, the radiance cubemap, and
optional half- and quarter-resolution passes; it can tell which, and the cubemap refreshes only when its inputs change ([sky shader][gss]).
**Take:** the sky shader's design, one `export`-like declaration, and "ask for what you need".

**Bevy.** Nearly everything is a plugin, the renderer and the game included, and any part can be swapped ([plugins][bv]). Defaults are a group:
set one, disable it, or insert before or after it ([group][bvg]).
**Take:** the engine's own features load through the same door as a user's. That is the best proof that the door works.

**For a small web engine** (all recommendations here are inference):

1. **Declare once in TypeScript.** A field schema makes the panel, save format, script API, graph nodes and migration.
2. **Provider slots, not just hooks.** Sky, clouds, water, weather, terrain and navigation each have an interface. The engine's own is the first
   implementation and has no private way in.
3. **A light render graph.** Passes declare reads, writes, resolution, stage and the presets they run on. WebGL2 and WebGPU are two back ends;
   a pass says which it supports and names its fallback.
4. **Rust/wasm as the native extension.** A narrow, versioned boundary: typed arrays in, typed arrays out, run in a worker. Plugins bring
   their own wasm; they do not link against the engine's.
5. **Plugins with runtime and editor parts**, so editor code never reaches players.
6. **Web limits.** Shader compilation must be warmed up; plugin code from strangers needs a trust or sandbox decision, which Unreal's model
   does not answer for a browser.

## E. Conclusion: forest and trees

### The foundations, ranked

1. **One declared type system.** Fields declared once drive panel, saving, scripts, graphs and network. Without it, every feature hand-builds
   its panel and file format.
2. **Assets as user-made kinds.** Any type can be created, named, copied, varied from a parent, referenced and deleted.
3. **Plugins equal to the engine.** Code and content, runtime and editor parts, dependencies, on or off per project, and the engine's own
   features shipped this way.
4. **Objects made of components, with managed lifetimes.** Behaviour can be added to things already there; services start and stop with their
   owner.
5. **Replaceable providers with written contracts.** Each slot says what it receives, what it must give back (light, shadow, capture, depth,
   quality), and what happens when it gives less. Unreal is weakest here, and it is exactly what was asked for.
6. **A render graph with named stages.** Own passes at known points, with declared inputs and outputs, skipped when unused.
7. **Graphs that accept new nodes.** One graph foundation for materials, effects, logic, sound and generation; a coder's node becomes everybody's.
8. **An editor made from its own extension points.** Panels, tools, handles, menus, importers and asset editors registered as a plugin's would be.
9. **Shared words and events.** Tags, events, parameter collections and data tables, so systems meet without knowing each other.
10. **Quality and cost as part of every kind.** Each kind states its value per preset and its off state; users add their own settings to the
    same groups.
11. **Procedural generation over everything.** Any kind can be placed or driven by a graph or script, in the editor or while running.
12. **A stable, versioned SDK with its proof.** Documentation, migration, tests, profiling events, packaging and examples that use only the public door.

The ranking is judgement. Numbers 1 to 5 come first because adding them late means rewriting features.

### Trees

A particular cloud look, atmosphere model, fluid solver, motion matching, destruction, cloth, an ability system, photo mode, a weather preset,
a vehicle model. Each should be *one plugin built on the list above*.

Landscape, physics, navigation, replication and sequencing sit between: other features depend on them, so each needs a provider contract early,
even if its first version is small.

### The test to apply

**Delete the engine's clouds. Using only the public SDK, can an outsider write different clouds that appear in the same menu, edit in the same
panel, save in the project, shade the ground, show in reflections, respect all quality presets, can be driven by a graph or script, and export
with the game?** Any step that needs an engine edit names the missing foundation. Then repeat it with water, a vehicle, an importer and an editor tool.

## Not verified

- Own Sequencer track types, own Motion Matching channels, Smart Object and NavMesh extension classes.
- World subsystems; selling code plugins on Fab.
- Epic's own article on Scene View Extensions and its PCG overview loaded empty; the full list of extension hooks was not confirmed.
- That a custom pass *cannot* write Unreal's cloud shadow map or join sky capture: no documented route was found, which is not proof. Engine source
  was not read.
- No frame costs were measured or are claimed.

[gf]: https://dev.epicgames.com/documentation/en-us/unreal-engine/gameplay-framework-in-unreal-engine
[actor]: https://dev.epicgames.com/documentation/en-us/unreal-engine/actors-in-unreal-engine
[wp]: https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine
[bp]: https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprints-visual-scripting-in-unreal-engine
[mod]: https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules
[mf]: https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-material-functions-overview
[mi]: https://dev.epicgames.com/documentation/en-us/unreal-engine/instanced-materials-in-unreal-engine
[mpc]: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-material-parameter-collections-in-unreal-engine
[nia]: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-niagara-effects-for-unreal-engine
[sky]: https://dev.epicgames.com/documentation/en-us/unreal-engine/sky-atmosphere-component-in-unreal-engine
[vc]: https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine
[vca]: https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/UVolumetricCloudComponent?lang=en-US
[vcm]: https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-material-in-unreal-engine
[ppv]: https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-effects-in-unreal-engine
[ppm]: https://dev.epicgames.com/documentation/en-us/unreal-engine/post-process-materials-in-unreal-engine
[lf]: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-light-functions-in-unreal-engine
[lb]: https://dev.epicgames.com/documentation/en-us/unreal-engine/landscape-blueprint-brushes-in-unreal-engine
[fol]: https://dev.epicgames.com/documentation/en-us/unreal-engine/foliage-mode-in-unreal-engine
[pcgb]: https://dev.epicgames.com/documentation/unreal-engine/API/Plugins/PCG/UPCGBlueprintBaseElement?lang=en-US
[pcgs]: https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/PCG
[pcgm]: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-pcg-generation-modes-in-unreal-engine
[an]: https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-node-technical-guide-in-unreal-engine
[cr]: https://dev.epicgames.com/documentation/en-us/unreal-engine/control-rig-in-unreal-engine
[mm]: https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-matching-in-unreal-engine
[seq]: https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematics-and-movie-making-in-unreal-engine
[phy]: https://dev.epicgames.com/documentation/en-us/unreal-engine/physics-in-unreal-engine
[inp]: https://dev.epicgames.com/documentation/en-us/unreal-engine/enhanced-input-in-unreal-engine
[aim]: https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/AIModule
[st]: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-state-tree-in-unreal-engine
[eqs]: https://dev.epicgames.com/documentation/unreal-engine/eqs-node-reference-generators-in-unreal-engine?lang=en-US
[ai]: https://dev.epicgames.com/documentation/en-us/unreal-engine/artificial-intelligence-in-unreal-engine
[mass]: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-entity-in-unreal-engine
[ms]: https://dev.epicgames.com/documentation/en-us/unreal-engine/metasounds-the-next-generation-sound-sources-in-unreal-engine
[sub]: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-submixes-in-unreal-engine
[umg]: https://dev.epicgames.com/documentation/en-us/unreal-engine/widget-blueprints-in-umg-for-unreal-engine
[cui]: https://dev.epicgames.com/documentation/en-us/unreal-engine/common-ui-plugin-for-advanced-user-interfaces-in-unreal-engine
[sl]: https://dev.epicgames.com/documentation/en-us/unreal-engine/slate-user-interface-programming-framework-for-unreal-engine
[da]: https://dev.epicgames.com/documentation/en-us/unreal-engine/data-assets-in-unreal-engine
[dt]: https://dev.epicgames.com/documentation/en-us/unreal-engine/data-driven-gameplay-elements-in-unreal-engine
[tag]: https://dev.epicgames.com/documentation/en-us/unreal-engine/using-gameplay-tags-in-unreal-engine
[gas]: https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-the-unreal-engine-gameplay-ability-system
[net]: https://dev.epicgames.com/documentation/en-us/unreal-engine/networking-overview-for-unreal-engine
[sav]: https://dev.epicgames.com/documentation/en-us/unreal-engine/saving-and-loading-your-game-in-unreal-engine
[ic]: https://dev.epicgames.com/documentation/en-us/unreal-engine/importing-assets-using-interchange-in-unreal-engine
[gs]: https://dev.epicgames.com/documentation/en-us/unreal-engine/geometry-scripting-users-guide-in-unreal-engine
[mod2]: https://dev.epicgames.com/documentation/en-us/unreal-engine/modeling-mode-in-unreal-engine
[tr]: https://dev.epicgames.com/documentation/en-us/unreal-engine/developer-guide-to-tracing-in-unreal-engine
[at]: https://dev.epicgames.com/documentation/en-us/unreal-engine/automation-test-framework-in-unreal-engine
[pk]: https://dev.epicgames.com/documentation/en-us/unreal-engine/build-operations-cooking-packaging-deploying-and-running-projects-in-unreal-engine
[sc]: https://dev.epicgames.com/documentation/en-us/unreal-engine/scalability-reference-for-unreal-engine
[cv]: https://dev.epicgames.com/documentation/en-us/unreal-engine/console-variables-cplusplus-in-unreal-engine
[loc]: https://dev.epicgames.com/documentation/en-us/unreal-engine/localization-overview-for-unreal-engine
[scm]: https://dev.epicgames.com/documentation/en-us/unreal-engine/source-control-in-unreal-engine
[scp]: https://dev.epicgames.com/documentation/unreal-engine/API/Developer/SourceControl/ISourceControlProvider?lang=en-US
[pl]: https://dev.epicgames.com/documentation/en-us/unreal-engine/plugins-in-unreal-engine
[ss]: https://dev.epicgames.com/documentation/en-us/unreal-engine/programming-subsystems-in-unreal-engine
[up]: https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-uproperties
[det]: https://dev.epicgames.com/documentation/en-us/unreal-engine/details-panel-customizations-in-unreal-engine
[py]: https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python
[euw]: https://dev.epicgames.com/documentation/en-us/unreal-engine/editor-utility-widgets-in-unreal-engine
[ca]: https://dev.epicgames.com/community/learning/tutorials/l3L0/unreal-engine-how-to-create-a-custom-assettype
[ca2]: https://dev.epicgames.com/community/learning/tutorials/vyKB/unreal-engine-creating-a-custom-asset-type-with-its-own-editor-in-c
[ad]: https://dev.epicgames.com/documentation/unreal-engine/API/Editor/AssetDefinition
[pre]: https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/ISceneViewExtension/PreRenderBasePass_RenderThread
[sub2]: https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/ISceneViewExtension/SubscribeToPostProcessingPass
[epp]: https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/ISceneViewExtension/EPostProcessingPass
[sveb]: https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FSceneViewExtensionBase
[rdg]: https://dev.epicgames.com/documentation/en-us/unreal-engine/render-dependency-graph-in-unreal-engine
[ps]: https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-shaders-in-plugins-unreal-engine
[gfp]: https://dev.epicgames.com/documentation/en-us/unreal-engine/game-features-and-modular-gameplay-in-unreal-engine
[fab]: https://dev.epicgames.com/documentation/en-us/fab/fab-documentation
[nf]: https://dev.epicgames.com/documentation/en-us/unreal-engine/niagara-fluids-in-unreal-engine
[hv]: https://dev.epicgames.com/documentation/en-us/unreal-engine/heterogeneous-volumes-in-unreal-engine
[vf]: https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-fog-in-unreal-engine
[skl]: https://dev.epicgames.com/documentation/en-us/unreal-engine/sky-lights-in-unreal-engine
[psp]: https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/FPrimitiveSceneProxy
[gpo]: https://dev.epicgames.com/documentation/en-us/unreal-engine/graphics-programming-overview-for-unreal-engine
[mp]: https://nicholas477.github.io/blog/2023/multipass_pp
[hdg]: https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@15.0/manual/Creating-Custom-Clouds.html
[hd12]: https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@12.0/manual/Creating-Custom-Clouds.html
[hdr]: https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@15.0/api/UnityEngine.Rendering.HighDefinition.CloudRenderer.html
[urp]: https://docs.unity.com/en-us/engine/6000.0/manual/render-pipelines/universal-render-pipeline/customizing-urp/inject-a-render-pass/inject-a-pass-using-a-scriptable-renderer-feature
[upk]: https://docs.unity.com/en-us/engine/current/manual/packages-list/cus-pkg-lp/cus-pkg-development/custom-packages
[so]: https://docs.unity3d.com/Manual/class-ScriptableObject.html
[ge]: https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_exports.html
[gt]: https://docs.godotengine.org/en/stable/tutorials/plugins/running_code_in_the_editor.html
[gce]: https://docs.godotengine.org/en/stable/classes/class_compositoreffect.html
[gc]: https://docs.godotengine.org/en/stable/tutorials/rendering/compositor.html
[gdx]: https://docs.godotengine.org/en/stable/engine_details/engine_api/gdextension/what_is_gdextension.html
[gss]: https://docs.godotengine.org/en/stable/tutorials/shaders/shader_reference/sky_shader.html
[bv]: https://bevy.org/learn/quick-start/getting-started/plugins/
[bvg]: https://docs.rs/bevy/latest/bevy/app/struct.PluginGroupBuilder.html
