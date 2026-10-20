# Work log: the water (gpuocean in the game)

**Keep this file current.** It is written so a new session can continue without this one's history.

Session: "Water" (Claude Desktop), 10 Oct 2026, on Kobina's word: make the water bodies look better, using his
gpuocean project for the ocean on High and Ultra.
State: **committed on Kobina's word, 10 Oct 2026**, in two commits (`git log -- src/render/gpuocean`): the sea
(`9d97d84`), then, on his word again ("push the perf a bit more ... then now do the lagoons, Weija and the rivers"), a
second round of savings and the inland water. He has seen the before and after sheets; a review of the look in flight
is still his to give.

## Now

On High and Ultra the sea is gpuocean itself: Kobina's WebGPU / WGSL renderer running on its own device next to the
WebGL city, with the game's camera, sun, sky colours and coast, composited into the post chain's HDR scene by depth.
Where the browser has no WebGPU (or `?light=0`) the plane stays and the page says why; the GLSL ocean is only there by
request (`?qset=ocean:1`). Low and Medium keep the plane.

The inland water (Korle Lagoon and the Odaw, Weija reservoir, the Densu and its delta, the salt ponds, every pond and
stream the ground classes call water) is gpuocean too: a second instance on the same device, wearing his river, lake
and lagoon presets, laid on the terrain's own water pixels by the terrain shader.

- Before and after: `docs/screens/water/before-after.jpg`, `views.jpg`, `inland-before-after.jpg`
  (`node tools/watershots.mjs --plane`).
- Cost at 1080p, uncapped, ms a frame against what was there before (the plane, and inland the terrain's painted
  water), `node tools/waterprof.mjs`, 10 Oct 2026 with the machine fairly quiet (±0.3):

  | view | High | Ultra |
  |---|---|---|
  | standing on the beach (the swash film runs) | +2.6 | +2.6 |
  | 25 m over open sea | +1.5 | +1.4 |
  | the coast from 120 m and from 350 m | +0.5 | 0 |
  | the coast from 1500 m (sea and lagoons) | +1.5 | |
  | Korle Lagoon and the sea from 250 m | +1.3 | +0.6 |
  | 12 m over Korle Lagoon | +2.7 | +3.9 |
  | the Odaw channel from 120 m | -0.6 | |
  | Weija from 900 m | +0.3 | +0.5 |
  | 6 m over Weija | +1.4 | +1.5 |
  | no water in view | 0 | 0 |

  At the commit the sea alone was +2 to +4 on High and +4.5 to +7.5 on Ultra; before any saving, High +4 to +7.5,
  Ultra +14 to +15, and +13 with no sea in view at all.
- **A profiler bug to know about**: until this round `waterprof` put a variant's values back *after* switching to the
  plane, so any run with a variant that set `on` measured "plane" with the ocean still drawing. Numbers from such runs
  (ocean about equal to the plane) were wrong; nothing in this file or in a commit message came from one.

## 11 Oct 2026: a page showing the GLSL port instead of gpuocean

Kobina, looking at the roads session's page on :5177: "what I'm seeing for the water is not what we got from gpu-ocean
but the broken rebuild you made before. why? FIX IT NOW!" The code and data were intact (both dev servers gave gpuocean
in a headless WebGPU browser and in the app's own pane, every time I loaded them), so his page had fallen back at its
own start; which of the triggers it was could not be reproduced. The mechanism was mine: any failure to start gpuocean
(no adapter, an error while creating it, `light` off) silently put the GLSL ocean in its place, the port he had already
turned down, and a lost WebGPU device left the plane for the rest of the page's life. Changed in `main.ts`
(`startGpuSea`) and committed the same day on his word:

- **The GLSL ocean is never a stand-in.** It exists only for `?qset=ocean:1`. Where gpuocean cannot run the sea stays
  the plane and the HUD says why under the position readout (`__accra.seaNote`).
- A start that fails is tried again (three times, 1.5 to 4.5 s apart); a lost device brings a fresh one
  (`GpuSea.dispose`, then a new start, up to four times a minute).
- Tested on :5177 with WebGPU removed, with the first two starts made to fail, and with the device destroyed while
  running: plane and note; gpuocean on the third try; gpuocean and the inland water back within a few seconds.
- The dev servers have HMR off: **a page already open keeps the code it loaded until it is reloaded by hand.**

## How it came to this

1. Kobina asked to copy gpuocean in if a plain copy would work. It cannot: gpuocean is raw WebGPU with WGSL shaders, the
   game is three.js on WebGL2, and the two cannot share a context, a framebuffer or a depth buffer.
2. First attempt: a GLSL port of gpuocean's wave model as a `MeshStandardMaterial` (`src/render/water`). Kobina: "the
   quality of the gpu ocean and what you've done do not match. can't we use the WebGPU/WGSL and our game city code
   together?" **He wants his renderer's own picture, not an approximation of it.** The port stays as the fallback.
3. So: the real thing, side by side (`src/render/gpuocean`). Then, on his word, everything that cuts its cost, and the
   waves easing out towards the horizon instead of stopping at a line.

## How it is built

- `src/render/gpuocean/vendor/`: gpuocean's own modules and shaders (commit `67f28af`), **edited** at marked seams.
  Its README lists every edit and how to diff against the original. Read it before touching anything there.
- `index.ts`: `createGpuSea` (the device, the sea's instance and its pass) and `GpuSea.addInland` (the inland
  instance, once the ground classes are in). `scenes.ts`: what each instance renders over.
- `host.ts` (`GpuOcean`): gpuocean's `main.js` frame loop refitted, one instance per water. Device and an offscreen `rgba16float` canvas
  (premultiplied alpha); per frame the wave fields, foam buffers, swash chain, the sea floor into the refraction
  target, the surface grid and the shore ribbon. No sky pass, land, island or boulders of gpuocean's own.
  - **Floating origin**: gpuocean's world was a few hundred metres; at Accra's 40 km, 32-bit floats are too coarse for
    its ripples. The local frame's origin follows the camera in whole kilometres (a whole number of foam texels and
    foam-plate tiles); the layers' uv scrolls absorb it, so the waves do not jump.
  - **Camera**: three's projection (GL clip space) converted to WebGPU's, times the view, times the origin shift, in
    doubles.
  - **Night**: the game's night is a look on the same sun; gpuocean's is a sun below the horizon, so the sun's
    direction is flipped and its moon takes over.
