# The placed shoes: the drive's models, fitted at the age stops

28 Nov 2026. Kobina asked for this: *"let's now work on the shoes ... making them ourselves will take too much time
now so let's work on fitting them on the age stops we have on the age slider, starting with adults and teens. don't do
anything to the shoe models, just import them and fit them. addd tooling and gizmos for manually editing the fitting
(position, rotation, sizing) and saving. squeeze the toes horizontally together if you need to."* He also noted that,
except for shoes and accessories, the garments we did not make ourselves will be dropped.

The pictures are in `shoes/`:

- `sources.png`: each model as read;
- `measures.png`: what the auto fit reads from each model;
- `fit-30.png` and `fit-14.png`: every shoe on the adult and the teen stop, from the front, the left and the back, and
  three-quarters;
- `stops.png`: each shoe at every stop, from the left.

The numbers are in `fit.json`.

## 1. What was imported

There are 17 models from `/Volumes/Arx 1T/clothing/Shoes` (`tools/human/wardrobe/shoes/sources.json`). Together they
make 26 entries in the library, because the Air Max pack has ten colourways. The last two are the Ghana police
uniform's (`uniforms.md`), as its Blender session made them.

| Model | Kind | Licence |
|---|---|---|
| airmax (10 colourways), canvas-high-tops, pandan-crocs | sneaker, sneaker, clog | as bought; de-brand before release |
| high-heels, spiky-sandals | heel | as bought |
| mary-janes | flat | as bought |
| cebo, leather-shoes | dress | as bought |
| slides, flip-flops | slide, flip-flop | as bought |
| striped-shoe | a pointed stiletto | as bought |
| clogs, sneakers | clog, sneaker | CC-BY-4.0, credited in ATTRIBUTION.md |
| suede-sneaker, skate-shoes | sneaker | CC-BY-4.0; de-brand before release |
| police-combat-boots, police-derby-shoes | boot, dress | CC-BY-4.0, credited in ATTRIBUTION.md |

**The models are not changed.** `import.mjs` does only three things to each model:

- it stands it in the shoe frame: up is +y, the toes point along +z, the back is at z 0, the sole at y 0, in metres.
  The length runs from the heel's middle to the ball's middle (`shoe.ts` `heelBallAxis`), as the foot's frame does, so
  a shoe stands straight on a straight foot;
- it splits the pair, or mirrors a single shoe for the other foot;
- it packs it in `public/data/v1/npc/shoes/<model>/`, as `shoe.json`, `mesh.bin` and its maps.

`import.mjs` also measures each model, in the left shoe's frame: the insole's height along its length, the inside's
width and top, and the inside of its back and of its toe box. It also writes "hide maps": six depth maps of the shoe's
inside, used to find the skin inside the shoe.

**Which way a shoe faces, and which foot it is for** (`frame.mjs`):

- The toes are at the end that is lower and wider. In a pair, the two shoes must agree; if they do not, the one whose
  front is less clearly wider than its back is turned round.
- The left shoe is the one on the left as the pair stands.
- `sources.json` can set it by hand: `toes: -1` turns a model round, `single` says which foot a single shoe is for.
- Each import then reads every packed shoe and warns when one looks wrong:
  - **hand:** which foot its shape is for, from where its toe tip and its waist (the arch) lean;
  - **front:** its front half's width over its back half's (under 1, its toes may be at its back).

28 Nov 2026: Kobina found shoes facing backwards, and turning them round put the left shoe on the right foot. Three
models were wrong, all open or strapped, where the "lower and wider" rule fails because a strap is the highest part:

- **The clogs:** a hand-set `toes: -1` turned them round. With it removed, the pair's two shoes still disagreed, so
  the pair rule above was added.
- **The slides:** their strap is over the forefoot, and the rule took it for the heel. Now `toes: -1`, and the file's
  shoe is a right one (`single: "R"`).
- **The flip-flops:** the same, now `toes: -1`.

Every model now reads as the right foot with its toes at its front. Every fit was made again on the new frames.

