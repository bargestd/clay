# The light system (9-10 Dec 2026)

Kobina, 9 Dec 2026: "let's make a quality light system ... these lights should work like real light." Head lamps that
come from the head lamp and light what is in front, tail and brake lamps and signals that are lights, street lamps that
light the road and a person under them properly, lights he can place and set in the editor; shadows and SSR along the
way; AAA, at the frame rate.

## The sun against the sky's time (Kobina, 10 Dec 2026)

He asked: changing the time in the sky settings should dim the light as the sun goes lower, automatically (unless he
overrides it with the Sunlight slider). It only changed at the switch to night (the sun 4° below the horizon): the M0
sky's palette set the sun to 2.5 by day, 0 at night, whatever its height, and its colour never changed.

Fixed in `src/render/sky.ts` (`Sky.set`, run whenever the sun moves): the sun's light through the air at its height,
Kasten and Young's air mass with sea-level optical depths for red, green and blue (Rayleigh 0.05 / 0.10 / 0.21 plus a
light coastal haze, 0.12 at 550 nm, Angstrom 1.3), relative to the sun the day look was tuned under (38° up), never
brighter than that: 0.92 of it at 30°, 0.76 at 20°, 0.43 at 10°, 0.17 at 5°, 0.03 at 2°, warmer as it drops, and gone
as the disc sets. The sky's fill (`Sky.fill`: the hemisphere, and the M0 dome the environment is made from where the
volumetric sky does not colour it) goes from all of it at 25° up to a quarter at the switch to night. The lighting
chain multiplies its own fill by `sky.fill`. The Sunlight slider stays a factor on top, so what he sets holds at every
hour. Cost: a few `exp` when the sun moves; nothing a frame.

## What is built so far

- `wasm/accra-lights`: which lights light the frame (hash grid of static lights, moving ones written a frame, score,
  cap, depth bins and screen tiles), written as one std140 uniform block. Tests pass.
- `src/render/lights/glsl.ts`: the block and the loop in three's light chunks (every lit material, its own BRDF).
- `src/render/lights/index.ts`: `LocalLights`, installed on the game's renderer before anything compiles, the chunks
  swapped in only round its calls, the block bound for the main view only (zero for probes, picker, overlays).
- `src/render/lights/records.ts`: the record layout, colour temperatures, sodium, signal and tail colours.
- `Quality.lights` / `Quality.lightsRadius`: Low 0, Medium 32 / 70 m, High 96 / 140 m, Ultra 128 / 200 m (cost to be
  measured and written in).
- Tools: `tools/lights/nightshots.mjs` (night shots at poses, `--lamp` for under the nearest lamp),
  `tools/lights/lightsprof.mjs` (interleaved uncapped profile through `__accra.lightsDebug`).
- Coronas (`src/render/lights/coronas.ts`): a glow at every kept lamp, one instanced draw reading the block in its
  vertex shader. First drawn black: three's additive blending weighs by the source alpha, which the halo wrote as 0;
  now a plain one-plus-one blend that leaves the frame's alpha alone. A lamp's lens glows from the side
  (`F_SIDE_GLOW`); a signal's only towards its approach. Defaults `[0.012 rad, 2.5 px, gain 60]`.
- The wasm now writes every word of a light's slot (the slot held another light the frame before) and the flags in the
  last vec4, for the coronas.
- The utility poles' lamps (`PROP.utilityPoleLamp`, the city's poles that carry a lamp on an arm) are lights too: a
  smaller sodium head 6.7 to 6.9 m up, 1800 cd, 20 m reach, its lens where the pole's lamp model has it (a quarter turn
  from the pole's heading, `lamps.ts headsOf`). Before, only the street lamps proper were.
- **Placed lights** (`src/render/lights/placed.ts`, editor `src/editor/modules/lights.tsx`, `src/editor/panels/lights.tsx`):
  the Light tool (`place.light`, the bulb in the toolbar) puts a warm bulb 3 m over the ground clicked. Properties: kind
  (warm bulb, fluorescent tube, lantern, fire, sodium and LED street lamps, floodlight, down light, neon, custom),
  shape (point or spot), colour by temperature or its own, strength (log slider, candela), reach, bulb size, a spot's
  beam (full to / gone at) and aim (bearing: the Move gizmo's ring; looks down), height over the ground, only at night,
  glow. Saved in world.json `lights`, fed as the local lights' owner `placed` (the same capped pool; nothing on Low,
  where the tool is greyed out with the reason).
  Tried end to end in the game (`lightedit.mjs`, scratch: High, night, Independence Avenue): a click with the tool puts
  a warm bulb that lights the paving round it; selected, it shows its box and reach; set to a floodlight it throws a
  white pool, to a red neon a red glow on the ground; saved in the world edits, then deleted (nothing written to disk).