- `accraCoast.ts`: gpuocean's shore (the ribbon mesh and the swash chain's columns) runs along a table of its one
  authored coastline. Here the table is a 1.6 km window on Accra's waterline: the zero contour of the terrain's coast
  field, traced both ways from the point nearest the camera and slid along as the camera moves, so arclengths (and the
  film's state) carry over. The film and ribbon are only drawn within 140 m of that point, and only while the camera is
  within 200 m of it; elsewhere the open-sea grid runs on to the land and the water ends where the ground comes up
  through sea level.
- `composite.ts` (`OceanCompositePass`, after the AO, before the grade): per pixel, ocean over scene by the frame's
  alpha unless the scene's surface comes before the ray's crossing of sea level (raised to the swash's reach near the
  camera, so the film shows on the beach). Then the game's haze. `gain` 1.6 maps gpuocean's radiance to the scene's.
- Coast and sea bed for the shaders: `water.worker.ts` turns the heightmaps and the coast field's distance channel into
  half-float textures (`wave_common.wgsl accraSea`). The beach above water is 1:16.7 in both, which is what the swash
  chain needs (`chain.js SLOPE`).
- The sea reflects the game's sky (the dome's colours, which the volumetric sky keeps up to date), not gpuocean's own
  Preetham sky: its horizon would not match the one above it (it showed as a pink band). **No clouds in the
  reflection**: gpuocean's deck is off (`cloudCover: 0`), it would not be the deck overhead and it is most of the
  shader's cost. To see gpuocean's own sky and deck in the water: `gpuSea.ocean.ownSky = true` and
  `gpuSea.ocean.params.cloudCover = 0.45`.
- Parameters: gpuocean's panel defaults, except `waveDir` (the swell comes from the south-west), `wavelength` 22,
  `amplitude` 0.3, `layers` 8 (its camera sat over a cove; this one flies) and the clouds. `window.__accra.gpuSea
  .ocean.params` is live.

## Inland water

- **Where it is**: the ground classes (10 m, class 9), minus what is the sea's (ground below sea level) and the open
  beach. `water.worker.ts inland()` makes, off the main thread (0.7 s): the distance to the banks, a pyramid of "any
  water in this texel", the level of the nearest water (the terrain's height there: the pipeline flattened it under
  each body) and a 160 m grid of which look the water has. `scenes.ts inlandScene` hands them to the host as a
  `WaterScene`; the sea is the other one (`seaScene`), and `host.ts` no longer knows which it draws.
- **How it gets into the picture** (`terrain.ts setWater`): the two renderers share no depth buffer and a lagoon lies
  among banks, bridges and boats at any height, so there is no level to composite by as for the sea. The terrain is
  what knows where its water is: where it paints water it now paints the wet ground under it and lays the inland
  frame's pixel on top (one texture tap, before its haze). The water has the terrain's own edge, and anything drawn
  over the terrain covers it like anything else. gpuocean's water reaches 12 m beyond the class cells so that it is
  there to be cut. Only the main camera's render takes the frame (the reflection probes keep the painted water).
  First tried as a marker in the scene's alpha plus a full-screen pass: 0.5 ms dearer, and in the way of the glass's
  own alpha marker.
- **The looks** (`inland.ts`, `vendor/presets.js`): his `river`, `lake` and `lagoon` presets over the panel defaults,
  sky entries left out. One instance wears one look at a time: the one most of the water in view has (rays through the
  screen, near water counting more), with hysteresis; colour and clarity blend over about a second, the parameters
  that set the wave pattern's scale switch at once. **One departure**: his lagoon is a clear tropical one over white
  sand; Accra's are silted, so the lagoon look keeps its preset's waves and takes the river preset's water. Which
  water is what: a named body of 5 ha or more speaks for its own extent (Weija a lake, the Pambros salt ponds a
  lagoon, Korle a lagoon although OSM tags it a river); then the largest named body on connected water; then shape
  (long and narrow is a river). The bed under inland water is mud, not gpuocean's sand (`accra.bedColor`).
- **Sheltered sea** (`water.worker.ts sheltered()`, `wave_common.wgsl accraCalm`): the Densu delta is below sea level
  in the heightmap, so it is the sea instance's, and was open sea with swell, whitecaps and white sand shoals. Water
  the open sea only reaches through a gap under 250 m is now marked sheltered: a seventh of the waves, no breaking,
  the river preset's turbidity, mud under it. The delta's seaward pocket at the detail domain's south edge is still
  open sea in the data.
- **Beach puddles**: cells the land cover calls water on the open beach are surf; the terrain no longer paints them
  (all qualities).
- **Night**: gpuocean's full moon lights the water like a dim day and the game's night is far darker, so at night the
  frames go in at 0.4 of the day's gain (`GpuSea.nightGain`); the reflected sky is unaffected.
- Not there: shadows of the city on the water (the frame replaces the terrain's lit colour), the swash film (inland
  the water ends at the terrain's edge), two looks in one view.

## What cuts the cost

- **Nothing rendered with no water in view** (`scenes.ts sweep`: rays through a grid of screen points, the ring
  heightmap or the look grid asked along each), and not for water only on the far horizon either (sea beyond 30 km,
  inland water beyond 20 km).
- **The sea bed is not drawn** under a drawn sea (`terrain.ts setSeaCull`): nodes wholly below -1 m are left out and
  deeper vertices go behind the far plane. It was shaded and then covered: 0.6 to 1.6 ms.
- **Land fragments leave the surface shader at its first line.** The grid runs over land wherever a cell holds some
  water; those fragments computed everything and then had zero coverage. (WGSL allows no derivative after such a
  return, so `fs` takes its derivatives first.) About half of the inland water's cost, and some of the sea's.
- **The swash film only within 200 m** of the shore (it was 450): from 150 m up the picture is the same without it
  (`watershots` `shore150`, `shore300`), and it is the dearest thing here, 1 ms of CPU for the chain and up to
  another of GPU for the ribbon. The chain also no longer simulates gpuocean's island (96 of 256 columns).
- **Inland**: vertices by the water pyramid, blocks by the look grid, no foam simulation (nothing breaks on water
  that calm), the frame at 0.8 of the sea's size.
- **Frustum culling**: the grid's index buffer regrouped into 16 x 16 blocks, only those in view drawn (the surface and
  the floor share them). gpuocean drew all 263k vertices twice.
