# Making a garment for Adam

For garment artists. 21 Nov 2026 (Wardrobe Phase 0, task 0.7). Each garment is fitted automatically to every body in
the bands it supports. You author it **once per age band**, on that band's reference body, and the importer does the
rest (`PROMPT.md` §10).

## 1. The reference bodies

The reference bodies are in `reference-bodies/`, one file per band. They are made by
`node tools/human/wardrobe/export_refs.mjs`.

| File | Band | Ages | Body |
|---|---|---|---|
| `infant.glb` | infant | 0–2 (up to, not including, 3) | 1 year old |
| `child.glb` | child | 3–9 | 6 years old |
| `teen.glb` | teen | 10–17 | 14 years old |
| `adult.glb` | adult | 18+ | 30 years old |

Every file holds:

- **`body`**: the band's reference body. Sex is halfway, and every other setting is at its default.
- **`base-layer`**: the built-in vest and shorts.
- **37 empty nodes**, `landmark.<name>`. They are the points the importer matches openings to, and the points the
  eyewear, hat and shoe solvers use: crown, forehead, temples, ear tops, nose bridge, eyes, neck base, shoulder tips,
  armpits, elbows, wrists, waist front, back and sides, hips, crotch, knees, ankles, heels, balls of the feet and toe
  tips.

**Don't move, scale, rotate or re-pose the body.** Author the garment where the body stands.

## 2. Units, axes and pose

- **Metres.** A 4 cm heel is 0.04.
- **+Y up, +Z forward** (the body faces +Z), **+X is the body's left**. The floor is at y = 0, between the feet.
- **A-pose**, as the files stand. Fitting turns it into the rig's rest pose and the game's poses (W1); you don't.
- Blender: import the GLB as it is. Blender shows +Z up; the glTF importer converts, and the exporter converts back.
  Export glTF 2.0 (GLB) with **+Y up** ticked, and apply all transforms. OBJ is also read (W13). Write it in metres
  and +Y up.

## 3. The base layer, and minors

- **Anyone under 18 always wears the base layer**, in the editor and in the game (W12). It can't be removed.
- **A garment for the infant, child or teen band goes over it.** Keep the cloth at least 2 mm off the base layer's
  surface, which sits 1.8 mm off the skin.
- The adult file has the base layer too, so every file is alike. Adult garments clear it the same way.

## 4. Fit, clearance and thickness

| Fit (manifest `fitTemplate`) | Inside of the cloth to the skin (or the base layer) | Use |
|---|---|---|
| `skinTight` | 1–2 mm | leggings, swimwear, tights |
| `fitted` | 3–5 mm | fitted tees, shoes, caps |
| `regular` | 5–15 mm | tees, shirts, jeans, chinos |
| `loose` | 15 mm or more | hoodies, coats, wide trousers, dresses |

- **Nothing may pass inside the body.** The importer measures this and refuses more than 0.5% of vertices inside at
  rest (§14).
- Cloth can be a single surface or a shell with thickness. A shell is 1.5–4 mm thick, more for coats.
- Keep folds modest. Folds are kept as detail and carried onto every body (§7.3), so a deep fold on a baby is a deep
  fold.

## 5. Openings

- Leave the garment **open** where the body comes out: neck, armholes or cuffs, hem, waist, leg openings, ankle
  collars.
- Each opening is one clean boundary loop. The importer names each loop after its nearest landmark: neck base, wrist,
  mid upper arm, armpit, waist, mid thigh, ankle, forehead.
- Don't leave stray holes. Every boundary loop is read as an opening.

## 6. Seams and pieces

- **Weld pattern pieces at their seams.** CLO and Marvelous Designer export separate pieces whose seam vertices don't
  meet. The importer welds vertices within 0.1 mm. Further apart, they stay separate and can split when fitted.
- Pieces that are meant to be separate, such as a collar over a shirt or a pocket, are fine if they are close to what
  they sit on.

## 7. Rigid parts

Buttons, buckles, zip pulls, rivets, brims, soles, heels, lenses and frames must keep their shape (W6).

- **Make each one a separate connected piece, and give it a material whose name ends in `_rigid`**: `button_rigid`,
  `brim_rigid`, `sole_rigid`.
