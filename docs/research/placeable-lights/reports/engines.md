# Lights in engines, editors, three.js and agent tools

27 Dec 2026. Links are pages or source files opened for this report. "Unverified" means not confirmed.

**Two facts about our own tree first.** `package.json` pins three.js **0.186.1**, not r187; section 4 reads the r187 tag. And the editor already has a Light tool: point and spot, kelvin or colour, candela, reach, beam and aim, nine kinds, a reach ring and a cone (`src/editor/modules/lights.tsx`, `src/render/lights/placed.ts`), drawn by our own clustered lights (`wasm/accra-lights`).

## 1. Types and settings

- **Unreal 5**: [directional, point, spot and rect](https://dev.epicgames.com/documentation/unreal-engine/using-the-light-mixer-in-unreal-engine?lang=en-US), plus sky. A tube is a point light with a [source length](https://dev.epicgames.com/documentation/unreal-engine/light-properties-in-unreal-engine?lang=en-US).
- **Unity HDRP**: [directional; point; spot as cone, pyramid or box; area as rectangle, tube or disc](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.4/manual/reference-light-component.html). The same page says tubes are realtime only, discs baked only, and only rectangles have shadow settings.
- **Blender**: [point, spot, sun, area (square, rectangle, disk, ellipse)](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/render/lights/light_object.rst).
- **Godot 4** (development branch): omni, spot, directional, and a [rectangular area light](https://raw.githubusercontent.com/godotengine/godot/master/doc/classes/AreaLight3D.xml) that adds GPU cost to every object once one is in view.
- **glTF**: [directional, point, spot only](https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Khronos/KHR_lights_punctual/README.md). A vendor extension, [EXT_lights_ies](https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Vendor/EXT_lights_ies/README.md), adds measured profiles with a multiplier and tint. No area light extension was in the [vendor folder listing](https://api.github.com/repos/KhronosGroup/glTF/contents/extensions/2.0/Vendor).

Sources for the table: [Unreal](https://dev.epicgames.com/documentation/unreal-engine/light-properties-in-unreal-engine?lang=en-US), [HDRP](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.4/manual/reference-light-component.html), Blender [common](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/render/lights/light_object.rst) and [EEVEE](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/render/eevee/light_settings.rst), Godot [base](https://raw.githubusercontent.com/godotengine/godot/master/doc/classes/Light3D.xml), [spot](https://raw.githubusercontent.com/godotengine/godot/master/doc/classes/SpotLight3D.xml) and [area](https://raw.githubusercontent.com/godotengine/godot/master/doc/classes/AreaLight3D.xml), [glTF](https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Khronos/KHR_lights_punctual/README.md). "?" is not found on those pages.

| Setting | Unreal | HDRP | Blender | Godot | glTF | Of 5 |
|---|---|---|---|---|---|---|
| Colour | yes | yes | yes | yes | yes | 5 |
| Strength | cd, lm, EV, nits | lm, cd, lux, EV, nits | watts | energy, or lm | cd | 5 |
| Reach | yes | yes | EEVEE | yes | yes | 5 |
| Cone and soft edge | inner, outer | inner, outer | angle, blend | angle, falloff | inner, outer | 5 |
| Temperature (K) | yes | yes | yes | yes | no | 4 |
| Source size | yes | yes | yes | yes | no | 4 |
| Area width, height | yes | yes | yes | yes | no | 4 |
| Shadow on/off | yes | yes | yes | yes | no | 4 |
| Fog strength | ? | yes | yes | yes | no | 3 |
| Specular strength | ? | on/off | yes | yes | no | 3 |
| Fade by camera distance | yes | yes | ? | yes | no | 3 |
| Picture through the light | yes | yes | ? | yes | no | 3 |
| Layers or channels | yes | yes | [light linking](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/render/lights/light_linking.rst) | yes | no | 4 |
| IES profile | yes | yes | [node](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/render/shader_nodes/textures/ies.rst) | ? | extension | 3 + ext. |
| Barn doors | yes | yes | area "spread" ([Cycles](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/render/cycles/light_settings.rst)) | ? | no | 2 |

**Units matter most.** Unreal defaults to candela; [candela ignores the cone angle, while the same lumens through a narrower cone look brighter](https://dev.epicgames.com/documentation/unreal-engine/using-physical-lighting-units-in-unreal-engine). That page converts lumens to candela by dividing by 4π for a point, 2π(1 − cos half-angle) for a spot, and π for a rect. Godot differs: [widening its spot does not change the lit area's brightness](https://raw.githubusercontent.com/godotengine/godot/master/doc/classes/Light3D.xml).

**Real values help.** Unity lists [a candle near 12.6 lm and bright street lights at 1,000 to 40,000 lm](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/Physical-Light-Units.html), and puts [presets beside intensity and temperature](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.4/manual/reference-light-component.html).

## 2. Tools when a light is selected

- **Shape handles.** Unity lets [spot, point and area shapes be changed by gizmo in the scene](https://docs.unity.com/en-us/engine/6000.0/manual/lighting-overview/lighting-light-sources/components/using-lights). Blender has [a size gizmo for spots and a look-at gizmo to aim lights](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/editors/3dview/display/gizmo.rst), and can [fill the cone to show what is inside](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/render/lights/light_object.rst).
- **Look through the light.** HDRP's [Light Placement Tool](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.1/manual/HDRP-Features.html) steers a light with the camera controls. Its [Light Anchor](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/light-anchor.html) places a light by orbit, elevation and distance around a point.
- **Place at the cursor.** Unreal: [press L](https://dev.epicgames.com/documentation/en-us/unreal-engine/lighting-and-rendering-in-unreal-engine-for-maya-users).
- **A mixer.** Unreal's [Light Mixer](https://dev.epicgames.com/documentation/unreal-engine/using-the-light-mixer-in-unreal-engine?lang=en-US) lists every light, including those inside Blueprints, with chosen columns, mute, solo, collections, and one edit applied to all selected.
- **Exposure and measuring.** Unreal's [HDR view](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine) reads nits and lux at a focal point, and the viewport can hold a fixed EV100. HDRP's debugger has [a false colour mode, light volumes, and lights by type](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/rendering-debugger-window-reference.html).
- **Judging light alone.** Unreal's [Lighting Only and Detail Lighting](https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-modes-in-unreal-engine) swap in a neutral material; Light Complexity colours surfaces by how many lights reach them.

Quickest (my reading): place on a surface, start from a real fitting, aim by dragging a target, solo, hold exposure still, compare numbers in one table.

## 3. Lights inside prefabs and models

- **Unity**: [an overridden value always beats the asset's; the rest keep following it](https://docs.unity.com/en-us/engine/current/manual/working-with-gameobjects/prefabs/override/prefab-instance-overrides). Overrides show bold with a blue line; each can be reverted, or applied back to the asset. The same page warns that list overrides are stored **by position**, so removing an entry moves the override to the wrong one.
- **Godot**: [the same rule, with a revert button beside the changed value](https://raw.githubusercontent.com/godotengine/godot-docs/master/getting_started/step_by_step/instancing.rst).
- **Blender**: [unmodified properties follow the library; overridden ones stay](https://projects.blender.org/blender/blender-manual/raw/branch/main/manual/files/linked_libraries/library_overrides.rst).
- **Unreal**: Blueprint lights are [editable from the Mixer but cannot be moved or reparented there](https://dev.epicgames.com/documentation/unreal-engine/using-the-light-mixer-in-unreal-engine?lang=en-US). Level Instances have [experimental per-instance overrides with a reset](https://dev.epicgames.com/documentation/en-us/unreal-engine/level-instancing-in-unreal-engine). How placed Blueprints store component overrides: unverified.
- **glTF**: [lights are a shared list that nodes point to by index; node scale does not change reach or intensity](https://raw.githubusercontent.com/KhronosGroup/glTF/main/extensions/2.0/Khronos/KHR_lights_punctual/README.md).

## 4. three.js r187

| Feature | WebGLRenderer | WebGPURenderer |
|---|---|---|
| RectAreaLight | [yes, after loading the tables; PBR materials only, no shadows](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/lights/RectAreaLight.js) ([demo](https://threejs.org/examples/webgl_lights_rectarealight.html)) | yes, same limits |
| LTC tables | [RectAreaLightUniformsLib](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/lights/RectAreaLightUniformsLib.js) | RectAreaLightTexturesLib |
| IES spot | no | [yes, WebGPURenderer only](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/lights/webgpu/IESSpotLight.js) |
| Projector light | no; a spot has a [`map`](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/lights/SpotLight.js) | [yes, only](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/lights/webgpu/ProjectorLight.js) |
| Clustered lights | no | [yes: point and spot, no shadow casters or mapped spots](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/tsl/lighting/ClusteredLightsNode.js) |

The clustered code has a branch for WebGPURenderer's own WebGL2 backend, so it is tied to that renderer, not to WebGPU. It does not help our WebGLRenderer game. [IESLoader](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/loaders/IESLoader.js) only makes a texture, so its output could feed our own shader (untested). [GLTFLoader](https://raw.githubusercontent.com/mrdoob/three.js/r187/examples/jsm/loaders/GLTFLoader.js) reads KHR lights, reach and cone included.

**Line and disk lights.** three.js's WebGL LTC code [handles rectangles](https://raw.githubusercontent.com/mrdoob/three.js/r187/src/renderers/shaders/ShaderChunk/lights_physical_pars_fragment.glsl.js) only. The best source found is the authors' [ltc_code](https://github.com/selfshadow/ltc_code), with [line](https://blog.selfshadow.com/ltc/webgl/ltc_line.html) and [disk](https://blog.selfshadow.com/ltc/webgl/ltc_disk.html) demos whose pages request a WebGL2 context (source read, not run). Its [licence](https://raw.githubusercontent.com/selfshadow/ltc_code/master/LICENSE) is BSD-style and also asks for a reference to the 2016 paper. The README warns that its tables are laid out differently from the original paper's, so check that three.js's tables match before mixing the two. No maintained three.js version found.

## 5. Agents and lights

- **MCP for Blender**: no light tool among its [fourteen](https://raw.githubusercontent.com/ahujasid/blender-mcp/main/README.md); the agent writes Python. Its strength is reading back: [a scene summary with positions, ground contact and light power, and one `look` tool returning a picture from chosen angles; a bad value is answered with the allowed list](https://raw.githubusercontent.com/ahujasid/blender-mcp/main/src/blender_mcp/server.py).
- **Unreal, official**: [experimental server in the editor](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor) with tool search. Its light example is a sentence (a warm white point light above the selection); no light toolset is described.
- **Unreal, ChiR24**: a real spawn-light action. [Replies list what was applied, refused with a reason, and adjusted, and it runs in an editor transaction](https://raw.githubusercontent.com/ChiR24/Unreal_mcp/main/plugins/EngineWire/Source/EngineWire/Private/Domains/Lighting/McpLightingLightSpawn.cpp). [Bad ranges are replaced and reported; unknown names are refused](https://raw.githubusercontent.com/ChiR24/Unreal_mcp/main/plugins/EngineWire/Source/EngineWire/Private/Domains/Lighting/McpLightingLightProps.cpp).
- **Unity, CoplayDev**: its command line makes a light in [up to five calls: object, component, type, colour, intensity](https://raw.githubusercontent.com/CoplayDev/unity-mcp/beta/Server/src/cli/commands/lighting.py), and stops part-way if one fails. Intensity has no unit.

Anthropic's guidance: [few tools that do whole tasks, unambiguous parameter names, readable ids, errors that say what to do, short or detailed replies](https://www.anthropic.com/engineering/writing-tools-for-agents).

## What this means for us

**Settings.** Keep today's. Add:

1. Types: tube (length), rectangle (width, height, one or two sides) and disc.
2. Strength in lumens or candela, **stored as candela**, as now. For area lights, define candela as straight ahead of the face. Show the other unit beside it.
3. Shadow (off, or allowed within the preset's cap), fog strength, specular strength, fade distance from the camera.
4. A beam profile from a short built-in list, baked from IES files in the pipeline.
5. A behaviour: steady, flicker, faulty, pulse; and when it is lit.

More presets, with real lumens and kelvin.

**Gizmos.** A handle on the reach ring; inner and outer cone rims; edges of a rectangle and ends of a tube; an aim target that snaps to surfaces. Buttons: look through, solo, mute. A Lights table with multi-edit. Views: neutral material, lux in false colour with a cursor reading, lights per pixel, exposure held. Ctrl or ⌘ adds to a selection; Shift takes a range in the table only.

**Instance rule.** The model editor owns a model's lights: count, type, position, defaults. Each light has a **stable id, never a list position**. A placed entity stores only the fields changed, by that id. Changed fields are marked, with "revert" and "apply to the model". If the model loses that light, drop the override on save and say so. Scaling an entity moves its lights but leaves reach and strength alone.

**Agent API**, the same functions the panel calls, one undo step each:

- `lights.kinds()`: presets, fields, units, ranges, defaults.
- `lights.place({ kind, at | on, aimAt, name, set })`
- `lights.set(ids, fields)`: also accepts an entity's light, `entityId/lightId`.
- `lights.list({ near, radius, entity, detail })`
- `lights.remove(ids)`
- `lights.measure({ at | id })`: lux at a point and which lights give it; for a light, what it hits first, whether it is inside a wall, and whether the preset's cap dropped it.
- `lights.look({ target, views, mode, exposure })`: pictures at fixed exposure, day or night, one light solo or all.

Units go in field names (`intensity_cd`, `range_m`, `outer_deg`). Unknown fields are refused with the allowed list. Every write returns the stored light plus `applied`, `adjusted` and `refused`. A batch passes or fails whole.

**Turn down.**

- three.js's own light objects and clustered lights: we have a capped system in Rust, and theirs needs another renderer.
- Real shadows on every light, and any promise of correct area shadows.
- Raw IES upload, barn doors, pyramid and box spots and light linking for now.
- Unitless strength, and watts.
- Letting the agent write code as the only way to make a light.

**To prove in the playground first:** the per-pixel cost of LTC tubes and rectangles inside our cluster loop, against a cheaper nearest-point version. No cost here was measured. Low has no local lights today (`Quality.lights` 0), so it needs a baked glow or nothing.