- **Inland and deep**: vertices with only land around them, and floor vertices deeper than 45 m, go behind the far
  plane in the vertex shader.
- **Distance LOD in the shader**: layers, ripples, foam plates, caustics and the sea bed are not fetched where their
  weight is already zero. Same picture.
- **The floor** at half the frame's size (0.75 on Ultra), not at all above 260 m; **the swash chain** (CPU) rests when
  no film is drawn; **no MSAA** on the ocean frame (the game's FXAA comes after the composite); ocean frame at 0.75 of
  the drawing buffer on High (`?qset=oceanScale:…`).
- **Backface culling does nothing here**: the surface is a heightfield, every triangle faces up. Left off (a folded
  crest would open a hole).
- "Nanite-style": the grid already is a continuous level of detail (cells grow 12% a ring from 0.4 m to hundreds of
  metres); what was missing was culling it and a level of detail in the shading.

## The far sea

gpuocean filtered every wave layer by one isotropic pixel footprint, so all of them went out at the same distance: the
waves and whitecaps ended in a line, and beyond it the sea was a flat mirror. Now the footprint is per layer along its
travel direction (a pixel at a grazing angle is long along the view and narrow across it), what is filtered out is kept
as roughness (wider glitter, mean Fresnel), and the whitecaps thin out into their mean. Near the camera these reduce to
gpuocean's own expressions.

## 17 Oct 2026: each water body customised in its Properties

Kobina: "customise a water body in the properties docktab": gpuocean's presets selectable, sky and environment
reflection switches, the land's depth where the water is (depth, edge, falloff, taper; land above the water level
inside it is an island), an underwater view switch, all laid out as the dock panes are. (His list ended at "6." with
nothing after it.)

