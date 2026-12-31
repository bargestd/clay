# Placeable lights (27 Dec 2026)

Kobina: lights of different types to place, for a person and an AI agent alike, with the tools to change them when picked; entities' lights too; in a playground before the game. He took all six recommendations of the page (`docs/research/placeable-lights`).

**State (27 Dec 2026): lights wired into the game, world editor and model editor. Lamps (what the light is seen to be) built after that in the playground, and wired into all three the same day ("Wire them in").** All uncommitted.

## What is where

- `wasm/accra-lights`: `placed.rs` (a light from its numbers, lumens to candela, how it burns, lux at a place), `shadows.rs` (who gets a shadow, what is redrawn), `lib.rs` (`set_placed`, `set_shapes`, `clock`, `lux_at`).
- `src/render/lights`: `glsl.ts` (`LL_SHAPES`, `LL_SHADOWS`, `LL_SHINE`), `shadowPool.ts`, `bodies.ts` (the lit lamp drawn), `coronas.ts` (a tube's glow along it), `doc.ts` (**`LightBook`**: the fields with units and ranges, 26 kinds, the functions the panel and an agent both call, entities' lights, saving).
- `src/playground/lights.tsx`, `lightsSet.ts` (the compound), `lights.css`. Tools: `tools/lights/lightcheck.mjs` (functions, mouse, handles), `lightshots.mjs`, `lightcost.mjs`.

## Learnt

- three throws away the shadow map it is given on its very first shadow draw (`typeChanged`): `shadowPool.ts` hands it a one pixel one first. Its shadow pass only runs inside a render.
- three uploads textures on the LAST texture unit: the atlas sits on the last but one.
- Shadows from back faces shade the wall next to a wall (the hidden end of each box is a back face): the views are drawn mirrored, which makes them front faces.
- Colour: two thirds of the way from daylight to the lamp's kelvin (`placed.rs kelvin`), as an eye at night adapts. As measured, 3,000 K was orange and a lantern red.

## Cost

Playground, 1920x1080, M3 Pro, uncapped, 24 frame samples in turns, 6 lights in view, machine BUSY (load 24): the differences are rough, the frame totals are not to be quoted.

| Preset | View | No lights | As points | Shapes and stops | With shadows |
|---|---|---|---|---|---|
| Low | Compound | 1.82 | | 1.89 (glow only) | |
| Medium | Kiosk | 2.44, 2.48 | 3.70, 3.97 | 4.40, 4.34 | none |
| Medium with `lightShine` | Kiosk | 2.40, 2.46 | 3.92, 4.03 | 4.89, 4.80 | none |
| High | Kiosk | 7.68 | 10.27 | 11.56 | 11.61 |
| High | Compound | 7.09 | 8.40 | 9.00 | 9.03 |
| Ultra | Kiosk | 17.62 | 19.18 | 19.95 | 19.88 |
| Ultra | Compound | 12.94 | 13.23 | 13.55 | 13.57 |

So: the shapes 0.3 to 1.3 ms over point lights where they fill the view; kept shadows inside the noise; `lightShine` off on Medium saves about 0.45 ms. A redraw every frame on Ultra's Compound read 2.6 ms more, on Kiosk 0.3. Not measured: a quiet machine, the game itself, a person in view, other hardware.

## For the wiring

- The terrain has 16 of 16 texture units: `llShadow` must be left out of its program (stop planes still work there).
- `luxAt` and `measure` do not count what stands between.
- Street lamps already have a glow on Low in the game: not twice. Lamp housings near a bulb must not cast.
- Saved lights of `src/render/lights/placed.ts` (none in world.json today) need reading into the new form.
- `power_area` is stored and does nothing yet (power cuts are later, his call).

## Timed in the game (27 Dec 2026)

`tools/lights/gamecost.mjs`, 1920x1080, uncapped, night on the N4, M3 Pro, machine busy (load about 7.5), ms a picture:

