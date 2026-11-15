# Depth session: reverse-Z with float depth, so the near plane can sit at 1 cm

Started 7 Nov 2026 from the editor session. Kobina keeps finding pole tops, cables and anything he flies or zooms close
to sliced open by the near plane. Today `src/main.ts` sets near = clamp(0.12 x height above ground, 0.2, 2) m (and
down to 0.15 m beside power lines, the editor session's stopgap of 7 Nov), far 90 km, standard depth.

## Step 1 (7 Nov): investigation, nothing in the game changed

### Verdict

Build it. Reverse-Z with a 32-bit float depth buffer holds a near plane of 1 cm with no z-fighting out to 20 km, on
the ground and from the air, and costs nothing measurable on the M3 Pro. Every depth reader needs a small,
compile-time change (an `#ifdef`, no runtime cost); about ten places in eight files, listed below with their owners.

### Support

- three r186: `new WebGLRenderer({ reversedDepthBuffer: true })` (the option is `reversedDepthBuffer`, not
  `reverseDepthBuffer`). It sets `EXT_clip_control` to 0..1 depth, flips every depth func and clear value, flips the
  polygon offset factor, builds reversed projections for every camera it renders with (it sets `camera._reversedDepth`
  itself on first use), and adds `#define USE_REVERSED_DEPTH_BUFFER` to every non-raw program, which its own chunks
  (packing, depth material, shadow sampling) use. Without the extension it warns and falls back to standard depth.
- EXT_clip_control: present in the Browser pane (Chrome 152, "ANGLE Metal Renderer: Apple M3 Pro"), so Chrome and
  Brave on this machine have it. Safari: enabled in WebKit in Nov 2023 (commit "Move approved WebGL extensions out of
  draft"); web3dsurvey.com reports it in about 98% of Safari reports. Not checked on Kobina's Safari itself.
- pmndrs postprocessing 6.39.5 makes the composer's depth textures `UnsignedInt248Type` whenever the stencil is on
  (ours is, for the open drains), i.e. DEPTH24_STENCIL8. Setting the three depth textures it creates (input, output,
  the stable copy) to `FloatType` makes three allocate DEPTH32F_STENCIL8 (texStorage2D); the composer's depth+stencil
  blit between them stays legal because all three match. Done from `post.ts`, no library patch.
- N8AO 2.0.1 reads `renderer.capabilities.reversedDepthBuffer` and reconfigures itself (its own REVERSEDEPTH path).
  Nothing to change; it compiles that variant on its first render, so the warm-up must render the chain once.

### Measured: z-fighting (tools/depth/zfight.html, Browser pane, 1280x720)

A nearer plane drawn first and a farther one second, so any farther pixel showing is a depth-test failure. 2 km tiles
in local coordinates with model-view matrices made in doubles and `projection * (modelView * position)` in the
shader, the camera 25 km from the origin, as the game does. Figures are the share of the wall's pixels that fight.

| Gap between two walls facing the camera | 50 m | 200 m | 1 km | 5 km | 10 km | 20 km |
|---|---|---|---|---|---|---|
| Today at street level (standard, 24-bit, near 0.2 m), 5 mm | 0% | 100% | 100% | 100% | 100% | 100% |
| Today at street level, 2 cm and 10 cm | 0% | 0% | 100% | 100% | 100% | 100% |
| Today from the air (near 2 m), 2 cm | 0% | 0% | 0% | 0% | 100% | 100% |
| Standard, near 0.02 m, either depth format, 5 mm to 10 cm | 0% | 100% | 100% | mostly 100% | 100% | 100% |
| **Reversed, float depth, near 0.02 m or 0.01 m, 5 mm to 10 cm** | 0% | 0% | 0% | 0% | 0% | 0% |

Also reversed, near 0.01 m: 1 mm apart at 0.5 m and 4 mm apart at 2 m, clean. Ground planes 2 cm and 10 cm apart from
300 m up, looking 10 degrees down: today (near 2 m) fights from 1.8 km (2 cm) and 5.9 km (10 cm); reversed is clean
to 18 km. Coplanar road decals with the game's offset (factor -1, units -4; three flips the factor only under
reverse-Z): clean at street level and from the air in every configuration.

**On Apple GPUs ANGLE stores "24-bit" depth as 32-bit float.** Reversed into a DEPTH24_STENCIL8 texture and into the
canvas's own depth buffer was exactly as clean as DEPTH32F_STENCIL8, and standard depth gave identical failures in
both formats. So on this Mac (and iPhones, and Safari, which also runs ANGLE Metal) reverse-Z works even where the
game draws straight to the canvas (Low and Medium, which have no post chain). On GPUs with a true fixed-point 24-bit
depth (most Windows machines through D3D11, many Android phones) reverse-Z in a 24-bit buffer is only about as good as
today's, so there the canvas needs a check (below).

### Measured: cost of the formats (same page, GPU timer queries, 2560x1440, 48 screen-filling walls)

40 rounds, every configuration once per round in alternating order, p10 of each (the pane was hidden, so medians were
noisy and are not quoted): 0.375 to 0.393 ms for all eight of DEPTH24_STENCIL8 / DEPTH32F_STENCIL8, standard /
reversed, back to front / front to back. No measurable difference, as expected when both formats are the same in
memory. The game itself has not been timed yet: that is step 2's A/B, per preset.

### Every place that reads or writes depth

Changes needed (all compile-time; zero per-frame cost unless said):

| File | Today | Under reverse-Z | Fix | Owner |
|---|---|---|---|---|
| `src/main.ts` (renderer, camera, near rule) | 24-bit, near 0.2 to 2 m | | `reversedDepthBuffer: q.revZ`; set the main camera's `_reversedDepth` at creation (code that reads its matrix before the first render); near 1 cm when on, today's rule when off | shared; the power-line part of the near rule is the editor session's |
| `src/render/lighting/post.ts` | composer depth D24S8 | precision lost to 24-bit off Apple | the composer's three depth textures to `FloatType` (DEPTH32F_STENCIL8) | lighting |
| `src/render/lighting/ssr.ts` (Ultra) | `uProjInv * (uv, z*2-1)` | wrong positions, wrong reflections | NDC z = z when reversed | lighting |
| `src/render/lighting/nightLights.ts` | own view-z formula (three places, `uNF`) and `uProjInv * z*2-1` | lamp pools, head lamps placed wrong | three's `perspectiveDepthToViewZ` (has the reversed branch) and NDC z = z | lighting; head lamps' block: looks |
| `src/render/lighting/sunShadow.ts` | `bias = -texels / span` | PCF compares GreaterEqual: a negative bias means acne everywhere | bias positive when reversed; set the cascade cameras' `_reversedDepth` up front (else frame 1's matrices are standard); near-corner unprojection at NDC z 1 (today's z -1 still works by algebra, but only by accident) | lighting |
| `src/render/gpuocean/composite.ts` | `envViewZ` and four `uProjInv * z*2-1`; skyline test `z < 1.0` | water laid wrong, the skyline everywhere | NDC z = z when reversed (`envViewZ` keeps its form); skyline `z > 0.0` | water |
| `src/render/gpuocean/host.ts` | gpuocean's projection made from `camera.projectionMatrix` by a GL to WebGPU z conversion | the ocean's own depth test inverted (back waves over front ones) | give the ocean its own z rows with today's near (0.2 m or more): its depth24plus buffer stays exactly as today; the vendored `ocean.js` is untouched | water |
| `src/render/picker.ts` (editor, mouse nav) | unpacks depth, `ndc z = d*2-1`, `d >= 0.99999` = sky | picks land behind the camera | `ndc z = d`; sky is the white clear only; a float depth texture on its 1x1 target (free) so the right surface wins off Apple. Pick error at 5 km: about 0.6 m at near 1 cm, against 7.5 m today at street level and 0.75 m from the air | editor / water |
| `src/render/grass.ts` | top-down orthographic depth, `d >= 1` = nothing, height = y - d x range | blades on lawns and road grass at the wrong height | `d = 1 - d` when reversed | vegetation / roads (last touched by flush roads, 5 Nov) |
| `src/sky/volumetricSky.ts` (High, Ultra) | the sky quad at z = 1 (the far plane), depth tested | z = 1 is now the near plane: the sky would cover the whole city | z = 0 when reversed (the vendored `SkySystem.js` needs nothing) | sky |

No change needed (checked):

- `src/render/terrain.ts` pick material, `src/render/flags/flags.ts`, `src/render/heroMaterial.ts` (packed faces),
  `src/render/vegetation.ts`: all three's `MeshDepthMaterial` with vertex patches, so they take the define and the
  reversed packing by themselves.
- `src/editor/whitebox.ts`: no depth maths (the logdepth includes are empty). Editor previews (vehicle, people, face,
  Look) have renderers of their own.
- `src/render/lighting/probes.ts` and three's PMREM: clears go through three, which flips them.
- Every `polygonOffset` (roads, kerbs, drains' stencil mask, blood, tyre marks, shadows under people, bridge markings,
  editor ghosts): three flips the factor; measured clean.
- `src/npc/flow.ts` (sets its z from another point's projection), the sky library, N8AO, the composite's and SSR's
  full-screen quads (no depth test, none at negative z, which 0..1 clipping would cut).
- Frustum builders in `streaming.ts`, `terrain.ts`, `gpuocean/host.ts` (from the reversed matrix without the flag): the
  near plane is still right and the far plane drops out, which costs nothing at 90 km. `vegetation.ts`'s wide camera
  never renders, so it stays standard and is right as it is.

### Costs

- Frame time: none expected on Apple (same memory format, one `#ifdef` per reconstruction). To be measured in step 2.
- Programs: the same number; every one compiles with the define at load. N8AO's reversed variant compiles on its
  first render, which must happen in the warm-up, not in flight.
- Memory: no change on Apple. On GPUs with a real D24S8 the composer's three depth textures double, 4 to 8 bytes a
  pixel: +25 MB at 1080p, +44 MB at 1440p (High and Ultra only). Not measurable here.
- Low and Medium draw into the canvas, whose depth cannot be asked to be float. A one-time probe at load (two planes
  2 cm apart at 5 km into a few pixels of a DEPTH24_STENCIL8 target, one pixel read) says whether 24-bit is really
  float here: yes (Apple) means near 1 cm; no means today's near rule on those presets. Cost: about a millisecond
  once. The alternative, drawing Low and Medium into an offscreen float target and resolving to the canvas, needs its
  own measurement and is not proposed first.

### Step 2 as proposed (waits for Kobina's yes)

1. `Quality.revZ` (all four presets on; `?revz=0|1`), and a dev-only switch that flips it on the same page (three can
   change the clip control at run time; every program then compiles once more, the composer's depth is retyped),
   because the Browser pane only gives trustworthy on/off differences on one page.
2. The fixes in the table, each with its `#ifdef`, in the files above (asking their sessions first).
3. A/B per preset at fixed poses: street level looking down a long road, 300 m up, night (lamp pools, head lamps),
   under the sea and at the waterline, inland water, glass reflections (Ultra), editor picks, shadows in the morning.
   Then the near plane at 1 cm, and pole tops, cables, kerbs and signs looked at from a few centimetres.
4. Default on once the frame times match within noise on all four presets.