## Measured (10 Dec 2026, M3 Pro, 1920x1080, High, uncapped, 3 rounds x 240 frames, machine under load 2.5 to 5)

`tools/lights/lightsprof.mjs`, lights on against off at night:

| Pose | On | Off | Cost | Lights kept |
|---|---|---|---|---|
| jn-a (signalled junction, street level) | 15.22 | 13.50 | +1.72 | 49 |
| ring-back (Ring Road, traffic) | 13.63 | 12.69 | +0.94 | 30 |
| lamp-b (under a lamp) | 13.58 | 12.54 | +1.04 | 16 |
| jn-a by day | 12.88 | 12.80 | +0.08 | 0 |

The reference pose drifted +0.59 ms over the run, so these are rough; the first run measured nothing (the profiler's
`{}` variant did not switch the lights back on after `{"on":false}`: variants now name every setting they change).
Too dear: being reshaped.

Where it goes (same tool, same day): the halos cost nothing measurable (gain 0 against on); a 70 m radius instead of
140 barely moved it; a cap of 16 lights took the junction from +1.3 to +0.3 ms. At 1280x720 the junction cost +0.63 ms
against +1.3 at 1920x1080: it follows the pixels, so it is the light loop per pixel, many lights reaching each pixel of
a lit road. Three cuts:

1. `Quality.lightsPerPixel` (Medium 4, High 8, Ultra 12): a pixel stops after that many lights have lit it, the
   nearest first (the lights are sorted by depth). `LL_MAX` in the loop, set at install.
2. Street lamps reach 26 m instead of 34 (`lamps.ts RANGE`): a pool of 24 m round a 10 m pole's foot. At 34 m three
   or four lamps overlapped on every pixel of a lit road.
3. A vehicle more than 25 m from the camera has one head-lamp light between its two lamps with both lamps' light
   (`headlights.ts MERGE_AT`).
4. Each head lamp's light stops at the vehicle ahead in its beam (`stop_beams` in the wasm, run on the frame's moving
   lights before they are scored): its reach is cut to that vehicle's back and 4 m past it. A tail lamp record carries
   `F_TAIL` (32) and its width. The lights have no shadows, so before this a queue's lamps lit the road through the
   cars ahead of them, and every pixel of road ahead of the queue walked every lamp behind; now each beam lights the
   gap and the boot in front, as a real one does. `__accra.lightsDebug({ stop: false })` turns it off to measure it.
5. The utility poles' lamps are lights as well (above).

Measuring at this load (other sessions running Chromium tests, load 5 to 9): runs of on against off gave +0.2 to
+1.3 ms for the same pose, and one run's reference moved 27 ms. Two tools came out of it:
- `lightsDebug({ skip: ['lamp', 'signals', 'placed', 'dyn'] })` leaves kinds of light out (an owner's prefix, `dyn`
  the moving ones) and `skip: []` gives them back (the wasm's `owner_recs` holds what was left out). Its first version
  lost what it left out; that run's numbers were thrown away.
- `?llrep=N` (`lightsprof.mjs --llrep=N`) runs each pixel's light loop N times, so a kind of light's cost shows N
  times over the noise. Only variants within one such run compare with each other.

### Void: runs from 01:37 to 01:52 (10 Dec)

The measuring repeat went in with `String.replace`, which swaps the first occurrence only: the placeholder `LL_REP` was
in the loop's comment first, so the loop itself kept it and every MeshStandardMaterial program failed to compile. The
city then drew without those materials, and the frame "fell" from 13 to 6.5 ms on High, which looked like the machine
going quiet. Every number from those runs (High 6.6 / 6.5, Medium 1.8, Ultra 9.1) is void and was taken back out of
`Quality.lights`. Fixed with `replaceAll`; `lightsprof.mjs` now prints any shader error and calls the run void.

## Vehicle lamps, shot and fixed (10 Dec 2026)

Shot with `nightring.mjs` (scratch; a stopped car at the junction frozen with `src/core/freeze.ts`, then front, front
side, behind, side and a chase view 8 m behind and 2.6 m up, each with and without the beams in the air, and the
person and lamp views of every site). What the shots showed, and what was done:

- **A glow mid-back of every vehicle.** The tail lamps are one light (`F_TAIL`), and its corona was drawn where that
  light is, between the lamps. The record now carries the lamps' half spacing (word 13, passed by the wasm in word 15
  of the block) and the coronas draw two quads for it, one at each lamp, half the light each
  (`coronas.ts`: two instances a light; cost: twice the quads of the lights kept, one draw as before).