| Preset | Shapes out (first, last) | In, none placed | Twelve placed, filling the view |
|---|---|---|---|
| Low | 3.03, 2.91 | 3.06 | 2.34 (noise: no cost seen) |
| Medium | 7.32, 7.12 | 7.54 | 9.36 |
| High | 12.25, 12.45 | 12.75 | 15.66 |
| Ultra | 21.51, 25.95 | 27.37 | 25.50: not usable, the two outs differ by 4.4 |

## Lamps (27 Dec 2026)

Kobina: "as part of the light types, let's build lamp and lamp types": spiral bulb, onion bulb, tubes, flat LED, recessed, decorative, floods and poles, his flashlight.

- `wasm/accra-lights/src/fittings.rs`: 33 shapes, two levels, made once; which are drawn, their level, their glow, all in one call a frame. `placed.rs` DEF is 40 numbers a light (33 lamp, 34 mount, 35 length, 36-38 own colour, 39 back): `doc.ts` DEF must say the same.
- `src/render/lights/fixtures.ts` (the 22 lamps, 6 mounts, where one goes on a surface), `fittings.ts` (drawing). Quality: `lampReach`, `lampsDrawn`; 0 = none made.
- Fields: `lamp`, `mount`, `mount_m`, `finish`. A pole's length follows the lamp, so its foot stays on the ground.
- 45 kinds in all. Playground `?set=lamps`: every lamp at once; Daylight switch in the Scene tab.
- Torches: two of his, both CC BY 4.0 (Brandon Funk, Brandon Baldwin), through his remesher: 16,786 to 1,700 and 450; 5,320 to 1,070 and 287. `tools/lights/torchpack.mjs` straightens the slim one, which lies 17.5 degrees askew in its file. 0.77 MB, fetched when the first torch is placed. `public/textures` is not in git: the pack has to be made again from `pipeline/cache/torches`.
- Cost, playground, 1920x1080, load about 4, 9 rounds in turns, lamps against the plain lit faces (that timed twice), ms:

| Preset | Shed | Poles | Wall |
|---|---|---|---|
| Low | 1.47 (1.43, 1.46) | 1.15 (1.11, 1.11) | 1.49 (1.44, 1.40) |
| Medium | 5.29 (5.17, 5.04) | 2.35 (2.28, 2.30) | 5.03 (4.87, 4.84) |
| High | 6.90 (7.20, 7.69) | 4.70 (4.70, 4.76) | 6.46 (6.34, 6.34) |
| Ultra | 18.01 (17.51, 17.44) | 9.66 (9.50, 9.63) | 16.95 (16.85, 17.02) |

Known limits: a pixel takes 4 lights on Medium, 8 on High (`lightsPerPixel`), nearest the camera first, so more lamps than that over one spot leave a hard edge: give room lamps a short reach. A flat lamp's shadow covers 140 degrees; past that a little light passes a wall. Lamps throw no shadow of their own and nothing collides with a pole.

### Lamps in the game and both editors (27 Dec 2026)

- `lampRoot` in the scene (layer, shadows received, out of the reflection probes and the picker: `LocalLights.marks`). Programs first used when the first lamp exists, not in flight.
- World editor and model editor: "Lamp and what holds it" in the light's pane. Model editor's studio draws the lamps itself (`lampView.ts`), made in the view's effect (`show()`): made in the constructor, React's double run threw them away and the studio showed none.
- A pole's foot stays on what it was put on (`footing` in `fixtures.ts`): the ground, or a roof or deck. Before, a nudge ran it down through the building, and the Move gizmo left it hanging. Undo brings its length back.
- Checks, all ok: `gamecheck.mjs`, `modellights.mjs`, `lightcheck.mjs`, 18 Rust tests. Looked at: every lamp, High day and night, Medium and Ultra night; on walls, High and Low; the studio.
- Cost in the game (`lampcost.mjs`): N4 by night, 1920x1080, twelve lights within 10 m, M3 Pro, lamps hidden and shown in turns, 16 pairs. ms a frame; "lamps" is the median of the pairs' differences, its middle half beside it.