The shoes are listed in `shoes/index.json` for the teen and adult bands. The Wardrobe's library adds them to the
garments (`library.ts`, a garment's `placed`).

To pack the shoes again:

```
node tools/human/wardrobe/shoes/import.mjs
```

## 2. The fit

A fit is the left foot's; the right foot wears its mirror. A fit has these parts:

- **size:** the shoe's length over the foot's length;
- **stretch:** across, up and along;
- **place:** where the shoe's back stands from the heel, in foot lengths;
- **turn:** pitch, yaw and roll;
- **the foot's stance:** how far the heel is lifted (the toes are bent back flat) and how far the hips are lifted;
- **squeeze:** how much the toes are pressed together across.

There is one fit for each stop on the age slider: 14, 20, 30, 45, 65 and 85. An age between two stops reads the fit
between them (`shoe.ts` `fitAt`).

`fit.mjs` makes the **auto fit** on each stop's body, as the editor poses that body. The steps:

1. It sizes the shoe so the foot has room at the toes and behind the heel.
2. It pitches the foot to the insole's slope.
3. It lifts the hips until no part of the sole is under the insole.
4. It checks the toe box and the back counter: a foot taller than the toe box makes the shoe taller (at most 1.2×), and
   a heel through the counter moves the shoe back.
5. It squeezes the toes into a narrow toe box. The tips can be up to 35 % narrower, which is what heels and pointed
   shoes do to feet.

A fit made by hand (`auto: false`) is kept when the fits are made again. To redo every fit and redraw the pictures:

```
node tools/human/wardrobe/shoes/fit.mjs
```

Add `--force` to replace the hand-made fits as well.

**How a shoe is drawn on the body.** A worn shoe is drawn as its model, carried by the foot bone, so a pose or a walk
takes it along. The foot is the full rig's (`SHOE_BONES`, 2 Dec 2026): the street rig's is not where the skin's is in
every pose, up to 23 mm to the side in a run, and the skin came through the shoe's side.

A shoe standing more than 6 cm over the ankle's joint (`SHAFT`: the combat boots and the canvas high tops) bends there.
It is drawn on two bones, the foot's and the lower shin's, with the shin's share rising from 2 cm under the joint to
7 cm over it, as the skin's own does. The model file is not changed. Skin deep in the shaft (walls all round it, and
still 3 cm higher) is hidden. Every low shoe stands under 5 cm over the joint and stays rigid.

**A heel eased to the wearer's foot** (2 Dec 2026, `easeAcross`, `EASE`). The fits are made on one body an age, sex 0.5.
A man's foot stands about 4 mm further out in the high heels than that body's, and a woman's about 3 mm further in and
8 % broader, so their skin came over the side in a ragged line, standing too. Where a wearer's foot is more than 6 mm out
of a heel's sides (a closed shoe, its foot pitched 20 degrees or more), its auto fit is moved across (5 mm on the man)
and widened (6 % on the man, 8 % on the woman). The saved fits are not changed, and a fit set by hand is kept as it is.
An edit in the Shoe fit section starts from the eased fit, and the fit it saves is a hand fit at that place.

**The striped heels** (2 Dec 2026). Their scan has two faults the importer now allows for; the model is packed as made.

- It holds thousands of triangles with no area, stretched from wall to wall across the throat. They are not seen, but
  the hide maps took them for an upper and hid the skin there. `hideMaps` now skips them. Ten other models' maps were
  made with such triangles too (the high heels, cebo, crocs and mary janes among them) and have not been imported again.
- Its toe box has no inside drawn, so the inside was taken to end at the throat, and the fit came out too long and too
  low. `sources.json` `measure.toe` gives the toe box's inside as a share of the length (0.93).

Its fits were made again on the new measures (`fit.mjs striped-shoe`): the shoe at its own length, the foot pitched 44
degrees. A heel that stands out of one side only (by more than 3 mm, `EASE.room`, with room at the other side) is moved
across and made no wider. At a steep heel's collar (`steep`: the insole's rise two fifths of the length or more, which
is the striped heels alone; the high heels are under it):

- skin at a height with one side's wall alone is left where it is: it was put out through that wall;
- skin up to 1 cm over the collar's or the throat's edge (behind 60 % along) and out of the wall under it is drawn in;
  at the very back, where it stands past both the side and the back, straight to the collar's middle (`pressRound`);
