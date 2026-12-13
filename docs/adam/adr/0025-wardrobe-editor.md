# ADR-0025: The Wardrobe in the editor: a dock tab, a worker that fits, rings on every garment, colours and prints, handles in the picture, and the importer fixed by looking

Status: accepted (Wardrobe Phase I), 21–22 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible in parts:

- the editor's side is new files under `src/editor/human/wardrobe/` and a few lines in the window
  (`HumanWindow.tsx`, `stage.ts`, `model.ts`, `pose.ts`);
- the fit the editor runs is `src/human/wardrobe/runtime/`, shared with Phase J's runtime;
- the importer's fixes are in `src/human/wardrobe/import/pipeline.ts` and `tools/human/wardrobe/footwear.mjs`;
- the one change in the wasm is `WardrobeRig::street_weights` (read-only, for the importer's unposing).

## Context

- **PROMPT §13 Phase I**: the Wardrobe mode (slot pickers, tints, tuck, the minors' lock, the rings), the overlays,
  the importer's flow with paint tools and the try-on grid, and Playwright flows.
- **Kobina's placement**: the Wardrobe is a dock tab of the Adam window, in the bottom-left group beside
  Presets (PROMPT §11, 21 Nov).
- **Kobina's answers**: Q4, a garment is always fitted to the body it is put on; Q7, tucking is a garment's own
  setting; Q8, every character's Outfit keeps its rings.
- **Kobina's review in the phase** (21 Nov): "practically all the clothing shapes have been decimated and show a QA
  fail/warn". He also asked for:
  - rotation settings on every ring;
  - entry width and depth (pants, shorts, hats), leg exit width and depth (pants, shorts), the hem's width and depth
    (shirts);
  - the panel's groups collapsible;
  - a number of colours for garments that can be coloured, and prints where art can go;
  - handles in the picture for some of these edits;
  - every hat sized the same, and every pair of eyewear.

## Decision

### The tab and its state

- **The Wardrobe tab** (`WardrobePanel.tsx`) has three views:
  - **Outfit**: a picker for each slot, in layer order, with a top and a bottom on each stacking slot. Under each
    worn garment are its sections.
  - **Fit**: each garment's §14 numbers, plus the overlays.
  - **Import**: the importer (`ImporterPanel.tsx`).
- **The outfit lives in the DNA's `wardrobe`** (`WardrobeRef`: an id plus fields the Wardrobe owns, kept as they
  are). Each edit is one undo step through the editor's commit. An outfit change is a look change: no bake, only a fit.
- **The base layer is never written to the outfit.** Under 18 the stage draws it on every body and the panel locks
  its slot (W12).
- **The Presets tab's Clothing presets** go casual, then smart, then outdoors, from the library's garments for this
  age. Within a preset, the best QA wins, then a name that says what is wanted. No traditional wear is ever a
  default (Kobina).

### The fit runs in a worker, shared with the runtime

- **`runtime/fitter.ts` fits an outfit to a body on the wasm.** It holds one Human, one WardrobeBody and the
  garments made ready on their bands' reference bodies.
- **The fit works in layer order.** Each garment is shaped (soles, brims), fitted over what is under it (§8's stack,
  a tucked top first), moved by its ring edits and posed with the body.
- **What it returns:** render positions and normals, strain, penetration, where the rings stand, and the body
  triangles the outfit hides.
- **`runtime/worker.ts` runs it off the page.** Requests run in order. `client.ts` keeps only the newest request of
  a lane, so a quick drag fits once per frame or so, not once per pixel.
- **The runtime binds again rather than decoding HGLD's binding.** The decode would need the authoring cage's
  blended normals, which are the reference body's own; binding there gives the same quantised binding. Node runs
  the same Fitter (`checks/i.mjs`).

### Rings on every garment (PROMPT §11: "the existing sizing tools work on every garment")

- **The rings** (`runtime/cloth.ts`):
  - one ring per opening, standing where its loop is on the fitted garment;
  - a "whole" ring about the garment's box.
- **Each cloth vertex goes with its two nearest rings along the cloth** (Dijkstra over its edges, on the garment as
  authored, so the shares are the same on every body), by inverse distance.
- **A ring's edit is Clay's RingEdit applied Clay's way.** The numbers are height, across, forward, tilt, turn,
  roll, size, width, depth and the whole's length. Each is applied about the ring's centre, in its frame.
- **The frame is fixed by the world, not by the loop's own spread** (`placeRings`):
  - `n` points out through the opening;
  - `u` is world x projected into the ring's plane, or world z for a ring facing sideways (a cuff);
  - `w = n × u`.
  So "width" is side to side and "depth" is front to back on every waist, hem and leg, which is what Kobina's
  entry, exit and hem asks name.
- **The panel groups the rings as the wearer knows them**, each group a collapsible section:
  - Whole garment;
  - Neck;
  - Hem (bottom edge);
  - Cuffs, Sleeve ends or Armholes;
  - Waist (entry);
  - Leg openings (exit);
  - Entry (rim);
  - Collars.
- **Width and Depth come first in every group**, then Size, Height, Across, Forward, Tilt, Turn and Roll (roll is
  new to the panel).
- **A pair is edited as one** (both legs' openings, both cuffs): width, depth, size and height are shared; each side
  has its own place and turn.
- **Rings are edited at rest.** They are the garment's fit to this body, kept in the outfit (Q8).

### Handles in the picture

- **`gizmo.ts`** is a `StageTool` on `stage.panelTool`. A section's Move, Turn and Stretch buttons draw its ring (both
  rings for a pair) where it stands, with Clay's own gizmo on it (amended 28 Nov 2026, Kobina: *"the editing gizmos
  aren't the ones used in clay. pls reuse code. also to ensure UX consistency"*):
  - the gizmo is `@clay/editor/gizmo`'s `makeGizmo` (three's TransformControls as Clay sets it up), and the buttons are
    Clay's transform tools, with their names and icons;
  - its helper and its reading back are the maths of Clay's People window (`clay/src/editor/heroRingsView.ts`): the
    helper sits at the ring's middle as edited, in its garment's whole;
  - Move moves the ring; Turn tilts it (red), turns it about its axis (green) and rolls it (blue); Stretch sets its
    width (red), its depth (blue) or a whole garment's length (green), and the yellow cube sets its size;
  - the gizmo's ring is orange and a pair's other ring cyan; a click on the other ring takes the gizmo there.
