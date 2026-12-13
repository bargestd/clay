# Uniforms: the Ghana Police Service

28 Nov 2026. Kobina asked for this: *"I let you make a Ghana police 3d attire. check the session that made it and let's
bring in the garments and shoes"*. Then: *"remake but note that this doesn't have to fit all ages. just adults. also
there are things I think you can just bring in like the fabrics, belts, badges, shoes, hats, and some others. if you can
trace the shapes/meshes, that would be nice. maybe make this a new class of outfits in a new c tab in our wardrobe, so
that we can later add other professional apparel."* The beret is worn as an accessory; the belt is part of the tucked styles' trousers. The lanyard is left out.

The Wardrobe has a fifth view, **Uniforms**, beside Outfit, Make, Import and Jewellery. It lists the uniforms by kind
(the Police first). Each uniform shows its colours in a row and its styles under them. Picking a style puts the whole
outfit on in that colour, in one undo step: shirt, trousers, shoes, beret and prints. The jewellery and the pants'
choice are kept. The Outfit and its settings then change any of it (colours, prints, tuck). A style is greyed out with
its reason when it is not made in that colour, is missing from the library, or is not made for the body's age.

The pictures are in `uniforms/`. Each puts the Blender model's renders (left of each pair) beside the editor's shots of
the copy (right, its levels stretched to be read):