- **Tail lenses orange-pink when lit.** The tone mapper (ACES in post) turns red brighter than it can hold towards
  orange and then white. A brake lamp at glow 4 came out (250, 140, 91). Lit, the lens is now a deep red that passes
  next to no green, at a glow the tone mapper keeps red (brake 1.3, tail 0.5 at night; 6 by day); the hot core and the
  glare are the coronas' (`src/npc/materials.ts`, part 8).
- **A box of haze over the car's front, head on.** The beam in the air was integrated with the cone's square section
  even looking straight back into the lamp. It fades out as the ray looks back along the beam (Henyey-Greenstein with
  a quarter isotropic, times `1 - 0.95 smoothstep(0.6, 0.95, cos)`): seen from in front, the glare is round the lamp
  (its corona) and the bumper and plate show (`nightLights.ts`).
- **The road ahead of a car lit by the haze, not the lamps.** With the beams in the air off (`setHeadlightHaze(0)`),
  the road in front of a stopped car was black: what had read as the beam's pool was the haze in the air integrated
  down to the road, the "white patches faded to transparent" Kobina described. Probed step by step: the records, the
  depth bins, the tiles and the per-pixel cap were all right (the lamps' light was there, 9 of 255 on screen at 7 m,
  scaling with the units). It was too little light where a low beam puts it:
  - candela at the peak per unit of intensity 35 → 100 (`headlights.ts CD_PER`): 200, the default, is 20,000 cd, a
    low beam's hot spot (halogen 15,000 to 20,000, LED more);
  - below the aim, the foreground a low beam's table has (`glsl.ts`): a third of the peak 6 degrees down, a twelfth
    from 10 down, faded between about 10 and 20 degrees down where the housing and bumper cut it. A quarter there
    with a sharper fade was tried first and lit the road 2 to 5 m ahead white with a hard edge (237 of 255);
  - the beam in the air at half its in-scatter (`BEAM_K` 0.05 → 0.025): the lamps light the road themselves now.
  Front view at 7 m now: the road from the lamp's pool to the camera 95 to 136 of 255, no edge (`edge-cap-all.png`).
- **Head lamps, cap per pixel.** Ruled out as the cause above: with every other light left out (`cap: 3`, and
  `skip: ['signals', 'lamp']`) the picture was the same.
- `headlightLamps()` (`headlights.ts`) lists every model slot's lamps as found, for checking: heights 0.6 to 1.2 m on
  the cars and vans, 0.9 to 1.1 m on the motorbikes, 0.3 m on the bicycles.

The whole ring again on High (four sites, 78 shots, `ring-r12-high`), and what it found:

- **Two fans of haze from the lamps to the camera's feet, head on.** The fade of the beam in the air now reaches 70
  degrees off the beam (`smoothstep(0.35, 0.9, cos)`, 0.97 of it); from the side, where beams in the air are seen, it
  is whole. Head on, with and without the haze now look nearly the same: the road is the lamps' own light.
- **A street lamp seen from above: a ball of glare over its head** (oso, 14 m up). Not the coronas (gain 0 left it)
  but the lamp's light lighting its own lens's upper face a few millimetres away (the light was at the lens's
  height). The light now sits 6 cm under the lens (`lamps.ts LENS_GAP`): from above the head is a dark housing.
- **The glow floors of the coronas showed from behind**: a car's head lamps glowed round its front corners seen from
  behind, a street lamp's lens over its top seen from above. The floors now hold only while the camera is not behind
  the lens (`coronas.ts`).