| Preset | No lights | 12, lamps hidden | 12, lamps shown | Lamps | 24 shown | Load |
|---|---|---|---|---|---|---|
| Low | 3.20, 2.91 | 3.10 | 3.09 | 0.05 (-0.03 to 0.12) | 0.82: not believed | 10 |
| Medium | 8.94, 8.68 | 10.56 | 10.82 | 0.17 (-0.06 to 0.32) | 9.79: not believed | 9 |
| High | 12.71, 14.39 | 18.40 | 18.65 | 0.46 (0.21 to 0.63) | 19.35 | 6 |
| Ultra | 23.19, 24.05 | 29.13 | 29.90 | 0.67 (0.40 to 1.12) | 31.86 | 6 |

  Three High runs and one Ultra run before these were thrown out (another session's game on the GPU). Twelve lamps: 15 or 16 draws, 9,000 to 20,000 triangles, 0.24 to 0.67 MB. The lights themselves cost more than their lamps: about 4 to 6 ms on High with twelve packed together.
- Not checked: `lampcost` anywhere but this one spot; the bench flight; the lamp-share slider and a lamp's Works by hand in the browser; a landmark copy's own lights; apply and put back by their buttons; a model of the library with a file of its own from the Assets window (a temple file was put in as one).

### Cheaper on High, no hard edge, tried by hand (27 Dec 2026)

This replaces the "known limit" above: a pixel no longer takes only the nearest 4 or 8 lights.

- **The edge.** Every light that reaches a pixel gives its plain light. The material's whole sums run only for lights with a real share of that pixel (`lightsPerPixel`: Medium 4, High 8 to 4, Ultra 12 to 8), faded in. 36 lamps in one place, High, Medium, Ultra: no edge.
- **Cost** (`overlapcost.mjs`, N4 by night, 1920x1080, twelve lights, M3 Pro, High): +4.00 ms before, +3.07 (2.23 to 3.35) after. The frame without them moved between 11 and 18.7 ms with the machine's load, so twelve together are not shown to fit 16.7 there. Tried, no gain over the noise: far shapes as points sooner, one shadow tap from 8 m, a stricter shadow gate, no shadows.
- **The street's own lights** (`streetcost.mjs`, lights on and off in turns, load 7 to 10): High junction +2.44 (1.62 to 2.62; an earlier run +3.92, 1.37 to 5.51, noisy), Ring Road +2.39 and +2.57; Medium +0.51 and +0.28. No like-for-like run of the old loop at these two poses.
- **To Rust** (`wasm/accra-lights/src/street.rs`): street lamps, bar lamps, signal lenses, and the fittings' texture rows. Against the old TypeScript: 0 numbers differ. A chunk of 400 props 14.1 to 5.1 us, with 30 knocked down 37.0 to 6.7, a bar about 20 to 6. Module 173 to 182 KB.
- **TypeScript left**: `index.ts`, `shadowPool`, `coronas`, `bodies`, `fittings.ts` (GL and three.js objects); `doc.ts`, `gameLights.ts`, `fixtures.ts` and the panes (editing, on a click). Could still go: `landmarkLamps.ts` `lampRows` (once a bar), `signalPoles.ts` gathering the poles.
- **By hand, with a mouse**: a road's Working share (260 lit at 0.75, 252 at 0, 262 at 1, one undo a drag); one lamp's Works; a copy's and a landmark's lights (own value, Back to the model, Make it the model's, Hide, Show, Take it out); a GLB imported in the Assets window, opened, lit, slider, Duplicate, Delete, undo. `/__world` was never written.
- **Two faults found so and mended**:
  - "Make it the model's" could not be undone: the copy got its own value back and every other copy kept the new one. The Lights group's row had an id no module answered to (`g:lights`); it is now the module's (`lights`). In `gamecheck.mjs`.
  - The model editor refused files whose parts are placed by a matrix (Sketchfab's). `accra-model` `trs_of` reads them; a skewed one is still refused, and says so. The 85 hand-built models read the same to the bit (`glbrs.mjs`).
- **Still wrong**: many big floods together wash the road white; flat ceiling lamps leak a little past 140 degrees; faint grey smudges on white cases by day; a pinkish rim on very bright spots; lamps throw no shadow of their own and poles are not solid. An imported model shows white in the model editor, not in its file's colours.
- **Not done**: the bench flight; timing on any machine but this one.