- a hidden corner whose triangle comes through the edge is taken deeper, from the sides: up to 12 mm, 1 cm at the very
  back, 4 mm at the ball (more dents the foot's side there). The skin round it stays drawn, but for the very back and
  the ball, else the edge is seen through;
- skin is pressed 2 mm in, and skin more than 4 mm over the upper is not hidden (1.5 and 6 mm in the other shoes);
- the triangles reaching within 6 mm of the throat's edge stay drawn (`THROAT_RING`, 28 to 60 % along): a hidden
  triangle's side crosses the throat's curve, and the far wall was seen over it.

The collar's rules stopped at 35 % along until 2 Dec 2026, and skin showed at the collar and the throat at the other
ages and on the bodies between. Measured on the left shoe, standing, at the six ages on sex 0, 0.25, 0.5, 0.75 and 1,
seen from its two sides and its back, all thirty together: the skin in front of the shoe was 717 mm², now 188; the
holes seen through were 419 mm², now 42. The worst body was 183 mm², now 22 (sex 1 at 45, where the ball of the foot
lies 2 to 3 mm over the throat's edge). The other sixteen shoes measure the same. Looked at in the app on thirteen of
the thirty, standing and at a moment of the walk: clean, but for a thin line at the ball on sex 1 at 45.

Each time a pose is drawn:

- the toes are squeezed;
- skin within 8 mm outside the shoe is pressed 1.5 mm into it, and within 15 mm at a closed toe box (the front 45 %: the
  ball of a man's foot came through the skate shoes, the sneakers and the mary janes);
- skin inside the shoe is hidden;
- at the throat of a shoe whose upper covers the instep without a gap (`overInstep`: the skate shoes, cebo, the derby
  shoes, the high tops), a hidden corner whose triangle comes through the throat's edge is taken up to 12 mm deeper.
  The foot's triangles are coarser than the edge, and the skin came through it in a ragged line.

The source of the fits is `tools/human/wardrobe/shoes/fits/<model>.json`. The pack's `fits.json` is a copy of it.

## 3. Editing a fit in the editor

To edit a fit:

1. Put a placed shoe on in the Wardrobe's Outfit, on the Feet row.
2. Open the Garment tab, then Outfit settings. The shoe's section is **Shoe fit**.

The Shoe fit section has these controls:

- **The age stops 14 to 85.** A button sets the body's age to that stop. A dot on a button marks a fit set by hand. A
  fit can be edited only on a stop; between two stops the section says which two it reads between.
- **Move, Turn and Stretch.** These are Clay's transform tools, with Clay's own gizmo (`@clay/editor/gizmo`
  `makeGizmo`; Kobina, 28 Nov 2026: *"the editing gizmos aren't the ones used in clay. pls reuse code. also to ensure
  UX consistency"*). The gizmo stands on the left shoe's back, in the shoe's own axes:
  - Move: red across, green up, blue along the shoe. Any drag is read back as the fit's place along the foot.
  - Turn: the red ring pitches the shoe, the green turns its toes in or out, the blue rolls it, all about its back.
  - Stretch: red its width, green its height, blue its length; the yellow cube its size.

  A drag shows as it goes and is the stop's fit on release. The keys M, R and S are not bound here: M is the window's
  measurements.
- **The fields:**
  - size: size, width, height and length;
  - place: across, up and along, in mm;
  - turn: pitch, yaw and roll;
  - the foot's pitch and lift;
  - toe squeeze.
- **Auto fit:** fits this stop again by the auto fit.
- **As saved:** sets every stop back to its saved fit.
- **Save:** writes every stop. The sandbox server's `POST /__shoefit` writes both the source and the pack's
  `fits.json`.

The edits are not in the editor's undo. **As saved** is their undo until **Save**.

## 4. What to know

- **The body stands posed while a placed shoe is worn.** It stands in the street skeleton's rest pose, arms down,
  lifted onto the soles. Taking the shoes off puts it back in the A pose.
- **The striped shoe is high for a small foot.** It is 193 mm long with a 124 mm heel. The foot's pitch stops at 45°, so
  at 14 the sole is up to 10 mm under the insole (under 1 mm at 30). Its insole is made lower to 0.78 to 0.83 of its height.
- **The Mary Janes are open over the toes as modelled.** The toes show through them, which is not a fault of the fit.
- **Only teens and adults are fitted.** The child, toddler and infant bands are not.
- **Not done yet:**
  - The street and the crowd do not draw the placed shoes. They are the editor's for now.
  - The skin's hide is on the editor's body level only. At a far level the shoe covers that skin.
- **Before release:** the branded models (marked "de-brand before release") need their logos taken off.
- **The three test shoes are off the lists.** The Air Max, the high heels and the MakeHuman oxford were imported as
  garments before the placed shoes. Kobina asked for them gone from the app's lists (*"they look like low pol shoes you
  use for testing (if so hide them for your own use; they should not end up in the app's lists)"*). They stay packed,
  because the street's hero wears the Air Max and checks J and Bespoke 5 use the heels. Their index entries say
  `listed: false` (`tools/human/wardrobe/samples.mjs` `OFF_LIST`), and the editor's library leaves them out.
- **The MakeHuman sneakers are off the lists too** (Kobina, 28 Nov 2026), the last of the test shoes imported as
  garments. They stay packed: the street pack's trainers, the look check and the flat shoe in checks J, K and Bespoke 5
  and 7 use them.
- **The adult's procedural shoes are off the lists too** (Kobina, 28 Nov 2026: *"remove Shoes (adult)"*). The street
  pack still uses them for its leather and flat shoes. The teen's, the child's and the infant's are still listed,
  because the child and infant bands have no placed shoes yet (`tools/human/wardrobe/library.mjs` `FIXTURE_OFF_IDS`).
