# How large games handle placeable lights

27 Dec 2026. Every link was opened (slide numbers are PDF pages). "Unverified" marks what could not be confirmed. The GTA V and Cyberpunk field lists come from community reverse engineering (CodeWalker, Sollumz, RED4ext), not the studios; they show what data exists, not always what it does.

## 1. Light types and settings

### GTA V

Three types: point, spot, capsule ([CodeWalker, Drawable.cs](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker.Core/GameFiles/Resources/Drawable.cs)). Each light is a 168-byte record inside the model, with these fields (same file):

| Group | Fields |
|---|---|
| Place | position, direction, tangent, bone id, group id |
| Light | type, colour (3 bytes), intensity, falloff (reach), falloff exponent |
| Shape | inner and outer cone angle, extent (capsule length), projected texture |
| Clipping | culling plane normal and offset |
| Shadow | blur, near clip |
| Volume | intensity, size scale, outer colour, outer intensity, outer exponent |
| Corona | size, intensity, depth bias |
| Fade distances | light, shadow, specular, volumetric (one byte each) |
| Behaviour | flashiness, time flags, flags, light hash |

- **Time flags** are 32 bits here; the far copy keeps 24 of them ([YmapFile.cs](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker.Core/GameFiles/FileTypes/YmapFile.cs)). One bit per hour is the natural reading, but unverified.
- **Flashiness** is one choice of 21: constant, random, 1, 2 or 5 flashes a second, off, alarm, on when raining, three cycles, disco, candle, plane, fire, electric, strobe and others ([Sollumz](https://docs.sollumz.org/documentation/lighting-.ydr/flashiness-values)).
- **Flags** include interior only, exterior only, both, static shadows, dynamic shadows, higher or lower resolution shadows, no specular, corona only, reflections only or never, use the culling plane, brightness from the sun and time, electrical buzz, force to a far light, and ignore the "artificial lights" switch ([Sollumz](https://docs.sollumz.org/documentation/lighting-.ydr/light-flags); it gives no description for the last).

### Cyberpunk 2077

Types are [point, spot and area](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/ELightType.hpp). The [light component](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/ent/LightComponent.hpp) carries:

- colour **and** temperature; intensity with a unit ([lumen, watt, lux, nit, EV100](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/ELightUnit.hpp)); radius; attenuation;
- inner and outer angle, softness, source radius, capsule length, rectangle sides, two-sided, "spot capsule", IES profile;
- separate scales for bounce light, probes, specular and fog; switches for transparents and particles;
- local shadows on or off, static only, shadow fade distance and range, and a **separate shadow radius and shadow angle**;
- flicker as three numbers ([strength, period, position offset](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/rend/SLightFlickering.hpp));
- light channels, a group, and "allow distant light".

CD Projekt's own abstract confirms analytic capsule lights, a spot-capsule and capsule shadows ([SIGGRAPH 2021](https://history.siggraph.org/?p=76141)).

### Others

- **CryEngine 3** gives radius, bulb size, separate diffuse and specular multipliers, projector texture, planar area light, shadow update ratio, and 49 preset "styles" with speed and phase so copies do not blink together ([docs](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1048738)).
- **The Last of Us Part II**: cinematic lighters have hair-only and skip-hair lights, and are told to keep radius and cone tight because runtime shadows are among the dearest features ([slides 8 and 9](https://s3.amazonaws.com/nd.images/research/RealTimeCinematics_TLoU2.pptx); only part of this file was read).
- **Far Cry 5**: artists put lights about 75 cm below the fixture and made them too dark, because night contrast misled them; by day they could not be seen ([talk, slides 75 to 79](https://www.advances.realtimerendering.com/s2018/The%20Challenges%20of%20Rendering%20an%20Open%20World%20in%20Far%20Cry%205%20(With%20Notes).pdf)).

## 2. On the model, on the copy, or alone

- **GTA V: on the model.** CodeWalker builds each placed copy's lights from the model's records, moved by the copy's transform and by a bone, so all copies share them ([YmapFile.cs, `EnsureLights`](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker.Core/GameFiles/FileTypes/YmapFile.cs)).
- **GTA V: a second route.** A "light effect" extension holds a list of lights with the same fields ([MetaTypes.cs](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker.Core/GameFiles/MetaTypes/MetaTypes.cs)). A modder reports some street lights keep their orange glow because of extensions in the map files ([Distant Lod Light Editor](https://www.gta5-mods.com/tools/distant-lod-light-editor)). That suggests they **add to** the model's lights; the exact rule is unverified.
- **GTA V: identity.** Each light instance gets a hash of its owner's world bounds and its index (`EnsureLights`, above), and the far light stores that hash. Linking near to far so both are not drawn is the likely purpose; unverified.
- **Cyberpunk: both.** Lights are components of an entity (above) or stand-alone [static light nodes](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/world/StaticLightNode.hpp) with nearly the same fields plus an auto-hide distance. Vehicles [extend the entity light](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/vehicle/LightComponent.hpp) with high-beam pitch, reach and cone.
- **Who wins:** no source opened states an override order for any of these games. Ours must be our own decision.

## 3. Budgets, fading and the far city

| Game | What the source gives |
|---|---|
| GTA V | A mod says it raises limits of 512 point, 6,144 spot and 384 capsule lights, and a visible far-light list of 6,144 ([LodLightLimitPatch](https://www.gta5-mods.com/misc/lodlightlimitpatch)); a modder's figures |
| CoD: Infinite Warfare | Test scene of 256 lights; light culling 0.32 to 0.90 ms on PS4 in a 60x40x32 grid ([slide 57](https://www.advances.realtimerendering.com/s2017/2017_Sig_Improved_Culling_final.pdf)) |
| CoD: Infinite Warfare | **4 to 8 local shadow maps refreshed**, the most important first: artist priority, then distance, size on screen, intensity ([slide 21](https://www.activision.com/cdn/research/2017_DD_Rendering_of_COD_IW.pdf)) |
| Cyberpunk 2077 | A fixed number of shadow maps a frame, only some taking moving things; refreshes capped by platform; numbers not given ([paper](https://history.siggraph.org/wp-content/uploads/2022/06/2021-Talks-Dybisz_Shadows-Optimizations-in-Cyberpunk-2077.pdf)) |
| Doom Eternal | Hundreds of dynamic lights in view; one shadow atlas about 4096x8192, larger tiles for important lights ([study](https://simoncoenen.com/blog/programming/graphics/DoomEternalStudy)) |
| RDR2 | Spot shadow maps in three sizes, 512x768 to 2048x3072, by distance and setting; most fixed point lights use **baked** shadow cubes ([study](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2)) |

**The shared pattern is a cached static shadow.** Call of Duty keeps a static map per light, copies it and draws only moving things on top, and skips the light entirely if nothing in its cone moved (slide 21, above). Doom Eternal and Cyberpunk do the same split (above).

**GTA V's far city** has steps:

1. Near: the model's full light. In the renderer each light is a small mesh shaped to its reach, shaded only where it covers ([Courrèges, part 2](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/)).
2. Middle: a "LOD light" keeping only direction, falloff, exponent, time and type flags, hash, cone bytes and corona intensity (YmapFile.cs, above).
3. Far: a "distant light" of position and packed colour with intensity (same file). By our count that is 16 bytes, 47 with the middle record. It is drawn as a batched quad with a 32x32 texture; each one matches a real bulb you can drive to (Courrèges, above).

One mod page suggests ranges of 250, 500 and 1,000 m for small, medium and large LOD lights, and 25 m for their coronas ([same editor page](https://www.gta5-mods.com/tools/distant-lod-light-editor)); it does not say these are the game's defaults. CodeWalker can [generate far records from placed props](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker/Project/Panels/GenerateLODLightsPanel.cs).

## 4. Stopping leaks without a shadow for each light

- **One plane per light (GTA V).** The culling plane, plus interior-only and exterior-only flags (section 1).
- **Closed volumes (CryEngine).** A light inside a clip volume affects only what is inside. Volumes must be watertight, must not overlap, two at most per light; forward-drawn objects are tested by their pivot only ([docs](https://www.cryengine.com/docs/static/engines/cryengine-5/categories/23756816/pages/36869891)).
- **Channels (Cyberpunk).** Light channels are bits, with [volumes that carry them](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/world/LightChannelVolumeNode.hpp), placed by hand round the city. The same volumes decide whether a shadow is needed: a closed room's lights are skipped unless you can see in (paper, above).
- **A light cut to its room (Call of Duty).** Fixed lights get an offline mesh of about 300 triangles fitted to the space the light reaches, used for culling. Its edge is harsh at 8x8 pixels, so a static shadow map is still required ([slides 62 to 66](https://www.advances.realtimerendering.com/s2017/2017_Sig_Improved_Culling_final.pdf)).

## 5. How lights react

- **Power cut.** GTA V has one switch that turns off street, building and vehicle lights and glowing textures, but not fire, torches or the sun; a heist uses it for an EMP ([native reference](https://github.com/citizenfx/natives/blob/master/GRAPHICS/SetArtificialLightsState.md)). Watch Dogs' 2013 demo cut an area's signs, traffic signals and distant building lights together ([Famitsu](https://www.famitsu.com/news/201306/12034823.html)); how it was built is unverified.
- **Broken lamps.** Cyberpunk's [gameplay light](https://github.com/WopsS/RED4ext.SDK/blob/master/include/RED4ext/Scripting/Natives/Generated/game/LightComponent.hpp) holds a destructible flag, a collider, a broken appearance for the mesh, a break effect, on and off times with curves, and a loop curve that may be synchronised. Assassin's Creed Shadows lights can be put out or destroyed, and its ray-traced bounce follows ([Ubisoft](https://www.ubisoft.com/en-us/game/assassins-creed/news/3aw71nNlR7kZJzoCATuNtm/inside-anvil-the-technology-powering-assassins-creed-shadows)).
- **Schedules** are GTA V's per-light time flags; flicker is a preset (section 1). Call of Duty had a map with dynamic lights that could black out fully, with reflection probes following (slide 61, above).

## Not found

Spider-Man's light counts and Uncharted's per-light settings (talks not readable). Watch Dogs' and Assassin's Creed's light budgets. RDR2's per-light fields.

## What this means for us (our recommendations)

1. **One light record for everything**, used by placed lights and entities: type, colour or temperature, brightness, reach, cone, size, shadow, glow, haze, fade distances, schedule, flicker, clip plane. People and agents edit the same fields through the same checks.
2. **Model first, then copy.** Lights live on the kind of prop; a placed copy stores only the fields it changes; the copy wins field by field. "Change all" and "change this one" are two clear buttons, with "back to the kind's own". Give each light a stable id, not a hash of its position, so moving a lamp keeps its edits.
3. **Add capsule (tube) and rectangle to point and spot.** Three or four types cover these games. Bulb, floodlight and neon are presets.
4. **A clip plane on every wall, shop and board light, set automatically at placement**, plus inside, outside or both. Then a box "room" for bars and shops.
5. **A small cached shadow pool** on High and Ultra: static map kept, moving things on top, ranked by priority, distance and size, a capped number of refreshes a frame. Start near 4 on High and 8 on Ultra, then measure. Separate shadow reach, shorter than the light's.
6. **Three steps to the horizon**, derived from the one record in Rust: full light, cheap light, glow sprite. Colour, schedule and breakage carry through. Keep the 128 cap; rank by size on screen, brightness and priority, and fade before dropping.
7. **State apart from settings**: on, off, broken, no power. Lights belong to a power area, so load-shedding switches a district with one value; generators and battery lamps ignore it. Broken lamps take their glow and lit glass with them.
8. **Flicker by preset**, with strength, speed and a phase per copy.
9. **Judge brightness by day and night in the playground**, with the light inside its fixture, to avoid Far Cry 5's trap.

**Turn down:** a shadow for every light; room meshes cut per light (needs an offline bake and still a shadow map); ray-traced local light; 21 flicker modes or 49 styles; IES profiles and projected textures at first (add if a real lamp needs one); raw flag bits shown to people; hand-made far lights.