- **A drag shows as it goes** (a fit a frame, through the worker's lane) **and is kept on release** as one undo step.

### Colours and prints

- **Colour zones are read off the garment as fitted** (`paint.ts`), so every garment has them, artist or fixture:
  - the main colour;
  - the trims: cloth within 2.5 cm of an opening along the cloth (collar, cuffs, hem, waistband);
  - the limbs: sleeves, legs, a hat's brim, a shoe's sole;
  - a band across the chest or thigh.
- **The count chooses how many zones are coloured.** Each is a swatch. The first zone is the garment's main tint
  slot, so the street's palettes still colour it by class.
- **Zones are painted as vertex colours** over the material's own colour, only in the skin look.
- **A print** goes on a top, a bottom or a hat, front or back:
  - one of six drawn prints (stripes, ring, star, wave, check, diamond), tinted;
  - or an image of the user's own, reduced to 256 px and kept in the outfit as a PNG data URL.
- **Print settings**: across, up, size, turn and opacity.
- **The print is projected in the fragment shader** from the fitted rest's positions and normals (`artPos`,
  `artNrm`), only where the cloth faces the print's side. It follows the cloth as the body poses, and the back stays
  clean.
- **`OutfitItem` gains `colours` and `art`.** Both are optional, the DNA keeps both, and the street ignores both for
  now.

### The importer, fixed by looking at every garment

Kobina saw the artist garments broken on the body while the QA reported only fail or warn. Rendering each one front,
side and back found:

- **Sleeves and legs made at another angle were crushed** into the reference's by the ICP. They are now unposed:
  - the limb's angle is searched (`seatLimbs`: arms, and legs within 0–30° out);
  - the cloth is taken back through the body's own skinning, inverted (`unposeArms`, over
    `WardrobeRig::street_weights`);
  - where the skin's weights disagree under the arm or between the legs, the weights are filled in over the cloth.
- **Girth**: a top or bottom whose cloth the body passes through (median body/garment radius over 24 directions > 1)
  is widened to clear it, by at most ×1.35. The fixtures are never widened.
- **Hats are one size**:
  - each scale is tried about the hat's top, the hat is rested on the head, and its wall is measured at the hat line
    (over the brow and the ears);
  - the chosen scale puts the inner wall at the head's girth plus the clearance;
  - Hats Pack 4 ×0.57, Cap 5 ×0.56, the bucket hat unchanged.
- **Eyewear is one width**: the front matches the head's width at the temples plus 6 mm a side.
- **Shoes keep their shape**:
  - every imported shoe is worn as a rigid shell (`shell.L/R`), centred on its foot and widened to clear it;
  - a solid shoe (a closed shell, two crossings in the toe box) is levelled on its underside and enlarged until at
    most 1 % of the foot is outside it.
- **A bottom's openings are checked by their shape** (`bandOpenings`):
  - a loop standing taller than 0.6 of its width runs up the garment and is no opening (the MakeHuman jeans' unwelded
    inseam joined both hems into one loop; the cargo pants' fly was taken for the waist);
  - such a loop, or a missing one, is replaced by the garment's own band: the waist from the top 2 cm, each leg from
    its lowest 2 cm, taken from that loop's vertices where an inseam joins both hems.
- **The library runs the real QA on every garment** (`library.mjs`), so the badges are the §14 gates on the band's
  bodies and poses, not a guess.

## Consequences

- **Every garment in the library has its rings**, both sides of each pair. The jeans and cargo pants show both leg
  openings, and their missing-opening warnings are gone.
- **The colour count and the print are editor-only until the street reads them** (Phase J, if wanted). The street's
  prints stay on its own path (1 in 40).
- **QA fails remain**, and they are real:
  - strain on the heavy and thin bodies;
  - shoe linings inside wide feet;
  - the zip-up hoodie.
  The pictures now match the numbers.
- **The skin material is at 16 texture units.** The flows' headless GPU browser warns of 17. This predates the
  Wardrobe (the skin's own textures), but a garment print adds no unit to the skin.
- **An image print in the outfit costs up to about 100 KB of DNA.** If that is too heavy, it can move to a file
  beside the character later.