- Seen and not mine to change: where the road shader draws a crack (`roadCracks.ts`, the rare cracked places), its
  walls catch a car's low light at full strength and read as a glowing line under a brake lamp (oso, behind). Grazing
  light does show relief; this much reads as a neon tube. For the roads session: a shallower crack normal, or more
  roughness in it.
- The chase view (8 m behind, 2.6 m up) cannot see the road ahead of a tall car closer than about 20 m in front of
  it: the car's own body hides its pool. Geometry, not a fault.

On Medium (no post chain, so no beams in the air: only the lamps' own light shows), the ring (`ring-r15-medium`)
found the road between a van's bumper and someone 4 m in front of it dark. The lamp profile went to nothing 21
degrees below level, and a van's lamp is 1 m up: the first 2.6 m of road got nothing. Below the aim the profile now
keeps the twelfth of its peak to 10 degrees down and then fades into a spill of about 500 cd at 20 degrees down
that falls as the cube of the angle's tangent (the road under it stays about as bright as a street lamp's pool all
the way in), cut by the housing and bumper from 30 to 55 degrees down, the half metre in front of the bumper. That
spill also spreads sideways as it goes down (to about 50 degrees either side), or a dark wedge lay between a car's
two lamps by its bumper. Two tries on the way: a flat 3 % of the peak made two white cones by the bumper (over 100
lux); the first housing cut (40 to 55 degrees) left a hard edge. Seen from straight above a stopped car (6 m up):
lit from the bumper's half metre to past 4 m, even, soft at the near edge.

Checked on the way (`lampheight.mjs`, `lampprobe.mjs` in the scratchpad): the head lamp lights sit at the model's
lamp height over the ground (a BMW 4 series' at 0.65 m); a Medium street lamp whose pool looked faint had both heads
in the block, its pool is broad and even, as a cobra head's is. `__accra.lightsBlock()` gives the block on every
preset (`__accra.lighting` is null on Medium).

Open: a car's red tail pool starts about 2.5 m behind it (the tail cone, 40 degrees); the camera of the `pole-other`
and `person-c` views landed against a wall at some sites, and on Medium the jn site's vehicle was a bus with the
camera inside it (the shot, not the light).

The final rings after those changes (`ring-r22-high`, `ring-r23-medium`, all four sites, 151 shots), and what they
found:

- **A street lamp seen from above still had a spot of glare on its head** (oso, `lamp-above`, on both presets). The
  head's light was placed by guessed numbers (9.59 m up, 2.23 m out for the angled LED head), and the angled head
  droops 11 degrees: its lens is at 9.42 m. Worked out with three's own maths from the kit (`poles.ts streetLight`,
  `luminaire`): angled lens 9.417 m up and 2.205 m out, curved 9.847 m and 2.446 m; the light now sits 8 cm under
  that (`lamps.ts`). From above the head is a dark housing, as with the lights off (`ring-r24-high`, `ring-r25-medium`:
  from above, from below, from 8 m, on both presets). The utility pole's lamp was already right (lens 6.94 m, light
  10 cm under it).
