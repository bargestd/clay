# ADR-0027: The Wardrobe verified: the §14 matrix with its faults kept, the shoes grown to the foot, the rims found piece by piece, ring edits seen by the layers over them and by the body's hide, prints only on print outfits, the review's fixes and the look-check's

Status: accepted (Wardrobe Phase K), 22 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Phase K is the last phase; there is no Phase L.

Clay is not touched. Its own bench, gate and look-check in the game come after integration (Adam Phase 12, on
Kobina's go-ahead).

## Context

- **PROMPT §13 Phase K**:
  - K1, the §14 matrix run and its numbers recorded;
  - K2, the bench before and after at every preset, gated, and §13.1's offline budgets;
  - K3, the look-check: every category on every test body, offline, in the sandbox's street and in the editor, from
    every side;
  - K4, a review by an agent that didn't write the code, its findings fixed and recorded.
- **Clay's rules (CLAUDE.md)**: performance first; the perf gate; no extra draws on the street; the look-check from
  every side, with evidence.
- **The memory "look at every garment"**: the QA has understated breakage before, so every import is drawn from the
  front, the side and the back before it is reported.

## Decision

### K1: the matrix, with its faults kept

- **The gates stay as §14 sets them.** A garment past a gate on a body is a fail in `verification.md`, with its
  number. No gate is loosened to make the matrix pass.
- **The checks:** `tools/human/wardrobe/checks/k.mjs` fits every library garment of the matrix on each §14 body of
  its bands, at rest and in the eight poses, and runs the weights, the determinism hash, the binding's bytes and the
  budgets. The tables are `docs/adam/wardrobe/phase-k/matrix.md`.
- **The crossed arms** are the arms turned in 40° across the chest, 68° forward, and the elbows bent 105°. They were
  chosen by looking at the poses drawn.
- **The binding is 62 bytes a vertex** at K = 4, as the format packs it (`format.rs`). The QA had added 50: it counted
  α and β once, not once an anchor. Eyewear has no binding: it is fitted rigid by the head's frame.

### The shoes grown to the foot

- **A shoe worn as one shell** (an artist's shoe, placed on the feet rather than made on them) is shaped as a frame
  over its own sole:
  - along the foot by the foot's length, as a sole is;
  - across it by the foot's width at the ball over the reference's;
  - up by the foot's height there.
- **The across and up scales are never below 1.** A narrow foot keeps the shoe as made; a wide or high one grows it.
  Shrunk, the women's shoes went from 3.5 % into the foot to 5.5 %.
- **The low point stays where it was**, so the sole stands on the floor the stance (J5) stands it on.
- **The shell is placed by its rest's motion, then grown from its sole.** The best fit of the grown shell onto the
  rest had sunk it, which undid the growth.

### The rims found piece by piece

- A closed shell's openings are the edges of its larger regions across sharp folds (`rimLoops`). Each piece (the
  faces joined across manifold edges) is now split on its own, and a piece that gives no rim at 70° is split again at
  65°, 60°, 55° and 50°.
- **Why:** the fixture shoes' right collar had one rim edge folded 67°. Its outer and inner surfaces stayed one
  region, and both collars were named on the left shoe.
- **The openings' side guard:** a side's opening (`.L`, `.R`) never takes a loop whose centre is more than 2 cm across
  the midline. Before it, the right collar took the left shoe's inner rim, 0.38 m away and missed, because that cost
  less than no loop.

### Ring edits seen by the layers over them

- A garment's own ring edits still come after its fit, outside its cache key, so dragging a ring fits nothing of that
  garment.
- **The layers over it now fit over the cloth as edited.** Each layer's key carries the ring edits of the layers under
  it, and an edited layer is put on the stack as edited (`fit_under`, then `put_on`).
- **Why:** a tee's hem widened went through the jacket over it (the K4 review).
- **The cost:** a ring dragged on an inner layer re-fits the layers over it, about 4 ms a garment at the editor
  level. Dragging the outermost layer's rings fits nothing.

### The body's hide under ring edits

- **A ring-edited garment's mask takes the change its rings made.** The fitter casts F1's rays (the hide's own, at the
  editor's level) from the garment's cloth as fitted and again as edited. The skin the edit uncovered is taken off its
  mask, and the skin it newly covers is added. The rest of the mask stays as made.
- **Why not the rays alone:** cast from a garment's cloth, F1's rays and the mask made at import differ in many
  triangles. Taking the rays in place of the mask would show skin through a garment where nothing was edited.
- **Why:** the hide never saw the rings. A hem moved up left the skin under its old extent hidden, a hole through the
  body (the K4 review, 4a).
- **The cost:** a garment's first edit 57–131 ms, a new edit 16–83 ms, and an edit seen before about 1 ms (the last
  twelve rays kept, by the layer's key and the edits).
- **A drag's previews keep the mask as made** (`quickHide`): the drag stays about 1 ms a step, and the fit when the drag
  ends takes the rings' change. The driver keeps the preview and the full fit apart by key.
- If the fit before the edit is no longer kept, or its rays can't be had, the mask as made is kept (the second with an
  issue). The fit before it is kept a moment before, so neither is expected.

### Prints only on print outfits

- **The print is a print outfit's own:** Clay's `print: true` kinds (the print shirt, the smock, the print dress, the
  kaba and slit, the print top). It is never put on a casual or formal top.
- **`kindShares`** gives the print kinds together 1 in 40 of each sex, split by Clay's shares among them, and the rest
  Clay's shares. Clay's own shares stay as they are in Clay (ADR-0015).
- **None of the print kinds is packed yet**, so no one on the street wears a print until the library has them.
- **Why:** Phase J put the print flag on any top at 1 in 40, casual and formal included. That broke ADR-0015 (the K4
  review).

### The review's other fixes

- **The fit cache's bytes:** replacing a kept layer took its old bytes off, and the newest entry goes last, so the
  eviction no longer stops early at a replaced key.
- **The stance:** a layer is marked reposed only once its stance is measured, so a stance that throws is thrown again,
  not read as no shoes.
- **The importer's untrusted input:**
  - an accessor's count is checked before anything is made of it, at most 2^24 numbers;
  - a glTF node reached twice is refused (glTF's nodes are trees). Walked as a graph, a shared chain was visited
    exponentially often.
- **The gizmo:** a ring's drag is measured back through the whole's edit, where its handles are drawn. With the whole
  edited, the drag had jumped.
- **The tuck by default:** an item that doesn't say whether it is tucked takes its garment's default (Q7: per
  garment). The hero's items had been worn out.
- **The tuck across bands:** a top and a bottom authored on different bands' references are worn untucked, with an
  issue. The tuck is made on one reference. This is latent while every garment's bands are its authoring band's.
- **The hat's inside for the hair:** one that can't be had leaves the hair as grown, with an issue, instead of losing
  the fit's reply.
- **The garments made ready:** at most 48 are kept bound, the least recently worn freed first, never one being worn.
  Before, the editor kept every garment it had tried.

### The look-check's fixes

The QA passed or understated each of these. They were found by looking at the sheets.

- **Eyewear's landmarks kept through the cut.** A hinge or temple tip the editor level's cut removed now goes to the
  nearest kept vertex of its own part (the front, a temple). If the cut kept nothing of that part, the import fails.
  - Before, a removed landmark fell to vertex 0, on the front, and the runtime aimed each temple from there. The
    sunglasses pack's arms stood out in front of the face.
  - The QA fits the whole cloth with the detected ids, so it never saw this.
- **Eyewear turned to face forward.** A pair whose surface lies mostly behind its middle is turned 180° before it is
  framed, with a warning. The sunglasses already faced forward, so this guards future imports; it is not their fix.
- **The temples swung out about their hinges.** After a temple is aimed at its ear, any part of it still within the
  2 mm clearance of the head swings out about the hinge, a degree at a time, at most 25°. The QA reports the swing,
  and a swung temple's tip isn't held to its ear top, since it left its target on purpose.
  - **Why:** the sunglasses' temples ran 10 mm into the head, and the Sagerfrog pair's 1 mm.
  - **The cost:** from the front, the temples and their hooks stand a little wide of the head.
  - **The front's push-out** runs six rounds, not three. The Sagerfrog front stopped at 1.75 mm of its 1.8.
- **A sleeve read by its own panels.** Unposing a garment made with its arms down, each vertex took the weights of
  the skin nearest it. A loose hoodie's sleeves hang against its sides, so the side panels read the arm and the sleeves
  the torso. The side went out with the arm: a web from the arm to the hem.
  - Each UV island the moved bones hold on average 0.75 or more is a limb's, and 0.25 or less the torso's.
  - A vertex held the other way is filled again from its own kind's panels alone, along the cloth's edges and seams,
    unless it is within 8 cm of the other kind (the armhole, under the arm, is held by both).
  - A limb group under a tenth of the largest is taken as a pocket, not a sleeve.
  - The hoodie's stretched triangles went to none. The other tops moved by 0.03 points of their QA or less.
- **The girth band scaled to the body.** A top's chest band is now 0.18 to 0.74 of the armpit's height over the waist
  (3 to 12 cm on the adult, as before), and the body's band is centred on its box's middle, as the garment's is.
  - **Why:** the infant's shirt ballooned. Twelve centimetres under its armpit was its belly, and the belly's mean
    was 18 mm behind its box's middle. The shirt read as too small, was widened 18 %, and the settle blew its sleeves
    out.
  - Only the infant's tee, shirt, three-quarter-sleeve top and vest changed (no longer widened; the vest from a fail
    to a warn), and the cargo pants' widening by under 1 %.
- **The street's leather shoes are the fixture shoes.** The MakeHuman oxford sits 24–31 % inside every adult's foot.
  Its `.mhclo` binds to MakeHuman helper vertices our base dropped, so it falls back to MakeHuman's own frame.
  - Growing the shell barely moved it (25.9–30.7 %).
  - Placing it by its own alignment, as the other artist shoes are, deformed both MakeHuman shoes as if made on the
    feet. That was reverted.
  - So the office and suit men wear the fixture shoes. The oxford stays in the library, failing, until it is remade.

- **A focused slider keeps its own keys.** The editor window's shortcuts ran in the capture phase and took a focused
  slider's keys: Home sent the camera home, a digit framed the body, and the arrows changed the character. No ring edit
  could be made from the keyboard. Now a key inside a `role=slider` (its steps, its ends, Enter, space, a typed value)
  goes to the slider. Found in the browser, making the 70 % shots.

### K2 and K3

- **K2's before** is the commit before the Wardrobe's first (18c415e), benched in a worktree beside this one. Its
  after is this commit. Both are gated with `npm run gate -- <after> --against=<before>` at every preset.
- **A flight difference is confirmed by alternating the builds.** The first pair showed high and ultra worse by 8–9 %
  at p50. Run alternately, the two builds were level (ultra +0.3 %, the gate's "same" on every measure). The runs had
  differed by the machine's state when each ran. `verification.md` has every run.
- **The Wardrobe's street cost is the dressed crowd bench's,** undressed and dressed on one build, interleaved. The
  sandbox's flight draws Clay's people with Clay's code until integration, so it can't price the clothes.
- **K3's offline sheets** (`tools/human/wardrobe/look_check.mjs`) draw every fixture of every band and every artist
  garment on each §14 body of its bands, from the front, the left, the back and the right. The browser shots are of
  the editor's window and the sandbox's street.

## Consequences

- `verification.md` is the record of what holds and what doesn't, with the numbers.
- The faults it lists are the Wardrobe's open work. They are not hidden behind a loosened gate.
- The fixes change the importer, so the library is imported again and the street pack made again from it.