- `<style>-men.jpg` and `<style>-women.jpg`, for each of the eight styles in navy: the whole figure from the front, the
  three-quarter and the back, then the chest, the left sleeve with the flag, and the waist (for a worn-out style, the
  model's hem cropped from its front render: it has no close shot of it);
- `black-men.jpg`, `black-women.jpg`, `camo-men.jpg`, `camo-women.jpg`: each colourway's styles from the front and the
  back (the model's navy render where it has none in that colour);
- `poses-men.jpg`, `poses-women.jpg`: the navy styles in the walk, the run and the wave (the editor's clips);
- `flag.jpg`: the flag patch close, before and after its fix (section 5, step 7);
- `bodies.jpg`: the Field style worn out, its hem on the heavy man, the muscular man, the thin woman and the woman of
  80, before and after the fitter carried a hanging hem (section 4), with cloth physics off;
- `carried-men.jpg`, `carried-women.jpg`: the eight styles in navy and the four GD and Concealed styles in camo after
  GD's hand edits were carried to them (section 6), from the editor: the neck, the neck from the three-quarter, the
  chest, the left pocket from the three-quarter, and the collar from behind. The first row is GD itself;
- `knees.jpg`: the men's office trousers in the walk and the run, before and after their knees were cut in rings
  (section 4, the knees), and both office trousers after it, from the front, the sides, the three-quarter and the
  back, with cloth physics on and off.

## 1. The model and what came from it

The Blender model is on the drive at `/Volumes/Arx 1T/police-shadas` (`DETAILS.md` describes every part). It has 22
outfits: eight styles in Navy and Black, and the six with a GD or Concealed top in Camo too. The rules are its own:

- the belt and the trousers' buttoned belt tabs show only with the shirt tucked in;
- a tucked shirt has no lower pockets; a shirt worn out has them;
- the Office and Buttoned styles wear the office trousers and derby shoes, the Field and Concealed styles the field
  trousers (with cargo pockets) and combat boots;
- in Camo the trousers are camo too, and the beret is black.

| Style | Shirt | Trousers | Shoes |
|---|---|---|---|
| Field | GD, tucked in | field, with the belt | combat boots |
| Office | GD with silver buttons, tucked in | office, with the belt | derby shoes |
| Field, worn out | GD, with lower pockets | field, no belt | combat boots |
| Office, worn out | GD with silver buttons, with lower pockets | office, no belt | derby shoes |
| Buttoned | buttoned, pleated pockets, tucked in | office, with the belt | derby shoes |
| Buttoned, worn out | buttoned, with bellows lower pockets | office, no belt | derby shoes |
| Concealed | long sleeves, concealed placket, tilted pockets, tucked in | field, with the belt | combat boots |
| Concealed, worn out | the same, with bellows lower pockets | field, no belt | combat boots |

How each piece came in:

- **The shirts and trousers are the model's own, copied onto Adam's bodies** (section 5). They are 24 Bespoke
  recipes (`tools/human/bespoke/recipes/police-*.json`): eight shirts and four trousers, each cut for the adult man and,
  as `police-*-women`, for the adult woman. Each recipe's `copy` names its copy (`copies/<id>.<men|women>.json.gz`) and
  the looks of its pieces. Its editor and close levels are the copy (`src/human/wardrobe/bespoke/copy.ts`); the near,
  middle and far levels, seen small, are still made from the recipe's block. Each recipe is marked
  `"uniform": "ghana-police"`, and the Outfit lists them under their own **Uniforms** heading. They are made for adults
  only (`bands: ["adult"]`).
- **The fabrics** are the model's. The shirts and the trousers are in its ripstop (`made:ripstop`, its generated
  weave): the trousers in the shirt's fabric. Navy is `#0d1b3e` and black `#141416`, as albedo. The camo is its blue
  digital camo (`camo_ripstop.colour`, drawn in its own colours). The silver buttons, the buckle and the zip sliders are
  the model's polished nickel (`tints.metal`). Without it, a dark cloth's hardware is gunmetal.
- **The belt** is black nylon webbing (`made:webbing`, ribbed along its run), as on the service's own belts, in every
  colourway. Its buckle is the model's: a round crest medallion with a raised lettered ring, triangular wings, and a
  frame with a slot each side.
- **The flag is an embroidered patch, not a print.** It is a piece of the shirt, the model's own, on the left
  sleeve under the shoulder seam, 7.5 × 5 cm and 1.2 mm thick. Its cloth is `made:ghana_flag_patch`: satin stitch in red, gold and green, red at the top, the black star
  in the middle, and a black merrowed edge round it (`copy.ts` `merrow`).
- **The beret is imported as made**, with its badge (`police-beret.glb` on the drive, exported by `export_beret.py`). It
  is fitted to the head as any hat, its felt tinted by the colour, its band and badge as made.
- **The chest print** is drawn from the model's front: GHANA, and the crest over POLICE (`prints/render_chest.py`).
  The model's mannequin has its arms out, so its words sit 14.5 cm from the middle. Adam's arms hang by the
  sides, and the sleeves would cover the words' outer letters. The two groups are brought in to 11 cm, at their size
  (`prints/compose_chest.py`). It is an ordinary garment print, placed on each copied shirt as packed; the Outfit's
  Print section moves or changes it.
- **The shoes** are the placed shoes `shoes/police-combat-boots` and `shoes/police-derby-shoes`
  (`tools/human/wardrobe/shoes/sources.json`), fitted at the age stops like the drive's other shoes. Their attribution
  is in `ATTRIBUTION.md`.

Left out:

- The lanyard: Kobina left it out.
- The belt is not a separate accessory: it is part of the tucked styles' trousers. The worn-out styles wear the same
  trousers without it (`police-trousers-*-plain`).

## 2. How it is made

- `tools/human/wardrobe/uniforms/ghana-police.json` is the uniform. It holds:
  - its kind, its bands and its folder on the drive (`Accesories/Ghana Police`);
  - its accessories (the beret: its frame, `up` `+y`, yaw 0);
  - its prints and where they go;
  - its colours (navy, black, and camo for the six styles that have it);
  - its styles, each a shirt, trousers, shoes and tuck.
- `node tools/human/wardrobe/uniforms/import.mjs [id …] [--no-accessories]`:
  - imports the accessories as made and marks them as the uniform's;
  - copies the prints to `public/data/v1/npc/uniforms/<id>/`;
  - places the chest print on each shirt, measured on its copy as packed (the man's and the woman's);
  - checks every garment is in the library;
  - gives each set a `women` cut where its recipes have one (`<recipe>-women`): her shirt and trousers in their place,
    the shoes, beret and round neck as the set's. The tab wears it on a body of sex under 0.5;
  - writes the tab's list, `public/data/v1/npc/uniforms/index.json`.
- The copies are made first (`node tools/human/bespoke/copy/copy.mjs`, section 5), then the shirts and trousers packed
  (`node tools/human/bespoke/pack.mjs police-…[-women] --band adult`), and the shoes by
  `tools/human/wardrobe/shoes/import.mjs`.
- The sandbox's server serves `/data/v1/npc/uniforms/`.
- `undershirt` names the round neck worn under the open collar (`unisex-undershirt-crew`). Each set lists it as its
  `under`, in the colourway's cloth (black under camo). The tab has a **Round neck under the shirt** switch for each
  uniform, on by default, that wears it with the set.

A new uniform is a new `<id>.json` there and its recipes. A new kind (a nurse's, a soldier's) is a new heading in the
tab.

## 3. The checks

Every copy is packed with its QA report (`--force-with-report`): the adult bodies (average, thin, heavy, muscular,
elderly), fitted at rest and in four poses. All 24 **fail**. 23 fail the strain gate (no more than 0.5 % of the area
stretched past 0.5) on one body or another. The men's office trousers pass it now (0.25 %) and fail the poses' gate
instead: 2.39 % of their points inside the heavy man in the squat. At rest only the men's worn-out shirts go into a
body: the muscular man's, by 0.03 to 0.06 % of their points (the gate 0.5 %), 6.8 mm at most. Worst at rest and in the
poses (the gate 2 %), as packed on 29 Nov after the fitter's fixes and the trousers' knees (section 4):

| Garment | Strain past 0.5, worst body | Worst pose |
|---|---|---|
| Men's tucked shirts (GD, office, buttoned, concealed) | 0.65 to 0.81 %, the muscular man | 1.59 to 1.88 %, arms up, the heavy man |
| Men's worn-out shirts | 1.28 to 1.91 %, the muscular or heavy man | 1.89 to 2.20 %, the squat or the sprint |
| Women's tucked shirts | 0.63 to 0.99 %, the woman of 80 | 1.10 to 2.62 %, the elbows, the thin woman |
| Women's worn-out shirts | 2.13 to 2.72 %, the thin woman or the woman of 80 | 1.39 to 3.31 %, the elbows (the thin woman) or the sprint |
| Men's trousers | 0.25 to 2.35 %, the heavy or muscular man | 1.25 to 2.53 %, the squat |
| Women's trousers | 0.54 to 0.62 %, the thin woman | 0.43 to 1.42 %, the squat |
| The two undershirts | warn: 2.9 % past 0.25 on the elderly woman | 1.35 %, round neck, the squat |
| The beret | strain 2.32 % past 0.5 on the average woman's head: its felt is stiff and the head rounder than the mannequin's | |

Why they fail:

- **Each copy is made once a sex**, on the average man's or woman's reference. On the other bodies it is carried by the
  fitter's cage. The model's mannequin is lean, and its cloth hangs straight down from the chest and the bust. On a
  thin woman the bridge under the bust is pulled in under her smaller one, which compresses the cloth there, and the
  gate counts it.
- **The muscular man's armpit.** The model's shirt dips into its mannequin's armpit; on the muscular man's broader
  chest the fold there is stretched.
- **The squat and the sprint** fold the trousers at the hip and the knee. The model's trousers are cut on its standing
  mannequin.

Still open:

- The strain fails above. A copy for each body would answer them; none is made yet.
- **The muscular man's worn-out hem.** Four points of the hem's front, right of the placket, are up to 6.8 mm inside
  his body (fitted alone), and over the trousers 13 to 22 points are inside them, 13.7 mm at most. Before the fitter's
  fix none went into him, and 25 points went into the trousers at the sides, 9.9 mm at most.
- **On the reference man** up to 13 of the worn-out hem's 1,144 measured points are inside the field trousers, 3.5 mm
  at most, on the hem's lowest row.
- **The women's placket folds** low down: a small dark diamond where its slab folds over the fork, larger on the thin
  woman. The placket is over the cloth everywhere in the copy; the fold is the slab's own.
- **Behind the bent knee** the skin is still inside the office trousers in the run's bent-knee frames: up to 19 mm
  with physics off, up to 34 mm with the live cloth, 19 to 22 mm on the reference in Node. It is in the hollow where
  the cloth bunches, and no shot shows it: the folds cover it from every side (section 4, the knees).
- **The live cloth's dark slivers** on the shin of a leg kicked back in the run, on the office trousers (most on the
  plain ones, `knees.jpg`). They were there before the knees were cut and are the live cloth's own.
- **A tucked shirt's white flecks** at the top of the thigh in the run, through the office trousers.
- **The field trousers' knees** are not cut in rings yet (section 5, step 9). On the reference they come 7 to 10 mm
  through at the back of the knee bent 100 degrees, under the hide mask, and the pictures show none of it. Ringed,
  they are 35 % over their triangle budget, so they are not (section 4, the lines on the parts).
- **The close levels** of the men's and women's office trousers are 4 % over their budget (5,672 triangles against
  5,455; 5,640 against 5,419): the knees' rings, a warning.
- In the walk the heel showed through the back of the derby shoes and the boots for a frame or two, in specks. Since
  2 Dec the shoes are carried by the full rig's foot, the one the skin follows (`shoes.md`, section 2). The frames of
  the walk and the run looked at then show none.
- The field trousers wear the model's ribbed sock cuffs from 2 Dec (section 5, step 3). The office socks, hidden by the
  derby shoes, are left out.
- In the walk and the run the ankle's skin showed through the boots, whose shafts followed the foot and not the shin.
  Fixed on 2 Dec: the shafts bend at the ankle (`shoes.md`, section 2). Looked at on the man, Adam and the woman at
  four moments of the walk and the run. In the run's push-off the boot's toe still dips under the floor: the boots
  don't bend at the ball.
- The beret's strain fail. It sits right on the heads, but the gate counts its stretched felt.
- The shirts' names carry "(adult)", as every Bespoke garment's do.

## 4. The rebuild (29 Nov)

The first build (28 Nov) cut the shirts and trousers from Bespoke blocks and traced the model's pockets, flaps, tabs,
epaulettes, belt and flag as Bespoke parts. Kobina rejected it: *"the only thing you got right with the police attire
is the fabric ... check the session that made the blender for reference shots and rebuild it"*. His marked-up
screenshots asked for, and the copies now have (section 5):

| His mark | Now |
|---|---|
| Chest pockets as straight rectangles, no bulge over a woman's bust | The model's pockets, carried with the chest. On the woman the shirt is bridged under the bust (`bridge.py`), so the pockets hang straight from it |
| Level sleeve turn-ups | The model's turn-ups. A long sleeve's cuff is ended square at the wrist (`sleeve.py`) |
| A level belt; no long back flaps for the belt tabs | The model's belt and its short tabs, carried with the waist |
| Back welts with buttons | The model's welts and buttons (domes where its buttons were) |
| The epaulette from the shoulder seam to the collar, pointed, with a button | The model's epaulettes, with their buttons |
| A straight cargo-pocket edge | The model's cargo pockets, flaps and gussets |
| Trousers in the shirt's fabric | The ripstop, in the colourway's tint |
| The flag embroidered, red on top, not printed | A patch, the model's own piece: satin-stitch cloth, a merrowed edge, red at the top |
| The belt in black webbing (the police photos), not the uniform's cloth | Black nylon webbing, ribbed along its run, in every colourway |
| The buckle as his photo | A crest medallion with its raised lettered ring, triangular wings, and a frame with a slot each side; the webbing runs under each frame's outer bar and over its inner one |

The recipes keep their block and ordinary parts (collar, placket, pockets, epaulettes, turn-ups) only for the near,
middle and far levels, which are seen small.

The sleeves' wavering was the live cloth's, not the uniform's: `src/human/wardrobe/runtime/live.ts`, `planes()`. Under
the arm a sleeve's cloth lies between two skins facing each other (the arm's inside and the torso's side), closer
together than twice its clearance. Each point's nearest skin flipped from one to the other every few frames, and each
flip pushed it 13 mm off the one, into the other: 25 mm a frame, every third frame, for good. It did this on every top
at every stiffness; heavier and stiffer cloth only made it plainer. Now a point keeps its skin unless another facing it
is nearer by its clearance too (`LIVE.facing`). Replayed in Node from the editor's own messages, the restless points
went from 247 to 0 on the police shirt (600 g/m²), 358 to 0 on a light one, 245 to 0 on a tee, 541 to 0 on a long
shirt and 369 to 0 on a blouse; a walk's jolts after stopping from 49 mm a frame to 3.7. With **Cloth physics** off
(the Garment tab's Physics view) the sleeves follow the arm and do not move; it is on again at every load.

The round neck: *"in some instances they wear round necks underneath. add round neck and v neck base clothing and add
the round neck to the"* uniforms. A bodice can now be cut for the **base** layer (`layer: "base"`, `blocks.json`), next
to the skin, under the inner one. `unisex-undershirt-crew` and `unisex-undershirt-v` are fitted jersey undershirts in
it (adults: the base slot is the minors' built-in layer's under 18). The police sets wear the round neck in their own
colour while the tab's switch is on.

### The hem and the belt

Kobina: *"fix the hem, the belt too."*

**The hem.** In the walk, the run and the wave, bare shin and calf showed through the trouser legs in jagged patches up to
8 cm. With **Cloth physics** off the poses were clean, so the fault was in the live cloth (`live.ts`). In a stride the
leg moved through the cloth faster than the cloth followed it. A point found more than 2.5 cm behind its skin was
treated as lying on the wrong skin (a foot's, under a hem) and left alone, inside the leg, for the rest of the pose. The
body hidden under the trousers then showed round it.

Three changes. Each applies only to cloth that the skin carries snugly as fitted (`LIVE.guided`), so a maxi's hem still
swings free:

- A point behind its skin, where the skinned garment is still in front of that skin, goes back to the skinned
  garment's place (`collide`).
- A point more than 4 cm from the skinned garment's place, on a skin facing away from the skin under that place, takes
  that skin instead (`LIVE.astray`): the limb has come through it.
- The trousers' cloth resting on a worn shoe or boot (within 1.5 cm of it and 5 cm of the leg) is carried with the leg
  (`LiveSpec.shod`; the editor finds it with `shodOf`). This holds the field leg bloused over its boot and the office
  hem on its shoe.

Both trousers were shot on the men's and women's bodies, in the walk, the run and the wave, from the front, the sides
and the back. The field trousers are clean now. The men's office trousers were not: in the walk and the run the knee
showed through the front of the leg (the knees, below). Jeans over boots, a maxi skirt and a hoodie move as before.

**The belt** of the first build was matched to `accessories.py` there. On the copies (section 5) the webbing is the
model's own strap, carried with the waist, and the buckle is rebuilt at pack time on the model's medallion and frames
(`copy.ts` `buckle`):

- **The crest is traced from the model's own crest picture** (`crest.mjs`): a relief on the medallion, in a satin metal
  (`metal_satin_rigid`) on the polished dome. The real badge's face is stippled; in a single finish the crest barely
  showed.
- **Each frame is tilted through the webbing**: its inner bar in front of the webbing's face, its outer bar behind its
  back, as on the model and in Kobina's photo. Laid flat on the webbing, both bars stood in front of it.
- **The live cloth smoothed the metal's edges.** It welded every vertex by its place and smoothed the normals across the
  welds, the metal's together with the cloth's. That streaked the crest's flat face along its triangles and rounded
  the frames' edges. A rigid group's normals now come from its own triangles as packed (`render`).

### The worn-out shirts over the trousers

In the editor a worn-out shirt flared out over its trousers at the hips, its hem jagged. Fitted alone it hung
straight, so the fault was in the Wardrobe's stack (`wasm/accra-human/src/wardrobe/layers`). It applied to any top
whose hem hangs below the regions it is bound to:

- A shirt is bound to the neck, the torso and the upper arms. The worn-out hems hang below the torso (the man's to
  0.78 m, the woman's to 0.68 m). There they are bound to the torso's lowest cage triangles, past their edge (one to
  six and a half triangles) and under their plane (36 to 55 mm).
- The stack's field under them was the trousers' at the hip, so it asked a lift there of 48 mm, which the hem didn't
  need.
- The raised fit moved those points on their triangles' tilted frames. Far from a triangle, its tilt was a lever: up
  to 30 cm on the woman.
- The push-out off the seams' lines measured them from the belly's skin and drew the hem 5 cm toward the fly.

Now a point past its triangle by more than half a triangle, over a thigh (which a shirt doesn't bind), **hangs**
(`layers::hanging`). The stack asks it no lift and the push-outs leave it. It stays where the fit on the body alone
puts it, moved with its triangle's lift (`hold_hanging`), and is then kept out of the skin. ADR-0022 (E2) has the rule.

On the reference bodies (the copies as they are now, the fitter before and after):

| | Before | Now |
|---|---|---|
| The man's worn-out shirts over their trousers: the most a point moves over them | 54 to 55 mm | 13 to 14 mm |
| Their hem's width | 50.7 cm | 44.6 to 44.8 cm (42.9 to 43.1 alone) |
| The woman's worn-out shirts: the most a point moves | 320 to 337 mm | 26 to 30 mm |
| Their hem's width | 55.0 to 56.1 cm | 46.2 to 47.4 cm (43.5 to 44.1 alone) |
| The man's GD worn out over the Wardrobe's loose trousers: the most a point moves | 206 mm | 28 mm |

- Before, the hems went into their trousers by up to 32.5 mm. Now at most 13 of the man's 1,144 measured points are
  inside the field trousers, at most 3.5 mm, on the hem's lowest row. Over the office trousers it is 4 points, 0.6 mm
  at most; on the woman 0 to 2 points, 1.9 mm at most.
- The Wardrobe's own tops over its trousers fit as before, bit for bit (a sweatshirt over jeans moves 0.035 mm).
- The Wardrobe's tests pass, with a new one for a hem hanging over the thighs (90). Phase E's check passes, 8 of 8;
  four layers fit in 35.0 ms median, as before.
- The woman's hem stays 2.7 to 3.3 cm wider than alone. That comes from the lift at her hips (15 to 18 mm), which is
  the trousers' own.

With the flare gone, two faults of the copies themselves showed at the hem. Both had been there from the start:

- The lower pockets' bottom corners had navy sawteeth, and at the foot of the front a curved stitch line ran off the
  placket.
- The placket's foot had been carried with the thighs and dragged sideways. The pockets and the placket had gone under
  the thinned cloth.

Section 5 has both fixes (the shirts carried by the torso, step 3; the pieces laid on the cloth, step 10). The
placket's foot is now 1 to 39 mm from the middle on the man, against the model's 0 to 29 mm (6 to 58 mm before).

### The worn-out shirts on the other bodies

On the QA's other bodies the worn-out hems still broke (`bodies.jpg`, the left of each pair). On the heavy man the lower
pockets' feet hung ragged below the hem, and a notch opened by the fly. On the muscular man the pocket's foot was
sawtoothed and the placket kinked. On the thin woman and the woman of 80 the hem was jagged. The shirt fitted on the body
alone did it, before any stack:

- The hem is bound to the torso's lowest cage triangles, up to 20 cm past them. On another body those triangles turn
  (under a heavy man's belly), and the fitter turned the hem's offset with them, as on a lever. The heavy man's hem went
  25 mm into the crease of his thigh.
- The lower pockets and the cloth under them are bound to different triangles, so they turned apart: the pockets'
  feet stood off the cloth or sank into it.

Now the fitter carries a hanging point with the cage under its anchors, its offset turned only as the whole cage the
shirt binds turns (ADR-0022, `carry_hanging`). On its own body nothing moves. Only a hem over the thighs counts as
hanging; counted over any skin the garment doesn't bind, the rule moved trouser hems over the feet, maxi hems, shoe
collars and hat brims too. Of the library's 287 garments, 33 fit otherwise: the 16 police shirts, and 17 of the
Wardrobe's tops by at most 4.6 mm, their QA as before.

| | Before | Now |
|---|---|---|
| The heavy man, the man's worn-out shirts alone: inside his body | 0.10 to 0.22 % of the points, 23 to 25 mm deep | 0.02 to 0.03 %, 1.3 mm at most |
| … over their trousers: inside them | 20 to 22 points, 31 to 32 mm deep | 9 to 11 points, 7 to 9 mm |
| The man's worn-out shirts' worst strain (QA, section 3) | 1.75 to 2.91 % | 1.28 to 1.91 % |
| The woman's | 3.67 to 4.81 % | 2.13 to 2.72 % |

The muscular man's hem is not clean yet: four points of its front go into his body, up to 6.8 mm, where none did
before (section 3, still open). The pictures are taken with cloth physics off, so they show the fit itself.

### The knees

In the walk and the run the men's office trousers showed the knee through the front of the leg, in patches up to a
hand's width (`knees.jpg`, the top: the left of each pair, and the row below). It was there with cloth physics off,
so it was in the copy:

- The copy thins each piece to its budget with Blender's decimate (section 5, step 8). The model's trousers are made
  fine, 58,000 triangles with 5 mm edges, and the decimate keeps their points where the cloth curves at rest. A
  straight office leg is near flat along its length, so over the knee it left strips 5 to 17 cm long (the median edge
  47 mm, one in ten past 97 mm).
- Posed, the cloth bends only at its points. A knee bent past 60 degrees came through between them: 6 of the reference
  man's knee points at 60 degrees (8.1 mm deep), 17 of 51 at the front at 100 degrees (22 mm).
- The hide mask didn't cover it. It hides the skin within 3 cm of the trousers' inside, and the office leg hangs
  further off than that: half the knee's triangles were drawn (369 of 730 hidden), the back of the leg all of them.
- The live cloth followed the posed fit, so the patches were there too, and larger.

The trousers are now cut across the knees in rings after their thinning (section 5, step 9). On the reference man, with
the trousers posed as packed:

| | Before | Now |
|---|---|---|
| The knees bent 60 degrees: points of the knee through the cloth | 6, 8.1 mm deep | 0 |
| Bent 100 degrees, the front of the knee | 17 of 51, 22 mm | 2 |
| A walking stride (a thigh 20 degrees back, its knee 45) | not measured | 0 |
| The woman's office trousers, bent 100 degrees, the front | not measured | 0 |

In the editor on the average man (`knees.jpg`, the bottom), the walk is clean in every frame for both office
trousers with cloth physics off (before, up to 7.4 mm of the knee inside the cloth), and with it on but for one point
of the plain trousers in one frame (7.8 mm, not seen). In the run, the 6 or 7 frames of the clip's 15 with a knee bent
still have points inside: with physics off up to 52 a frame, 19 mm deep at most (before, 34 to 62 a frame, 21 to 25
mm), with the live cloth up to 43, 34 mm at most. None shows from the front, the three-quarter, the sides or the back:
they are in the hollow behind the bent knee, under the folds (section 3, still open). The women's office trousers show
no knee either, in the walk or the run.

The rings cost about 1,200 points at the editor level. The office trousers (the men's and the women's) are held at
their budget by a lower scale (`scales.json`, 0.727 to 0.518), so their pockets, welts and waistband have 71 % of the
triangles they had; in the shots they look as before (`office-men.jpg`, the waist). The plain office trousers' scale
rises a little (0.987 to 1.036). The men's office trousers' worst
strain drops from 1.05 % to 0.25 % (section 3).

### The lines on the parts

On 29 Nov Kobina asked: *"Look at the reference shots. draw lines on the part and model the parts along the lines."*
A tool now draws each part's lines on both and measures how far ours sit from the model's
(`lines.jpg`; the scratch tool `lines.py`, run in Blender on the model):

- **The model's lines.** Each piece of a style's view layer has its outline and its sharp edges drawn: edges where its
  faces turn more than 50 degrees. This includes the collar, placket, pockets, flaps, epaulettes, cuffs, tabs, flag,
  buttons, belt, loops, welts and hem.
- **Carried onto ours.** The same lines are carried by the copy's registration onto our reference. They are then taken
  to the editor's standing pose: each point keeps its place on its nearest body triangle.
- **Drawn over ours.** They are drawn over our garments as packed, from the same views (front, back, chest, waist,
  shoulder, flag, hem), red for the model's and cyan for ours. Only lines with nothing in front of them are drawn.
- **Measured.** Each part's lines get a distance to our nearest line: the median, the 90th percentile and the share
  past 10 mm.

On the office shirt and trousers, most parts were within 2 to 4 mm of the model's lines (90th percentile): the cloth,
collar, placket, pockets, epaulettes, cuffs, tabs, belt, loops, welts and pocket lips. Three things were off:

| Part | Before | Now | What was wrong |
|---|---|---|---|
| The epaulettes' buttons | 15 mm off, all of it | 1.8 mm (90 %: 2.8) | posed, each button followed one bone |
| The other buttons | 3 to 5 mm, ten-sided | 1.7 to 2.4 mm, round | ten sides; moved by their own middle |
| The flag patch | edges crooked, a kink at a corner | straight edges | laid on the thinned sleeve's facets |

- **The buttons were ten-sided** (eight at the close level): a 7 mm button showed its corners. They are now round
  domes of 20 sides (12 at the close level), 120 triangles each as the ten-sided ones were 80. The model's crest
  buttons carry the police crest in relief. Ours don't: the crest's face alone is 114 triangles a button, and with it
  the Office shirts (11 crest buttons) came to 14,900 triangles at the editor level. The packer refuses a level over its
  category's budget (12,000 for a shirt) when it reads it back.
- **The buttons are set on the piece they sit on.** The model's button is found on the nearest of its pieces as made
  (the epaulette, the flap, the placket, a tab), with its offset and turn from that piece's nearest triangle. The
  button is then set the same way on that triangle as carried. Before, each button was carried by its own middle and
  then moved by the same moves as the cloth, which did not follow the piece under it.
- **The epaulette's button slid 2 cm along the epaulette in the standing pose.** At rest it was in its place: the
  copy's button sat 1 to 2 mm from where the model's carries to. The cause was the skinning: each rigid group took its
  dominant bone whole. The button at the top of the shoulder took the upper arm, while the epaulette under it took the
  cloth's blend of chest, shoulder and arm. With the arms lowered from the bind pose, the button moved with the arm
  alone.
  - A rigid group within 3 cm of its centroid (a button, a rivet, a buckle, a zip's pull) now takes the mean of its
    vertices' weights, the same row on each. It moves with the cloth around it and stays rigid (the rigid restore
    keeps its shape).
  - A larger group (a shoe, a hat) keeps its dominant bone (`skin/mod.rs`, `RIGID_DETAIL`).
  - This changes every Bespoke garment's buttons once it is packed again; the police garments are packed with it.
- **The flag is laid on the sleeve as made.** Laid on the thinned sleeve, each of its points followed that cloth's
  facets: its edges came out crooked, with a kink at a corner. It is now laid on the main cloth as made (fine and
  smooth), then held over the thinned one where that rises above it. At rest it is within 2 mm of the model's carried
  patch, at the model's size (7.6 × 4.7 cm against 7.2 × 4.6). In the standing pose it sits 5 mm off the carried
  lines (90th percentile 9): the arm lowered moves the sleeve's top by its own weights.
- **Close to the model, but the tool can't say so:**
  - The crest on the buttons (above).
  - The embroidered GHANA, POLICE and crest. The model has them in relief; ours are the fabric's print.
  - The lanyard (left out).
  - The model's socks (added to the field trousers on 2 Dec: section 5, step 3).
  - The pockets near a woman's bust and the worn-out women's lower pockets. Ours are bridged straight down from the
    bust (section 5, step 4), and the drawn lines are not, so these read 10 to 20 mm off.

**The cost.** Each round button costs 40 triangles more. The shirts are held to their budget by a lower scale
(`scales.json`, `--tune`), so their cloth has 4 to 5 % fewer triangles:

| Shirt | Scale before | Scale now |
|---|---|---|
| GD | 0.92 | 0.885 |
| GD worn out | 0.825 | 0.794 |
| Office | 0.87 | 0.828 |
| Office worn out | 0.764 | 0.726 |
| Buttoned worn out | 0.92 | 0.878 |

The Buttoned and Concealed shirts were under their budget and keep their scale. The plain field trousers' scale rises
from 0.863 to 0.991. The field trousers are not cut at the knees: ringed, they came to 13,500 triangles of their 10,000,
and held to it their cloth would have been thinned to 0.39 of its scale (from 0.66).

### The straight edges

Kobina, 29 Nov: *"full of crooked and wavy lines where they are supposed to be straight"*. The placket, pocket, flap,
epaulette and collar edges came out ragged. The copy's pieces were straight as carried. Two things in the thinning broke
them:

- **The cloth under the pieces came through them.** The main cloth was thinned to about 4,000 triangles, a few
  centimetres each. Its flat triangles stood up through the finer pieces wherever the body curves in. Between the chest
  muscles that is the placket, which came out torn down its length. The pockets' and flaps' edges came out lumpy.
- **The pieces were thinned by Blender's collapse.** It merges points with no regard to a piece's rows. A pocket's
  straight edge became a zigzag of uneven points. The collar's fold and points broke into shards.

The fixes (`export_copy.py`):

1. **The pieces are thinned along their own lines** (`grid_of`, `grid_thin`). Every piece the model makes from cloth is
   one grid of quads: the pockets, flaps, placket, collar, cuffs, epaulettes, tabs, zip tapes and flag. Each is now
   thinned by keeping some of its rows and columns whole:
   - both ends;
   - every fold whose mean turn passes 35 degrees (the collar's roll, a flap's edge);
   - the rest evenly by length, for cells as square as the piece's share of triangles allows.

   Its edges are then the model's own lines, as straight as made. The collar keeps 546 triangles at the editor level
   (its share is 430) for its fold. The thinned grid is turned the way the model's faces are. The grid's rows can run
   either way round. Turned over, a piece's slab was laid outward over its buttons (the flaps' buttons showed as
   half-moons) and the collar showed its back, dark.
2. **The zip's teeth are kept tooth by tooth** (`teeth_faces`). The collapse thinned 36 teeth of 12 triangles to 58
   triangles in all, specks down a ragged strip. Each tooth now keeps its box's two broad faces: 144 triangles a zip.
3. **The cloth is tucked under the pieces** (`tuck`). Each point of the thinned cloth under a piece is held 1.2 mm under
   that piece as laid: under the pockets, flaps, gussets, placket, epaulettes, tabs, zip tapes, collar, cuffs, welts,
   pocket lips, belt loops and cargo pockets. It is moved at most 6 mm, and never nearer the skin than the fitter's ε
   (5.5 mm): nearer, the fitter would push it back out. That is 80 to 150 points a level.

   **The cloth was first cut away under the pieces instead** (as a pocket sits on a shirt). The export looked clean,
   but the holes showed in the app. Down the zips' openings they read as black slits. Under the placket, the fitter's
   stacking lifted the placket into its buttons, and the top of the placket folded in. So the cloth is whole again,
   only tucked under.
4. **The openings are walked by their edges** (`loops_of`). Where the thinned cloth's triangles turn the other way, the
   old walk, by each face's turn, stopped short. The Office shirt's neck was named from 34 of its 60 points and the
   concealed shirt's from its back half (14 of 49), so the V was left out. Each loop is now walked edge to edge, then
   turned the way most of its faces go.
5. **The zips are held over their pockets** (`zips_over`). The GD shirts' chest zips lie on their pockets. The model's
   pocket is smoothed (subdivided), which sinks it under the zip. Ours, thinned along its grid without that, stood up to
   2.5 mm over one side of the tape. In the app the pocket's navy covered half the zip, and its edge ran ragged down the
   teeth. Each tape is now lifted over the pieces under it (1 mm since, fix 8), point by point. Its teeth, puller and
   slider move with it: each point as the tape's nearest points, the puller and slider whole.

**The women's chest pockets came out as pillows** (29 Nov, after the fixes above): rounded, the flap merged into the
pocket, where the committed copy had them flat. Tried in the app one change at a time on the worn-out field shirt
(the tuck off, the pockets thinned by the collapse again, the committed code), three things were found:

6. **The pieces keep the model's line next to each edge** (`grid_thin`). Thinned evenly, a pocket's first inner row
   lay 10 to 12 mm in from its edge (the collapse had left points 3 to 4 mm in). A slab's edge is shaded round across
   that first row, so the whole pocket read as a cushion. The model's own row next to each end, a few millimetres in,
   is now kept (from the piece's share: the same triangles). The edges are crisp again, on every piece.
7. **A woman's shirt is carried over 1.5 cm again** (its 24 nearest points). The 3 cm average, brought in for the wavy
   edges, drew her shirt in round the bust's sides by 4 to 7 mm, and the pockets on it rounded with it. The pieces are
   evened since (`even`), so the narrower average no longer bends their edges. The men's shirts and the trousers keep
   3 cm. Below the waist her shirt takes 3 cm too (30 Nov): carried over 1.5 cm there, its wobble came up through a
   worn-out shirt's hip pockets, jagged under their flaps, and through one a dark shard. The two averages are blended
   between the model's 1.00 and 1.10 m (its chest pockets' feet at 1.14 m, its hip pockets' tops at 0.97 m).
8. **Each chest zip is set on its pocket** (`zips_on`), point by point, as a button is (`on_host`): its place on the
   pocket as made and its offset from it, the same on the pocket carried. Carried and evened on its own, the zip took
   another map than its pocket, and on the bust the pocket rose through it by up to 6 mm. It is then held 1 mm over
   the pocket (`zips_over`): at 0.4 mm the copy was clear, but the fit on her bust brought the pocket up through the
   zip in bands.
9. **A woman's flaps are set on their pockets** (`flaps_on`, 30 Nov), point by point, as the zips are. A pocket and
   its flap are each laid out over the thinned main cloth (`lay_out`) and eased off the skin on their own; on her
   shirts the pocket was pushed out alone and came up through its flap, by up to 11 mm on the chest and 3 mm at the
   hips (jagged under the worn-out shirts' hip flaps). The men's flaps held 1.2 mm over and are left as they were.
   The buttons on the flaps are set after, on the flaps as moved.
10. **The main cloth is tucked under a pocket, not only under the nearest piece** (`tuck`, 30 Nov). Under a chest
    pocket's flap the flap is the nearest piece, and the cloth was held under the flap but left up to 1.6 mm over the
    pocket, between the two; on a woman's bust it showed through the pockets' lower edges in a ragged line. The cloth
    now goes TUCK under whichever is lower. On the men's it moved two to four points a shirt. A woman's pocket is also
    held far enough off her skin for the cloth to fit under it (TUCK_SKIN and TUCK, and 0.5 mm): over the bust it sat
    at ε and its thickness, and the cloth, which the fit keeps ε off the skin, stood 1 to 5 mm over it.
11. **Each pocket's foot stands 1.5 mm over the cloth** (`pocket_feet`, after the tuck). A worn-out field or office
    shirt's hip pockets end 5 cm above its hem, where the hem flares out off the hips. Their feet lay flush with the
    cloth, from 0.5 mm under it to 1.2 mm over, and the thinned cloth's triangles cut across them: their bottom edges
    were jagged, on 29 Nov too. The buttoned and concealed shirts' hip pockets stand 12 mm proud and were clean. The
    lowest third of each pocket is now held 1.5 mm over the tucked cloth, at its points and at the middles of its
    edges, the lift spread over 8 mm. The triangles crossing the pockets halved. The pocket's flap and the buttons on
    it move with it (`carried_by`: the lift at the nearest point of the pocket's face). A concealed shirt's slanted flap
    reaches down over the pocket's foot, and on a woman's the lifted foot came up through it by up to 2 mm, jagged along
    the bottom; the flap now holds 2.2 mm over its pocket everywhere. The other shirts' flaps sit at their pockets'
    tops and moved under 0.1 mm. On a woman's shirt the whole pocket is held so, not only its foot, and the cloth's
    own triangles are sampled too (a long one crosses a pocket between its points): round her bust they crossed the
    worn-out shirts' chest pockets by up to 4.5 mm, showing through the concealed one outside its flap, and under the
    bust the cloth hangs straight while the pocket followed her in, so her pocket may rise up to 12 mm there (6 mm on
    the men's). The pockets rose 0.3 to 0.6 mm in the middle; no cloth crosses them now. A chest pocket's zip moves
    with it too: left where it was, her office-out zip broke in two where the pocket rose through it. Held over its
    pocket (`zips_over`), the tape is lifted point by point and the teeth now follow the tape's surface (`carried_by`);
    moved as the average of the four nearest tape points they sank up to 0.7 mm under the coarse tape in a band, a gap
    in the teeth on her office-out shirt. Even so the gap stayed: set on the pocket point by point, the teeth follow its
    every rise, while the tape (5 by 50 in the model, 2 by 13 here) runs straight between its rows. Over the crease
    under her bust the teeth stood 0.7 mm proud and just below sank under the tape. Each tooth (a box: its face and
    back) is now moved along the tape's normal to the teeth's middle height over the tape (`teeth_even`): the worst
    tooth corner is 0.1 mm under the tape on her shirts, none on the men's. The gap was still there in the app, and
    close up it was the pocket: its navy came through the tape across the zip. The tape was held 1 mm over the pocket
    at its own points only, and between its rows it ran 0.23 mm over the pocket's rise. The pocket's triangles are now
    sampled under each of the tape's faces and the tape lifted to clear them too (`tape_clear`): every pocket is 0.94
    mm or more under its tape.

**The chest print is placed again after a copy's neck changes.** The print (GHANA, the crest over POLICE) is set from
the shirt's print frame, measured from the middle of its neck opening (`tools/human/wardrobe/uniforms/import.mjs`).
Walked edge to edge (fix 4), the worn-out shirts' neck now takes in the collar's V (55 points, 30 before), so its
middle came down and the words fell onto the flaps. The import is run again after the copies are packed
(`node tools/human/wardrobe/uniforms/import.mjs ghana-police --no-accessories`).

The app's V at the neck matches the model's own mesh: the collar points sit just above the V's foot, as in the model
(the reference render's lower camera makes the V look deeper).

## 5. How the copies are made

The shirts' and trousers' editor and close levels are the Blender model's own pieces, carried from its mannequin onto
Adam's adult references. `node tools/human/bespoke/copy/copy.mjs [--sex men|women] [--tune] [ids…]` runs it
(Blender in the background, `tools/human/bespoke/copy/`):

1. **The references.** The adult man's and woman's reference bodies are written out with their landmarks and regions
   (`.cache/copy/ref_<sex>.*`).
2. **The registration** (`dump_mq.py`, `reg.py`). The model's mannequin is moved onto each reference: the torso by
   sections, the limbs along their bone chains, then to the closest points, smoothed (`reg_<sex>.npz`).
3. **The carry** (`export_copy.py`). Each garment's pieces are taken from its view layer (Field, Office, Field_Untucked
   and so on) as made, with the subdivision and the solidify off. Each point moves as the registration moved the
   mannequin near it (its 96 nearest points, weighted over 3 cm; a woman's shirt over the bust 24 over 1.5 cm, blended
   into the 3 cm between the model's 1.00 and 1.10 m: section 4, fix 7). Each
   piece's carried move is then made one smooth move (`even`): an affine map for a piece within 8 cm, a quadratic one
   for a longer piece, so a straight edge stays straight. The buckle moves whole (the best rigid fit of its carried
   points). Each button is set on the piece it sits on, at its offset and turn from that piece's nearest triangle
   (`on_host`, after all the pieces are carried), and each chest zip on its pocket the same way, point by point
   (`zips_on`); on a woman's shirt each flap on its pocket too (`flaps_on`). A shirt moves only with the mannequin's torso, the points
   above its crotch (0.815 m). Below it, the registration moves the legs along their own chains, and a worn-out hem
   hanging there moved with the thighs. Between the legs the two thighs moved apart, so the placket's foot was dragged
   27 mm sideways and kinked, and the hem was jagged at the front.
   The field trousers' socks (2 Dec, `sock_ring`, `sock_snug`) are the model's ribbed cuffs, worn over the hem, thinned
   to a tube of 24 columns at the editor level and 16 at the close one. Two rings more take each down into the boot:
   the boots lift Adam 3.4 to 3.9 cm more than the model's mannequin, and the cuffs as made ended above them. Below the hem the sock lies on the
   skin. The live cloth carries it by the leg and holds the hem under it (ADR-0043).
4. **A woman's bust** (`bridge.py`). Her shirt is carried over the bust and then bridged straight down from it, as cloth
   hangs, so the chest pockets stay flat rectangles.
5. **The sleeve ends** (`sleeve.py`). A long sleeve's end is set square at the wrist, round the forearm's axis. Carried,
   the Concealed shirt's cuffs ran past the wrist on the average man and lay inside the forearm.
6. **The ease** (`ease.py`). The cloth is held 5.5 mm off the skin, and each piece on it its thickness more. The push is
   spread over 1.2 cm, so one deep point moves its neighbourhood and leaves no dent.
7. **The flag** is kept whole at its size (7.5 × 5 cm): carried point by point, the arm's stretch made it 8.6 × 3.6 cm.
   It is fitted as one piece where the carry put it, then laid on the copied sleeve as made (not thinned: on the
   thinned one its edges followed the facets) at the gap it had over the model's (its face 1.7 mm up), and held over
   the thinned sleeve where that rises above it. It keeps 300 of the model's 736 triangles a face. Thinned to 60, its flat faces spanned 2 cm
   and the curved sleeve came through them in navy shards.
8. **The budgets.** Each piece is thinned to its share (`EDITOR` in `export_copy.py`; the close level 55 % of it), the
   main cloth to the rest, all times the garment's scale (`scales.json`). The scale holds the editor level just under
   12,000 triangles for a shirt and 10,000 for trousers; `--tune` finds it again. The packer refuses a level over it.
9. **The knees** (`knee_split`). Thinned, a straight trouser leg is left in long strips over the knee, and a bent knee
   comes through between their points (section 4, the knees). The decimate is given a vertex group that weighs the
   band 12 cm either side of the knee at 1 and the rest of the cloth at 0.98, falling off over 3 cm. Blender's collapse
   leaves a point of weight 0 alone, and a few hundredths decide what it takes first, so it thins the band first. The
   thinned cloth is then cut across the leg in rings, every 2 cm at the editor level and 3 cm at the close level, and
   each new point is laid on the piece as made. The knee is the top of the reference's shin regions, carried back to
   the model by the registration (0.505 m on the model). Split edge by edge instead, the new edges ran to the strips'
   far corners and were long again (3,400 points); ringed as the decimate left them, 2,000 points; with the band
   thinned first, 1,200. Thinned with that vertex group, though, Blender's collapse sheared the cloth's UVs along the
   whole leg, and a camo's patches were drawn out in zigzags. So each corner's UV is then taken from the trousers as
   made, where its point lies on them, on the UV island under its face's middle (`uv_from`). The UVs' shear is then
   lower than the plain decimate's: the median stretch across a triangle 1.2 to 1.5 against 1.3 to 1.6.
10. **The pieces laid on the cloth** (`lay_out`). Thinned, the main cloth's flat triangles stand out past the finer
   pieces on it wherever it curves in: under the belly, toward a hem, round a sleeve. There the lower pockets' corners
   and the placket's foot went under the cloth, by up to 18 mm, and showed through it in navy sawteeth. Each piece's
   point that lies over the main cloth as made (not thinned, carried the same way) is now held at least 0.6 mm over the
   thinned cloth. The push is spread over the piece (a button set on it is set after it). Points the model has under its
   cloth stay there: a turn-up's inner layer, a collar's stand.
11. **The pieces thinned along their lines, the cloth tucked under them** (`grid_thin`, `teeth_faces`, `tuck`; section
   4, the straight edges). A piece made as one grid of quads keeps whole rows and columns of it (its ends and the
   line next to each, its folds, the rest evenly), turned as the model's faces are. A zip's teeth keep each tooth's two broad faces. Once every piece
   is laid, each point of the thinned cloth under one is held 1.2 mm under it, no nearer the skin than ε. A zip is
   set on the pocket it lies on and held 1 mm over it (`zips_on`, `zips_over`). The openings are then walked edge to
   edge (`loops_of`).
12. **The UVs** are in metres, each piece on its own island, so the fabric's weave is the same size on every piece. The
   flag's are its graphic laid on a 7.5 cm tile.

The copy is written to `tools/human/bespoke/copies/<id>.<men|women>.json.gz`. The packer (`pack.mjs`) makes the
editor and close levels from it (`src/human/wardrobe/bespoke/copy.ts`). Each piece with a thickness becomes a slab that
deep, each button a round dome where the model's was (20 sides), and the buckle is built on the model's medallion and
frames. The flag
gets its merrowed edge, a black cord round its outline. The near, middle and far levels are made from the recipe's
block.

## 6. The hand edits carried to the other shirts (3 Dec)

Kobina edited the GD shirt by hand in the part editor (`tools/human/bespoke/copies/hand/police-shirt-gd.<line>.json`).
He remade the collar, the placket and the chest pockets with their flaps and zips, and cut the ragged lapel triangles
out of the cloth at the V of the neck. `node tools/human/bespoke/partedit/carry-styles.mjs [--from police-shirt-gd]
[--sex men,women] [--out <dir>] [--again] [targets…]` carries those edits to the other seven shirts on the same line
(the men's from the men's, the women's from the women's). It writes each target's hand file beside its copy, and the
packer lays that hand over the copy as it does for any hand (`withHand`).

The styles' pieces are the model's own pieces from its other view layers, carried onto the same reference. So the
same piece lies within a few millimetres in every style.

- **What is carried, and where.** The collar, the placket and the cloth's cut at the neck go to all seven shirts. The
  pockets, flaps and zips go only to the GD styles (Office, worn out, Office worn out), whose pockets are the same model
  pieces. The Buttoned shirt's pockets (pleated, with pointed crest-button flaps) and the Concealed shirt's (tilted
  flaps) are a different cut and keep their own. The Buttoned shirt had a hand of its own: its collar is replaced by
  GD's, and its other edits stay. The epaulettes, sleeve tabs, flag and cuffs are not carried.
- **A piece laid in.** The hand's piece is laid into the target as made. Each point moves by how far the target's
  copy lies from the source's there: from the nearest point on the source's piece to the nearest on the target's.
  A piece under 15 cm takes one affine map of those moves, so a zip's teeth stay in a row. A longer piece takes the
  moves smoothed. A zip is moved by its pocket.
- **The pieces the hand made** (the right pocket's zip slider and pull, copied from the left's) are laid in by the
  pocket they sit on. The editor makes every piece it copies a slab 0.8 mm deep. The model's slider and pull are
  closed shells with no depth, so their copies are built that way too: the slab's inner shell inside them is never
  seen, and it cost 286 triangles a shirt. With it, the GD Office worn-out's editor level was 12,095 triangles
  (women's 12,045), over its 12,000. The copies keep the editor's role, so they wear the shirt's own cloth, as on GD.
- **The worn-out plackets** run 22 cm (men) and 24 cm (women) further down than GD's. They are not replaced but drawn
  to the hand's: at each height their edges are set where the hand's are and their top cut where the hand's is.
  Below the hand's foot they are left as they were, blended over 5 cm.
- **The buttons.** A button on a carried flap or placket (Office's and Buttoned's crest buttons) is set on the new
  piece where it was on the old one, at its height over it.
- **The cloth at the neck.** Where the hand took cloth away, the target's cloth there goes too: a triangle near the
  removed cloth that stands proud of the source's remaining cloth. Only triangles that reach the cloth's edge through
  other removed triangles are taken, so a triangle alone inside the cloth is left in place and does not become a hole.
  The neck opening is then found again on the open loops.
- **Held over and under**, as the export does (section 5, items 10 and 11):
  - each carried group (a pocket with its flap and zip, the collar, the placket) is held at least 0.6 mm over the
    cloth where the hand's lay over the source's;
  - the flap and zip are held over a raised pocket as high as the hand's were over the hand's pocket;
  - the placket's top is held 1.2 mm under the collar;
  - the cloth is held 1.2 mm under every carried piece, sampled between its points too, no nearer the skin than the
    fit's ε. Just past the collar's edge (within 2 cm) the cloth goes down too, less the further out it is, by up to
    1 cm under the collar.

  The carried collar lies lower and flatter than the one the export tucked the cloth under, and without this the old
  lapel folds stood up through its leaves. The placket laid in from the hand stood through the collar's tip on the
  worn-out Buttoned and the Concealed.
- **Once only.** A hand this script writes is marked `carried`, and the script will not carry over it again (the cloth
  would be cut and tucked twice). To carry again, put the target's own hand back first (git), or pass `--again`.