- The car views picked a bus or a car in a queue at three of four sites: the camera stood inside a bus or in the car
  in front. The ring now picks a car 3 to 5.5 m long (from its model's own lamps) with no other vehicle within 11 m.
- Judged right: a stopped van's brake lamps redden the road from about 3 m behind it to 8 m, the near metres darker.
  A brake lamp's beam ends about 15 degrees down, which from 0.9 m up meets the road 3.4 m behind. From 60 m up on
  Medium, cars more than 70 m from the camera have no beam (`lightsRadius` 70); the lamps' pools are round and even.
- With the new pick the car views show a car each, from in front, the side, behind and a following driver's height
  (`ring-r26-high`, `ring-r27-medium`, three sites each; Nima had no moving car clear of others within reach).
- Medium against High at one pose (Ring Road, lights on and off, the clock held): the road is as bright on both
  (lower half of the frame 140 and 133 of 255 with the lights, 74 and 70 without). Medium's night exposure is 1.15
  through ACES against the post chain's 1.0; nothing is lit twice. Medium's ring views looked brighter only because
  they stood nearer the lamps. Seen there and not the lights': Medium draws a dark rectangle on the Ring Road's
  carriageway (about 1105, -4316, looking west) that High does not, with the lights on or off: for the roads session.

The sun against the time on Medium (no lighting chain: the sky panel moves the sun through `Sky.setSunDirection`
there, `sunmedium.mjs`): the sun 2.5 at 60 and 38 degrees, 1.90 at 20, 1.09 at 10, 0.43 at 5, 0.08 at 2, 0 below the
horizon; the sky's fill 1, 1, 0.94, 0.61, 0.42, 0.33, 0.26; warmer as it drops. The pictures dim and warm in step.

Disk (10 Dec, Kobina's yes): the shot folders before `ring-r22-high` (r1 to r21, `core`) and `wasm/accra-lights/target`
deleted, about 140 MB; the rounds named above before r22 are gone. Kept: `audit` (9 Dec, before) and r22 to r27.

## Measured again (10 Dec 2026, 04:00 to 05:00; M3 Pro, 1920x1080, uncapped, lights on against off in one page)

The machine was never quiet (other sessions' test browsers, Brave at 50 to 80 % CPU, load 3 to 12): every run's
reference pose moved more than 0.3 ms, so no single run passes the rule. Medium's pairs agreed round after round:

| Medium, 5 rounds | lights cost | the loop alone (`--llrep=5`, difference / 5) |
|---|---|---|
| jn-a (signalled junction) | +1.73 (1.16 to 2.13) | 1.1 |
| ring-back (Ring Road) | +1.38 (0.87 to 1.81) | 1.4 |
| lamp-b (under a lamp) | +0.63 (0.54 to 1.03) | 0.6 |
| jn-a by day | about 0 | |

By kind (`skip`, loop x5): at the junction the vehicles' lamps 0.84 ms of the loop's 1.1, the street lamps and
signals 0.27; on the Ring Road 0.77 and 0.66. The binning already fits each lamp's cone; it is the beams' real reach
on the road ahead of the cars that faces the camera.

So: at the junction Medium goes from 6.8 to 8.6 ms on this machine, over the 8.3 of a 120 Hz screen. First cut,
`Quality.lightsMergeAt` (new): a vehicle's two head lamps are one light beyond this distance (it was the constant
`MERGE_AT` 25 m). Medium 0 (always one: no beams in the air there to show the two lamps apart), High and Ultra 25. A/B/A
by page at the junction, loop x5: 7.78 and 6.59 merged beyond 25 m, 4.95 always merged; about 0.45 ms off at x1. On the
Ring Road nothing (its cars were past 25 m already). A merged pair's glow was drawn once mid-bumper (as the tail lamps'
was before): the record's word 16 now carries the pair's half spacing, the wasm passes it in the block's last word
and the coronas draw each lamp's glow (`ring-r28-medium`: two glows at the lamps, none between, the road lit evenly to
the bumper).