**The Sea** (clicking open sea now selects the Sea row; its Outline row is still in Layers, and the Outline section's
button selects it). Its Properties, in order: Sea (drawn, brightness), Look, Reflections, Sea bed, Under the water,
then gpuocean's groups closed, Plain sea, Outline. Kobina's two saved changes (under-water fog 0.1, surface caustics
0.15) stand.
- **Look**: Preset = Accra's sea (the game's own) or gpuocean's sea, river, lake, lagoon, applied as its panel applies
  one (`inland.ts presetParams`: every number of its water groups from the preset or the panel default) into the
  row's record, one undo step; not its sky and clouds (the game's) nor `waveDir` (Accra's swell heading is geography).
- **Reflections**: Sky and Sun glitter are two uniforms at a new seam (`accra.frame.zw`, ocean.wgsl: off, the surface
  shows the water's own colour). **Surroundings** (`composite.ts envSea`, `Quality.waterEnv`, `waterEnvOn`): gpuocean
  draws a second target (`fs_env`: normal x, z, unresolved roughness, share not under foam) into a second canvas,
  uploaded like its frame; the composite marches the reflected ray across the scene's depth from where the view meets
  the water, with gpuocean's own Fresnel and its rSky tilt, and blends what it meets in by that Fresnel. A first try
  with a stand-in normal and the sky's reflection subtracted by estimate darkened the shore to orange streaks and the
  stand-in waves did not match the real ones: both gone. Savings: a skyline pass (per 4-px column the highest pixel
  holding any scene, 270 rows, dilated a column) stops a ray when it rises above it and skips a pixel with nothing
  above it (open water costs almost nothing); a ray ends 150 m above the water; nothing drawn above 400 m; the second
  target drawn and uploaded every other frame on High (`envEvery`). Default on Ultra, off on High.
- **Sea bed**: Depth, Edge, Falloff, Taper (`water.worker.ts seaBed`, `src/render/water/seaBed.ts`). Where the sea is
  (inside its extent, below sea level), beyond Edge m of the nearest shore (the mainland's or an island's: ground above
  sea level inside the extent is left alone) the bed falls to Depth over Falloff, Taper shaping the fall, with the
  pipeline's kind of banks and hollows (an eighth of the depth). Always made from the heights as the pipeline made them
  (kept the first time). The result goes into the heightmaps in place (the samplers re-read their rows:
  `TerrainSampler.reread`), the terrain's textures (`TerrainRenderer.setHeights`: only the sea's rows, staged at
  `stageRateMB`, `sendRows`), its culling boxes (only grown), gpuocean's beds, the place worker (`placeHeights`).
  None of the four in the record: the pipeline's bed (Reset).
- **Under the water**: the Underwater view switch (`GpuSea.dive`, from `Quality.underwater`) above gpuocean's
  under-water numbers.

**Water bodies** (drawn and the city's own): their Properties gained Look, Reflections, Bed and gpuocean's groups,
saved with the body (`WaterBodyRec.ocean` / `.bed`, `cityWater[].ocean` / `.bed`; a city body saved for its look alone
keeps its outline as mapped).
- **Look of its own**: a body with one (`data.ocean`, WaterLookRec) is a slot of its own in the inland water's looks
  after lake, river, lagoon (`inland.ts InlandCustom`, `InlandLooks.slots`): the worker gives each look cell the slot
  of the body with most of its water (`water.worker.ts inland`, `custom`), and the instance wears it when it has the
  view, as it wears the three. Its numbers change live (`setCustom`); a new or dropped slot makes the inland water
  again. Its reflection switches ride in its numbers (`reflSky`, `reflSun`), faded with the look.
- **Bed**: Depth, Edge (the water stays shallow), Falloff, Taper (`gen/place/water.ts BodyBed`); its kind's own bed is
  depth INLAND_DEPTH, edge 0, falloff depth / 0.15, taper 0.5, the same bed as before. **Islands**: in the city's water
  (already a bed) ground more than 1 m above the level; in drawn water (dug into the ground, which stands above its
  level on any slope) ground the brushes raised so. An island is left as it is, gets no water, and its shore is a
  shore. A large body's outline is rasterised on the lattice and its distance taken from the distance transform
  (`src/gen/distance.ts`, moved from the water worker), exact only near the outline: Weija's 1,074-point outline over
  millions of lattice points was billions of ring tests. A body's jobs are one at a time, the newest after.
- **Under the water**: the Underwater view switch on a body's own look. The camera's floor over inland water is now
  its surface (`FreeCamera.waterFloor`, `InlandScene.levelAt`) unless the body lets it under; under it, gpuocean takes
  its depth from the body's level (`WaterScene.levelAt`) and the sea's composite pass lays the inland frame and its
  murk from that level (`source()`, `uLevel`), the terrain not laying it then.
- Not yet: the surroundings in inland water (the terrain lays that frame inside the scene's own render, so the
  composite does not know its surface there; it needs a marker in the scene's alpha and the levels on the GPU).

**Fixed on the way**: connected water was one stretch with one level, the first body's found: Weija, the Densu below
its dam and the salt ponds are one stretch, so the reservoir's surface was at the ponds' 0.73 m, under its own 4.7 m
bed (from above it looked right only because the terrain lays the frame on its water pixels). Each water cell now
takes the level of the body nearest it through the water (13.74 m on Weija, 0.99 on the Densu below it). And
`__accra.look()` over the sea takes the height above the surface, not the bed (since the camera could dive, the water
tools' sea poses were under the water).

Perf (uncapped interval, median of 5 to 7 rounds x 240 frames, M3 Pro, Chromium with WebGPU, 1920x1080; load 3 to 6
from other sessions, so +-0.3 ms; `tools/waterprof.mjs` with variants `env`, `pass.march`, new pose `jamestown`):
- Surroundings, High (16 steps, second target every other frame): +0.4 sea, +0.5 coast, +0.4 jamestown, +0.4 shore
  (on against off). First version (24 steps, every frame, no skyline): +0.5 to +0.8, the march 0.7 at the coast.
- Surroundings, Ultra (32 steps, every frame): +0.6 sea, +1.0 coast, +0.9 jamestown.
- Reflection switches, looks, presets, the bed's numbers: uniforms or data, nothing per frame.
- Sea bed reshape (`scratchpad bedprof`): the job 0.3 to 0.7 s in the water worker (1.0 to 1.4 s at load 6); first
  version uploaded ~16 MB of rows in one frame, a 0.73 s frame; staged, the worst frame after it 20 to 22 ms against
  19 to 26 before it.
- Memory: the second target 4.7 MB at 1080p on High while it is drawn (`oceanAux`). gpuocean's own frames are still
  not registered (from before).
- Not measured: under inland water (the composite pass then runs as under the sea, +1.4 ms there on 15 Oct); Low and
  Medium (none of this draws there but the bed); other hardware.

## 18 Oct 2026: the surroundings in inland water; every Properties pane as config

Kobina: "add the surroundings reflection to the inland water too. then organise the properties panel settings options
[...] as the Road entity dock panel [...] panel groups, and sections, inner section [...] toggles [...] (the label
toggles it, wrapping and htmlFor) [...] all entities' properties panel like that, based on config [...] externalise the
road dock tab one and make it available to the road properties panel [...] make panel groups collapsible".

**The surroundings in inland water.** The terrain lays the inland frame inside the scene's own render, so the sea's
composite pass does it afterwards for those pixels: the terrain marks them in the scene's alpha (`WATER_MARK` 0.125,
`setWaterMark`, only on the frames the pass runs for them, which writes alpha 1 back; the glass's SSR pass on Ultra keeps
a mark below 0.2), the inland instance draws its own second target (`aux`, every other frame on High), and the
surface's height comes from a coarse grid of the bodies' levels (`levelCoarse`, 80 m, R16F, from the water worker),
found under the bed's point and refined once at the crossing. The march is the sea's (`envReflect`, shared). The pass
now runs for the inland water alone too (`seaOn` off: nothing of the sea's frame read). Switches: the Water bodies
group's Surroundings (all inland water, default `Quality.waterEnvOn`), and a body's own (its look's `env`).

**Panes as config** (`src/editor/ui/panel`): `items.ts` (the items and one-line builders: group, section, sub, slider,
toggle, check, select, color, text, button, buttons, note, row, divider, custom), `Panel.tsx` (draws them with Clay's
controls), `props.tsx`; an AccraModule gives `panel(e)` and registration makes it the Properties. Clay's `PanelGroup`
collapses as a section does and has a `plain` tone; its `Toggle` is the road sides' switch, the label wrapping and
naming it (`htmlFor`), its old check box `Check`. The Inspector's Object block is a plain band, shut. The Roads dock tab
is `src/editor/panels/roads.tsx` (the vendored RoadsPanel.tsx re-exports it) and a drawn road's Properties are its
`roadSelectionItems`; the road sides are `roadSidesItems`. Every settings row (Sky and its parts, Ground, Sea, Water
bodies, Sound, Street life) is config with bands (`SettingsSpec.bands`): the Sea's are Sea (Drawing, Look,
Reflections), Sea bed (Shape), Under the water (View, Seen from under), gpuocean (shut), Plain sea, Outline (shut); a
water body's the same. The other entities' panes were rebuilt the same way, each a band titled with the entity's name and its sections (by
five agents in parallel from one brief, reviewed): blocks, city and placed buildings (`placedPanel` moved into
placedBuildings.tsx, the dead `PlacedProps` and `AssetProps` deleted), landmarks, fuel stations, city roads
(`cityRoadPanel`: the road's band, Sides, the node or junction picked, Edits and bake), structures, named areas and
ways, drains, hedges, walls, power lines, paint and sculpt layers, placed assets, plants, planted areas, settlements,
fishing beaches, text, effects, sounds, and bridges (Clay's Bridges tab as config like the Roads tab:
`src/editor/panels/bridges.tsx`). Every kind present was selected on :5186 with no console error; the kinds the world
has none of were made with their modules' own factories, checked and undone. A field's default key ignores its
label's change mark " •" (a slider that gained it mid-drag would have been made again).

**All the panes in one folder** (Kobina: "move the dock panel configs into separate files, all in one folder"):
`src/editor/panels/`, a file per pane named for what it shows (block, building, cityRoad, drain, sea, water, sky, ...),
and `panels/index.ts`, the registry: module id -> pane, attached when the module registers (`accra.ts setPanes`), so no
module imports its pane. The settings rows' files give their specs (`seaRow`, `skyRow`, ...), which
`modules/index.ts` makes into modules; `modules/world.tsx` is gone (split into sky, ground, sea, waterBodies,
streetLife, ambience), and so is `modules/roadPanel.tsx` (its two helpers went to cityRoads.tsx). Dock tabs that show
the selection are there too (roads.tsx, bridges.tsx). Every pane drawn again on :5186, no console error; build clean.

Perf (uncapped, median of 5 to 7 rounds x 240 frames, M3 Pro, 1920x1080, `tools/waterprof.mjs` variant `inland.env`;
the machine at load 5.6 to 7.4 from other work, frames inflated, +-0.5 ms):
- Inland surroundings, High (off by default): +0.5 Korle Lagoon low, +0.3 over the lagoon, +0.4 the Odaw, +1.1 low on
  Weija (march 0.4; the rest is the composite pass now running for inland water alone, the skyline, the second target).
- Ultra (on by default): first +1.6 to +2.2 low on Weija with 32 steps and the second target every frame; with the
  inland march at High's 16 steps (`uEnvStepIn`) and the second target every other frame, +1.2 there and +0.7 on
  Korle low. Over Ultra's 1 ms allowance at Weija: put to Kobina.
- The panes: editor UI, nothing in the frame loop.

## 18 Oct 2026 (later): a hidden body goes at once; every piece of water a row; Layers search; the panes tidied

Kobina: hiding a water body in Layers "takes a long time to go, same for when I unhide it. let's make it fast; [...]
show an indicator in the status bar after the stats"; the panel groups' caret on the right as a cyan chevron; no
"gpuocean" in Clay; a body's pane: reflection amounts, Mapped as and Area in Object, the second group named Features
with the underwater view in it, Object last, descriptions as tooltips; Layers: a search at the bottom, a filter of kinds
and standard groups with check boxes, rows for the city's buildings, trees, roads, power lines; water left on screen
with City water hidden, with no rows ("put the small ones under one name [...] max 10-15 new items").

**Hiding is a mask, not a rebuild.** A body's eye used to make all the inland water again without it (the water worker,
3.7 s here, 11 s with the machine loaded, then a new renderer: its pipelines on the page). Now the place worker finds
the body's water cells once (`waterMasks`, src/gen/place/water.ts `waterMask`: inside its outlines and within its
lines' width, a cell further out where the pipeline's classes say water, every cell inside a painted body), grouped by
64-cell tiles, and `GpuSea.hideInland` writes those tiles of the inland water's shore field as land
(src/render/gpuocean/hidden.ts, `GpuOcean.setShore`): 8 KB a tile, no water is drawn there, the terrain shows the bed.
Shown again, the tiles are written back from the scene's own copy. The masks are kept across a rebuild of the inland
water (written into each new one), and the camera's floor ignores hidden water. The rebuild now always has every body
(hidden ones masked after), so an eye never starts one. Measured (`tools/editor/hidecheck.mjs`, High, load 12): Korle
Lagoon hidden in 90 ms (masked) / 122 ms (drawn), shown in 89 / 112; City water (291 bodies) hidden in 1.3 s / 2.3 s
drawn, shown in 0.29 / 0.36 s. Low and Medium were already fast (flat surfaces) and now go at once too.

**The status bar's indicator** (src/editor/busy.ts): `busy(label, promise)` files a job until it settles; after the
readouts a cyan spinner, the oldest job's name and "+n" (all in its tooltip), once a job has run 250 ms (a brush's
quick jobs never show). Filed: a body's layers ("Water body: …"), the masks ("Hiding n water bodies"), the inland
water's rebuild, the sea's outline.

**Every piece of water a row** (pipeline waterbodies.py, by an agent, then clipped): water.json's `bodies` are as
before (+ `more`, further parts of a body: none in OSM today), and `extra` holds the rest in 12 rows: the Densu, Nsaki
River, Kutubor, Gbame Drain, Chemu Lagoon, Odo River, Oshiu Stream, Lafa, Kpeshie (named waterways with 50 cells or
more, the most first), Other rivers and canals, Streams, Ponds and small water (OSM areas too small for hydro, water
only the satellite saw). A waterway line is clipped out of hydro's bodies (the Densu runs through Weija: hiding the
Densu cut a band through the lake until then). 0 of 333,308 inland water cells are left outside every row. The old
analysis's 116,125 was wrong: with the lines painted, the Densu joined Weija to the sea. In the editor
(modules/water.tsx) they are City water rows of several pieces (`multi`: `more` outlines, `lines`): picked (within 6 m
of a stream's line), hidden, a look of their own (a custom slot covers all its pieces: water.worker.ts), outlined while
selected (a FatLine of every piece); not reshaped, no Bed. Saved looks are kept by their key (`ww:` / `wc:`). The
three places Kobina pointed at: the Densu; the Nsaki River; the other rivers and a pond by Weija.

**The panes.** Panel groups' chevron: cyan, at the right end, turned while folded (controls.tsx). The Object group is
drawn by the pane last (src/editor/ui/panel/ObjectGroup.tsx; a pane files rows there with a group keyed `object`), shut.
A field's `hint` is its label's tooltip (a `display: contents` wrapper with `title`: RangeSlider and HistorySlider stay
byte-identical) and a section's `hint` its title's (`Section tip`); settings rows' group notes are those tooltips. A
water body's pane: Features (its level, Look, Reflections: each switch with an amount 0 to 2, Under the water), Bed,
Water settings (gpuocean's numbers, shut), Object (Mapped as, Area or Length). The Sea's the same: Features (Drawing,
Look, Reflections, Under the water), Sea bed, Water settings, Plain sea, Outline, Object. No "gpuocean" left in what
Clay shows (labels, notes, the sea's notes in the location drop-up). The surroundings' amount is a uniform in the
composite pass (`uEnvAmt`: sea, inland; a body's own from its look worn, `reflEnvAmt`); the sky's and the sun's are
gpuocean's own weights (`refl`), which the switches already set.

**Layers** (by an agent: src/editor/ui/LayerFilter.tsx, layerFilter.css, a seam in Hierarchy.tsx): a search at the
foot over every row (name and kind; matches in shut groups shown with their groups, opened for the search only; a key
press redraws only the field, the rows follow in a transition: 13 to 78 ms with 2,674 rows), and a funnel listing the
kinds (by module title, with counts) and the standard groups, a check box each (mixed when some are hidden), Show all
and Hide all; each one undo step.

**The City rows** (by an agent: src/stream/cityLayers.ts, src/editor/modules/cityLayers.tsx, src/editor/panels/city.tsx):
a City group in Layers with Buildings, Roads, Street detail, Trees and plants, Walls, Power lines, Traffic signals;
their eyes are views (while editing, not saved, all back on play). A hidden part's objects are taken out of the scene
into a holding group (`Streaming.setShown`; chunks that stream in later go there too), its props by part
(`Props.setShown`: utility poles with Power lines, traffic lights with Signals, street palms with Trees, building
detail with Buildings), the late systems (trees, grass, signal heads) when they arrive; the picker and the modules' own
hit tests skip what is hidden. With every root eye off the canvas is empty but the pending road-edit ghost; labels are
HTML over it (L). Hand-built models, Road structures, Drains, Hedges: their eye was already a saved `hidden`, not a view.

Perf (city rows; uncapped, median of 5 interleaved run pairs x 3 x 240 frames, M3 Pro, headless, 1920x1080, High; before
= the same tree without the change on a second server; load 5 to 31 from other sessions): CBD 150 m 14.10 -> 14.20 ms,
street 1.7 m 14.20 -> 14.10 (noise); draws and triangles unchanged; nothing per frame; a click 1.5 to 3.3 ms. Everything
hidden: 14.3 -> 11.4 ms at the CBD pose. The rest of this round adds nothing per frame but a uniform (the surroundings'
amount) and one multiply in the march's blend (not measured on its own); the masks are written on an eye's change only;
levelAt asks the masks only while one is hidden. Hiding and the search are editor work.

**Kobina: "45 on a 60 Hz screen, 75 on 120, used to be 58-60 and 110-116; it was all good until today's changes".**
Measured the committed tree (HEAD a668255, a copy served on :5199) against the working tree (:5186), alternating page
loads, uncapped, 1920x1080, High, 240 frames a pose. Play mode, 2 rounds (loaded machine): bench 13.9/14.2 vs
12.9/13.5 ms, Korle 11.8/12.0 vs 11.8/11.5. Editor open (the saved fluffy sky applied), 4 rounds on a quiet machine:
bench 6.6 vs 6.5, street 6.7 vs 6.7, air 6.8 vs 6.65, Korle 4.25 vs 4.3. No difference; the same tree swung from 8.8 to
6.6 ms (Korle 7.0 to 4.4) when something else stopped using the GPU mid-run. Data changed since yesterday: water.json
only (read by the game on Low and Medium). The drop he saw was the GPU shared with the headless browsers the agents
and the checks ran this morning (three agents, about two hours). Note: `?harness=1` never boots the editor, so the
saved settings (the sky's look) are not applied there; measure with the editor open to see what Kobina sees.

**Wind speed** (Kobina: "regardless of how I reduce the ripples and waves values, they only control size, not the
velocity. add a wind speed control which affects how fast the ripples and waves form"). gpuocean moves each wave
layer and ripple at its deep-water phase speed (from its wavelength), so amplitude never changed the speed and
wavelength only as a side effect. `windSpeed` (vendor spec.js, first of the waves, 0 to 4, 1 = gpuocean's own) runs
the water's clock (ocean.js `update`: the layers' and ripples' phases and `time`, so the caustics and the foam's drift
too; the foam's life stays in real seconds). It is in the Sea's Waves, each body's Water settings > Waves and each of
the Water bodies group's three looks; a body's look eases to it as its other numbers do; a preset sets it back to 1.
Buoyancy follows (it reads the layers' phases). Checked (High): wind 2 doubles the sea's wave and ripple phase rates
(0.0252 -> 0.0503, 0.144 -> 0.289 a second), the inland water's and the clock's; 0 stills them; 1 again as before.
Cost: one multiply a frame.

## 18 Oct 2026 (evening): inland water's solid edge; its edge offset

Kobina, with a picture of a lagoon's edge: "non-sea water bodies ... have this fluffy edge ... why does it make the
water look like it's on top of the land even when it's not (such that you can sometimes see the water bed in between
the water edge and the water itself). can we give them solid edges? ... also I want a water setting, edge offset,
this determines an inner edge where water is actually drawn away from the actual edge."

Why it was fluffy: two edges, neither of them solid. gpuocean's inland water reached `INLAND_REACH` (12 m) past the
ground classes' water and faded out wherever its column thinned (`waterM`, 2.5 to 9 cm), with the waves moving that line
and gpuocean's own wet sand (MUD) drawn where it thinned; and the terrain laid the frame only where its class lookup
had water, and that lookup is jittered (by up to 0.85 of a 10 m cell, for natural borders between land classes) and
blended over 3 m. Between the two lay a band of pale bed under a film, frayed on its outer side: "the bed in between".

Now (High and Ultra, where gpuocean is the water):
- vendor `ocean.wgsl` fsMain: inland water covers the ground wholly out to a line `accra.shore.z` m inside the game's
  own edge (the shore field's -12 m), smoothed over one pixel's footprint, and has no sand of its own. The bed falls
  away from that edge (`accraPond`), so the water is never a film inside the line. The sea is unchanged.
- `terrain.ts`: the frame is laid wherever the classes without the jitter hold any water (`gLay`: a bilinear 2 x 2,
  out to half a cell past their edge, so gpuocean's edge is always inside it), and the wet bed is drawn from the same
  unjittered lookup, eroded (smoothstep 0.6 to 0.85) so it stays under the water. Four more texel fetches of the class
  texture a terrain pixel, on High and Ultra only (`uWaterOwn`).
- **Edge offset**: a group of its own in gpuocean's spec (`edge`, `edgeOffset`, 0 to 20 m, marked `inland`), shown as
  each body's Water settings > Edge and as each look's in the Water bodies group; the Sea's Properties leave it out.
  host.ts writes it to `accra.shore.z` each frame; a look eases to it like its other numbers.

Checked: six edges at 45 m (Sakumono, Korle, ponds near Pambros): the pale band and the frayed rim are gone at the
inland ones (before/after sheet in the scratchpad, not kept); the sheltered sea-level water the sea instance draws
(Pambros, the Densu delta) is the sea's and unchanged. Isolated single water cells on grass are now small clean pools
instead of glints.

Perf (A/B, committed tree :5199 against this :5186, High 1920 x 1080, 4 interleaved rounds x 240 frames, uncapped):
bench 9.9 -> 9.8, street 10.1 -> 10.1, air 9.5 -> 9.9, Korle 8.1 -> 8.2, Sakumono at 45 m 8.6 -> 8.8 ms. The machine was
loaded (other sessions' builds; load average 4): every frame was main-thread bound (cpu = frame), so a GPU cost under
about half a millisecond cannot show here. Not resolved: the four extra fetches' cost on the GPU alone.

## 20 Oct 2026: god rays under the water

Kobina: "let's add God rays to the sea (something togglable in gpu ocean water since I suppose it's the source of all
water)". Built by a worker of the graphics round; uncommitted, awaiting his word.

**What it is** (src/render/gpuocean/composite.ts, `GOD_FRAG`, `FIELD_FRAG`, `godAt`, `godRays()`): with the camera under
the sea or under an inland body that lets it (its look's Underwater view), by day, above 40 m:
- the shafts' pattern is gpuocean's own caustic web (vendor ocean.wgsl `causticWeb`: two lookups of its ripple field
  capTex at xz / 13 cs and xz / 8.7 cs, drifting with its clock), made on the game's side: `FIELD_FRAG` blends
  gpuocean's capillary noise (its heights, uploaded once as R16F 256 x 256) in the instance's five scrolled copies
  (`GpuOcean.ripples`, waveField.js `data`, as this frame left them) into a 256 x 256 target each frame, so the web
  morphs with the ripples as gpuocean's does. Looked up in world metres (offsets in doubles), so it does not jump when
  the floating origin moves. The shafts' web is two times coarser than gpuocean's and softer (`pass.god`: cell 2,
  sharpness 0.35 against its 0.6): at its own scale the strands were 10 cm wide and a metre apart, too many and too
  thin to read, and grainy with few steps;
- `GOD_FRAG`, at half the drawing buffer's size: along the view ray (to the scene, to the surface's underside, at most
  80 m), 8 steps (High; Ultra 12) jittered by interleaved gradient noise, spent in the nearest 24 m at t = R u^2; at
  each the surface point its light came in at, up the refracted sun (Snell, n 1.333: the horizontal part of the sun's
  direction over 1.333, as gpuocean's `sunDirWater`; so the shafts converge on the refracted sun), the web there, the
  beam dimmed by the water's extinction (the composite's `uSigma`) from the surface down to the sample (D / mu) and
  from the sample to the eye (t), scattered by gpuocean's forward phase (its `beamGain`, Henyey-Greenstein g 0.6,
  clamped 0.45 to 3). It adds what the murk (isotropic, uniform) lacks: the web's departure from its mean times the
  phase (the dark side at 0.35 of the bright, so the shafts read as light on the murk, not dark spokes) and a share
  (0.35) of the phase's excess as a glow towards the sun. Beyond 24 m only that glow, in closed form. The web loses its
  focus with depth (sharpness x exp(-D / 16 m)) and where the steps cross the sheets of light coarsely (its level of
  detail: softer there, so no grain); the shafts fade from 14 m down and are gone at 40 m (the march stops there);
- the composite takes them from the half-size target as four bilinear taps round the pixel (a tent over about three
  texels: the jitter averages out), each weighed by how near its ray's end (alpha) is to the pixel's, so a near
  object's edge does not take the shafts behind it;
- their colour is the murk's hue in the day's light (as `uMurk`, without the camera's depth), times the in-scatter per
  metre (the water's green extinction, at least 0.03 / m: Kobina's sea is set very clear, fog 0.1, and gave 0.009) and
  the strength. None at night (gpuocean's sun is below the horizon), fading out as the sun goes below 0.25 (sin of
  its elevation in the air).

**Togglable in the water**: `godRays` in gpuocean's spec (vendor spec.js, underwater group after its caustics, 0 to 3,
default 1; recorded in vendor/README.md). The editor makes it from the spec: the Sea's Water settings > Seen from under
> God rays, each water body's own (its look's numbers, eased as its others are), and each look of the Water bodies
group. 0: nothing marched for that water. `Quality.godRays` the steps (Low 0, Medium 0: no gpuocean, no way under the
water; High 8, Ultra 12); 0 leaves it out of the shader, no field, no target.

**Off means nothing**: with the camera above the water `uGod.x` is 0, the two passes are not drawn and the composite
never reaches the code (it is in its under-water branches). Its two programs are made and drawn once when the pass is
added to the chain (`initialize`): 118 programs with `?qset=godRays:0`, 120 with it, before any dive and after.

Perf (1920 x 1080, uncapped, interleaved on / off on one page through the sea's `godRays`, paired per round; M3 Pro,
headless Chromium with WebGPU; `node tools/godrays.mjs`). The machine was shared all evening with other workers'
profilers (vehicles, sea life) and Kobina's Brave: load 4.6 to 13, frames doubled whenever another browser ran. The
rounds taken without another browser running:
- High, under water: up towards the sun 5.9 -> 6.1 ms (+0.3 paired), level towards the sun 8.0 -> 8.2 (+0.2, its three
  quiet rounds), down and away 7.7 -> 8.1 (+0.4), across the sun +0.4 (mixed rounds); with another browser running
  (frames 14 to 18 ms) +0.6 to +1.2;
- High, the two passes alone (drawn nine times a frame, `pass.repeat` 8; up, quiet): 5.6 -> 7.8 ms, 0.24 ms a frame;
  4, 6 and 8 steps measured within 0.1 ms of each other: the cost is the passes, not the steps;
- Ultra (12 steps), under water, loaded rounds (frames 12 to 18 ms): level +0.3, up +0.5 paired;
- above the water and in the air, a page each, A B A (`?qset=godRays:0` as B): above 5.7 / 5.6 / 5.7 ms; in the air
  (streaming) the fastest rounds 5.5 / 5.4 / 5.3 ms;
- memory `godRays`: 4.4 MB at 1080p (the half-size target 4.15 MB, noise and field 256 KB); draws +2 full-screen passes
  under water only; main thread: two render calls and about thirty uniform values a frame under water (not measured
  on its own).
First tries: at full size in the composite pass itself the IGN grain was a woven texture over the shafts; at half
size with a 2 x 2 upsample it was blotchier; the tent of four taps and the softer, coarser web fixed both.
Shots: docs/screens/looks/godrays/ (`before/` the code before the change, `off/` and `after/` this build with
`godRays:0` and as shipped, the same poses, and `sheet.jpg`). The sea off Jamestown now has sea life in it (another
worker's), so `before/` has none and `off/`, `after/` have.

Not done: shafts from above the water looking down into clear shallows (the sea bed is culled under a drawn sea, so
the composite has no depth under the surface there; gpuocean's own surface already shows its caustic web on the bed);
shadows in the shafts (a canoe or a rock over them does not cut them: gpuocean's own closed-form cones need its
bodies, which the game does not give it); the moon; the terrain's caustic web on the bed is its own noise, not
gpuocean's, so the shafts do not land on its strands.

## Tools

- Dev server: preview `accra-water` (:5178, `tools/vite.water.config.ts`, HMR off, own dep cache).
- `node tools/watershots.mjs [--plane] [--night] [--q=ultra] [--qset=ocean:1] [--poses=…]` → `test-results/water/`.
  Launches Chromium with WebGPU; **the stock harness browser has none, and there the page falls back to the GLSL
  ocean** (the tool prints which sea it got).
  `--eval='…'` runs in the page first (e.g. `__accra.gpuSea.inland.looks.pin = "lake"`). `--qset=ocean:1` is the way
  to get the GLSL fallback: this Chromium has WebGPU even without the flags.
- `node tools/waterprof.mjs [--q=ultra] [--poses=…] [--variants='{"seaOnly":{"inland.on":false}}']`: plane against
  ocean, interleaved; a variant is a set of assignments on `__accra.gpuSea` by path (`ocean.scale`, `ocean.skip.floor`,
  `ocean.params.layers`, `on` for no sea at all). It is the only timing to trust here: GPU timer queries on this Mac
  return nonsense, and `cpuMs` in an uncapped run is mostly the GPU's back-pressure.
- `node tools/godrays.mjs [--shots=dir] [--prof] [--steps=4,8 --repeat=8] [--q=ultra] [--qset=godRays:0 --live=0]`:
  the god rays at poses laid out from the sun off Jamestown (up, level, down, side, waterline, above, air), with the
  editor's saved world; shots, on / off interleaved (paired per round), steps against off, the passes repeated.
- `window.__accra.setTerrain({ ocean: false })`: the plane and the painted water back, for an A/B in one page.
  `gpuSea.pass.debug = 1 | 2`: the ocean frame alone, its coverage. `gpuSea.inland`: `.on`, `.looks.look`,
  `.looks.pin`, `.looks.table`, `.scene.looks` (the votes), `.ocean.params`. `water.debug = 1..4` on the GLSL ocean.

## Gotchas

- The Browser pane pauses `requestAnimationFrame` while hidden (`ready` never resolves): use the tools.
- WGSL: a `textureSample` or a derivative after a `return` that not every fragment makes does not compile; `discard`
  does not stop the shader running (it only drops the write). Hence `textureSampleLevel`, derivatives taken at the top
  of `fs`, and vertices behind the far plane.
- A river is narrower than a far grid cell: culling vertices by point samples of "is there water here" drops it.
  Hence the pyramid (`accraInland`). And a vertex's level must be the nearest water's, not the ground's under the
  vertex: on a hill beside a river the surface would be lifted off the river.
- The terrain's fragment shader is at 14 of WebGL's 16 texture units with the water frame.
- The ground classes' water and the pipeline's hydrology disagree in places: connected water is not one kind (Weija,
  the Densu and the salt ponds are one stretch), the Densu delta is "sea", and the detail domain's south edge cuts
  through it.
- A culled vertex takes every triangle that touches it: `accraInland` asks that the land reach 2.2 cells out in four
  directions, or the far coast grows teeth.
- TypeScript's DOM lib has WebGPU's interfaces but not `GPUTextureUsage` / `GPUBufferUsage` (`webgpu-flags.d.ts`).
- `texImage2D` from a WebGPU `rgba16float` canvas into WebGL `RGBA16F` keeps HDR values, premultiplied as they are with
  `premultiplyAlpha` on.
- The game's clear water shows the heightmap's sea bed: a pale shoal and a flat polygon off Jamestown are in the data
  (the harbour basin, flattened by the pipeline's hydro step).

## Not done

- Inland water on Low and Medium, and without WebGPU, is still the terrain shader's interim shading.
- Cloud reflections (see above); a film on more than one stretch of shore at a time; the ring's coast has no coast
  field, so no beach film there.
- The surroundings reflected in inland water (see 17 Oct).
- `ATTRIBUTION.md`: the three foam plates' source is not recorded (they came with gpuocean).
- The vendored files are edited, unlike `src/sky/vendor`. Moving the seams upstream into gpuocean (a pluggable coast,
  an output mode, the culling) would let this be a plain copy again.