- Optionally, name the object after its group: `button.1`, `brim`, `sole.L`.
- **Size by the band, not by eye:**

  | Band | Button diameter | Cap brim (front) |
  |---|---|---|
  | infant | 10 mm | 45 mm |
  | child | 11 mm | 55 mm |
  | teen | 12 mm | 65 mm |
  | adult | 14 mm | 70 mm |

- **Children's closures.** For the child band, use snaps, buttons or elastic at hoods and necks, never drawstrings.
  This follows the US rules on drawstrings in sizes 2T–12 (`research.md`).

## 8. Footwear

- **The upper is a toe box, not a skin.** The base body's toes are separate (gaps under 1 cm), so an upper that
  follows each toe would pass between them. Wrap the toes as one shape.
- **Make the sole and the heel separate rigid pieces**: `sole_rigid`, and `heel_rigid` if there is one.
- Author on the flat-footed body. The ground of a heeled shoe goes below y = 0 by the heel's height. Fitting tilts the
  foot and lifts the body (W10).
- Give the manifest's `heel` values in metres:
  - `heelHeight`: from the heel of the foot to the ground;
  - `ballSoleThickness`: from the ball of the foot to the ground;
  - `toeStiffness`: 0 bends freely, 1 is rigid.
- The test shoe has a 40 mm heel and a 17 mm ball.

## 9. Eyewear

- Make three rigid pieces: **the front** (rims, lenses and bridge), **the left temple** and **the right temple**.
- Hinge the temples at the front's outer corners, and run them back over the ears (the `earTop` landmarks).
- Keep the front at least 3 mm off the face everywhere under the rims. An infant's cheeks come forward of the eyes.
- Record the vertex ids of the bridge, both hinges and both temple tips (the manifest's `eyewear`).

## 10. Hats

- The crown wraps the scalp with **about 8 mm for the hair**. Under any hat, the hair inside the crown is hidden and
  drawn as the scalp map. Hair that hangs below the rim stays, pressed down at the rim (Q3, answered). So keep the rim
  a clean, closed loop: it is where the hair is cut off.
- The brim is a separate rigid piece, `brim_rigid`.
- The front edge sits on the forehead.

## 11. Materials, UVs and colour

- **Name materials after their tint slots**: `main`, `trim`, `lining`, `stitch`. Each slot can be recoloured without
  new textures (W15).
- Colour textures are neutral (grey or light), so a tint gives the colour. **Don't bake lighting** into them.
- **Use real-scale UVs for tiling fabric: 1 UV unit = 1 metre.** The fabric library (`sources/fabrics.json`) gives
  each texture's real size, so a 30 cm denim tile is 0.3 UV units. Fabric then has the same weave on a baby as on an
  adult.
- Put UV seams where the pattern's seams are.
- Logos and prints are separate decals in a garment's own texture. **Brands, characters and slogans that aren't ours
  are not allowed** (`catalogue.md`).

## 12. Budgets

Triangles at the editor level (§13.1). The importer makes the lower levels.

| Category | Triangles |
|---|---|
| Top | 12,000 |
| Bottom | 10,000 |
| Footwear (the pair) | 8,000 |
| Hat | 4,000 |
| Eyewear | 3,000 |

A denser model is reduced by the remesh tool's keep-UV mode (`phase-0.md` §4), which is proposed and not yet built.

## 13. What to deliver

- One file per band: GLB, or OBJ with its `.mtl`, in a zip if it has textures.
- **The licence and the author**: SPDX id or text, and a URL. The importer refuses a garment without them (I8).
- The category (§6 of `PROMPT.md`), the layer, the fit template, the bands and the tint slots' default colours.
- The **order of work** is casual, then office and formal, then traditional. Traditional wear, African or otherwise,
  is its own category, worn when called for. It is never the default look (`catalogue.md`, ADR-0015).

The procedural test garments in `tools/human/wardrobe/test_garments.mjs` follow every rule above. Their files are in
`.cache/human/wardrobe/test-garments/<band>/` after `node tools/human/wardrobe/check.mjs`, and their pictures are in
`phase-0/`.