High could not be measured: the frame ran 25 to 60 ms with the lights on or off and by day, and the reference moved 8
to 12 ms within a run, ending at 12.6 ms (this morning's value). Not a code regression: the machine. Page-level
`lights:0` against the default could not be read for the same reason.

Still to do for the cost: High and Ultra when the machine is quiet; Medium's junction is still about +1.3 ms after
the merge (more cuts: a cheaper sum for the vehicles' lamps on Medium, or a shorter beam there).

## Medium's cost cut (10 Dec 2026, 11:40 to 14:30; Kobina: "Yes, cut it")

Measured on a quiet machine first (load about 2.4, no other test browser; one page, lights on against off at one pass,
7 rounds, M3 Pro, 1920x1080, uncapped), before any cut beyond the early exits below:

| Medium, night | off | on | lights cost |
|---|---|---|---|
| jn-a (signalled junction) | 5.06 ms | 6.17 | +1.12 (every round 1.08 to 1.15) |
| ring-back (Ring Road) | 5.18 | 6.33 | +1.15 (0.94 to 1.25) |
| lamp-b (under a lamp) | 5.03 | 5.24 | +0.21 |

So last night's "6.8 to 8.6 ms at the junction" was the loaded machine: quiet, the junction is 6.2 ms with the lights,
under the 8.3 of a 120 Hz screen. The lights' own main-thread work (wasm frame and the head lamps' records) is 0.01 ms.

Where the cost goes (measuring switches in the loop, each a uniform branch sent in the block's spare head words,
taken out again afterwards; paired rounds, the Ring Road's reference held within 0.01 ms):
- reading a pixel's depth bin and tile, and walking the bits, and reading every light record and testing its reach:
  under 0.1 ms together. Pixels a light cannot reach cost next to nothing.
- the material's BRDF (`RE_Direct`, the standard materials, the ground and roads among them): about 0.1 ms.
- the rest, about 1.1 ms: what each in-reach pixel does between reading the light and its BRDF (the beam or the cone,
  the falloff, the colour), at every pixel within a light's reach.
- a flat head-lamp profile in place of the beam's shape (no exp, no smoothstep) saved 0.15 to 0.26 ms with the loop
  drawn five times over: 0.03 to 0.05 at one pass. A cheaper beam is not worth its look.
- the kinds do not add up: head lamps alone left out saved 0.8 (x5) at the Ring Road, the cones alone 2.4, both 7.4.
  Unexplained; the machine was loaded (4 to 6) for that run.

Tried and taken out: binning each beam and cone by the box its light can fill (8 corners projected; the head lamp's
under the plane at the top of its beam, a cone's under its apex) in place of their spheres. No change at any pose
(-0.02 to -0.04): from the street the camera stands inside most lights' boxes, and the pixels it would have turned away
cost nothing anyway.

Kept:
- the head lamp's early exits (behind the lamp, above the top of its beam where it is under 5e-5 of its peak, beside
  it where the profile is exactly 0): the same picture.
- `Quality.lightsPerPixel` sent in the block's head (word 8) each frame instead of compiled in: changes with no shader.
  3 and 2 were shot at Medium: 3 drew a hard straight edge beside a stopped car where a fifth light's reach began, 2
  cut whole beams and a car's own pool off. 4 stays.
- `Quality.lightsBeamReach` (new): head lamps' reach as a share of their look's length. Tried at Medium 0.75 (22.5 m):
  0.5 lost the road ahead of the car in the chase view. Shots at the same frozen moment, 0.75 against 1
  (`docs/screens/lights/final-medium`): the cars close up the same (mean difference 0.00 to 0.03 of 255), the pool in
  front of a car and its light on a car beside it unchanged; the Ring Road's truck pool and the oncoming lane's light
  end nearer the camera (mean 2.3), the junction's far road a shade darker (2.0). Seen in both and not from this: dark
  straight-edged patches on the junction's asphalt, a small glow over the roof in the chase view.
  Its saving, paired: 0.1 to 0.5 ms at the Ring Road, about 0.1 at the junction (runs at loads 2 to 5, spread wide).

Final, 15:19 (load about 3; the junction's reference moved 0.45 ms, over the rule, the Ring Road's and the lamp's
rounds steady; the stone surfaces compile again since the other session's fix, so every frame is about 1 ms dearer than
this morning's and only the differences compare):

| Medium, 7 rounds | lights on (0.75) against off | full reach against 0.75 |
|---|---|---|
| jn-a | +0.89 (0.57 to 1.31) | -0.09 (full reach the cheaper) |
| ring-back | +1.38 (1.19 to 1.53) | -0.17 |
| lamp-b | +1.06 (0.84 to 1.14) | +0.06 |
| jn-a by day | -0.02 | +0.01 |

So the shorter beam bought nothing that can be told from the noise (four runs: about 0.1 ms or nothing) and was put
back: Medium's `lightsBeamReach` is 1, as on every preset, the field kept as a knob. Under the lamp the lights cost
+1.06 now against +0.21 this morning, steady round to round: more lights were kept there (8 against 6) and the stone
surfaces draw again; not explained further.

What is left for Medium's lights at night: the cost is the pixels within the lights' reach. The street lamps' 26 m
is the larger share at the Ring Road (their cones left out saved about three times what the head lamps did, x5);
shortening it shrinks the pools, a look change for Kobina to weigh. Fewer lights a pixel draws hard edges (above).

Trap: `lightsDebug` keeps what it was last given. A variant that does not name a setting inherits the one before it,
in `lightsprof` rounds and in shot scripts alike: name every setting in every variant.

Kobina, 10 Dec, asked whether to try shorter street-lamp pools on Medium: "Leave as is". Medium's lights stay as
measured above (lightsBeamReach 1, lightsPerPixel 4, the lamps' 26 m); the street lamps' reach is not to be cut.
