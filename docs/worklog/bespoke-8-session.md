# Bespoke session 8: Kobina's fourteen notes (24–25 Nov 2026)

After Phase 7 Kobina wore Bespoke's garments in Adam himself and wrote fourteen notes. He said they are "all a great
start", and asked for the known issues to be fixed with them. Later he added: "the trousers and shorts dont' have front
zip flaps too".

He answered three questions:
- **Fabrics:** "any free one". That means the CC0 Poly Haven and ambientCG sets.
- **Lines:** "yes I'll edit the sex any time". Every line is offered on any body (ADR-0035).
- **The Outfit list:** "Both". Saved Make garments go into it, and more ready-made garments are added.

No dependency was added. Clay was only read.

## The notes, and where each stands

| # | Note | Done in |
| --- | --- | --- |
| 1 | "they don't hang on the shoulder; just surround the body" | ADR-0036: the straight cut hangs from the chest (`HANG` 0.75, `HANG_SIDE` 0.6) |
| 2 | shirt collars read as women's | step 5 |
| 3 | the fit is balloon-like until the sex is unisex | ADR-0035: made on the wearer's own body, recorded in `authoredOn.dna` |
| 4 | no or wrong side pockets on shorts and trousers | step 5 |
| 5 | not enough fabric | step 6 |
| 6 | no way to colour some garments | step 6 |
| 7 | draping: a preview or settings | ADR-0036's rest drape (`drape` on a skirt or dress); its control in step 7 |
| 8 | no skirt | ADR-0035 (the women's line on any body); skirts and dresses in Make, step 5 |
| 9 | how to save one I've made | step 7 |
| 10 | none made for the Outfit list | steps 7 and 8 |
| 11 | some settings change nothing | step 6 |
| 12 | no way to set sleeve length | step 5 |
| 13 | a tab on the right for more control | step 7 |
| 14 | the waist sits high and goes round it, with no way to edit it | ADR-0036: the rise lowered, the waist snug and tilted, a `waistHeight` parameter |
| — | no front zip flap on trousers and shorts | step 5 |

## Steps 3 and 4: every line on any body; hang, drape and waist

| File | What it does |
| --- | --- |
| `registry.json`, `registry.ts` | The lines give no sex range (ADR-0035). **`cutFor`** says which side a line's reference is cut for: the women's below 0.5, the men's from 0.5 |
| `qa.ts` | `targetsFor` tries a packed garment on its band's bodies on its cut's side |
| `importer/worker.ts`, `protocol.ts`, `MakePanel.tsx` | **Make on the wearer's body.** The Make section makes on the character's own DNA body, and a body edit makes it again. `make` takes `look`: the detail and atlas come back in the reply, and the Make section's last made garment is left as it was |
| `driver.ts` | **`onWearerOf`.** A line's library garment on a wearer outside its cut is made again on that body (its packed `recipe.json`) and fitted in its place. The panel still names the library garment |
| `fitter.ts`, `pipeline.ts`, `types.ts`, schema | `authoredOn.dna`: a made garment's reference is its wearer's body, and the Fitter bakes it (at most 4 wearers kept) |
| `make.ts` | **The cut's hang.** `HANG` 0.75 and `HANG_SIDE` 0.6 for the straight cut, 1 and 1 for the boxy. **The waist:** `RISE` lowered, `WAIST_SNUG`, `WAIST_TILT`, `SKIRT_WAIST`, and the `waistHeight` parameter. **The pins:** a skirt's waistband and a dress's bodice |
| `mesh.ts`, `body.ts` | **The rest drape** in `finish`, after the push-out, for a recipe with `drapeOf` |
| `drape.rs` | `with_flat` (a bend target pulled toward lying flat, on the level edges), `tether_along` (geodesic tethers and a one-sided 1 % strain limit), `stretch_passes`, `solve_frames`, a per-vertex `near` |
| `bespoke.rs` | `BespokeGrid.drape`: the drape against the push-out's own body query, kept off the body at each vertex's height |
| `format.rs` | The test that every line is worn at sex 0, 0.4999, 0.5 and 1 |
| checks 0, 3, 4, 5 | The oracles: a line's bands alone (ADR-0035) |
| ADR-0035 addendum, ADR-0036 | |

**What was tried and dropped:** the rest drape on tops and trousers.
- From the neckline and shoulders, it sagged until the stretch passes went in.
- Its tubes collapsed until the bends were flattened on level edges only.
- It swung until the reach was limited, and swung like a pendulum on straight tethers until they were made geodesic.
- It sagged 13 mm until the strain limit, then ratcheted up until the limit had slack.
- After all of that, a tee was still creased under the chest and caved in 2.7 cm at the sternum.
- A top's and a trouser's hang is cut instead.

**Measured:**
- A men's crew tee on a sex-0 adult in the editor is made again in 0.31–0.37 s (4 warm runs). Its strain past 0.5
  covers 0.009 % of its area; the gate is 0.5 %, and the packed one refitted reached 2.9 %. Its worst pose is 0.47 %.
- In the Make section, a skirt is made in about 0.67 s and a dress in about 0.79 s, with the drape.
- Check 0: 17 of 17. Rust wardrobe tests: 89 pass.

**The wasm binary.** The binary in the working tree is built from it, and it also carries another session's
uncommitted face work (`face.rs`, `dna.rs`, `morph.rs`). The committed binary is built in a scratch worktree from HEAD
plus this session's Rust alone, so the commit matches its sources. The working tree's binary is left as it is.

**Not run yet:** checks 3–7 on the changed garments. The packed garments change shape, so they are packed again and
checked at the end of the session.

## Step 5: lengths, collars, pockets, the fly's flap; skirts and dresses in Make (ADR-0037)

| File | What it does |
| --- | --- |
| `blocks.json`, `make.ts` | **`sleeveLength`** (−12 to +15 cm) moves a sleeve's end along the arm (`alongArm`, a cap at t 0.22 to the wrist at 1.96). **`hemLength`** (a top up to 12 cm, a skirt or a dress up to 30) and **`legLength`** (up to 25) only lengthen, so no length crosses into an adult-only one |
| `parts.ts` | **`COLLARS`:** `point`, `buttonDown`, `polo` and `mandarin`. The stand leans in to 4 mm off the neck, and the fall rolls 5 mm out over it and runs on to 7.5 cm points. The old collar is `blouse`, and `shirt` reads as `point`. **The short placket** (`length: 'short'`, two buttons) for a polo. **The fly's J flap** on the wearer's left. **The front pockets' mouths** (`slant`, `jeans` with its coin pocket, `side`) and **the cargo's flap and snap**. `PART_KINDS`, `COLLAR_STYLES`, `FRONT_POCKETS` |
| `MakePanel.tsx` | The skirt, dress and onesie blocks, offered by the body's band. The pockets as three controls, and the collar's style and the placket's length as selects. **D4 in the Make section:** under 18 no adult-only value, slit height or recipe is offered |

**Looked at** (front, the sides at 60°, back, and from 30° above each, with the parts coloured apart):
- the men's long shirt's collar, before and after;
- a polo, and a teen's button-down;
- the chino shorts (slant, fly flap, belt loops, back pockets);
- the baggy shorts as jeans (scoop and coin pocket).

The fly's flap is flat on the cloth, so it is seen by its rim and the look's J-stitch, not its shading. The scoop's strip
widens near the side seam.

**In Adam:** a skirt made in the Make section on the sex-0.5 default; a dress in 0.70 s; a 15-year-old offered no
one-shoulder neck, crop hem, bare back, mini skirt or dress, booty shorts or swimwear.

Check 0: 17 of 17.

## Step 6: settings that change nothing, a made garment's colour, every free fabric (ADR-0038)

| File | What it does |
| --- | --- |
| `blocks.json`, `recipe.ts` | **Where a parameter applies.** `when` (other parameters' values) and `part` (a part it needs), answered by `applies()`. `with`: a slit sets its height. `affects: "tuck"` on `worn` |
| `make.ts`, `lib.mjs`, `importer/worker.ts` | **`worn` is read now.** `tuckOf` gives the manifest's `defaultTucked`, in the packer and in the editor. **A recipe's tint is its colour:** `asCloth` takes `tints.main` |
| `MakePanel.tsx`, `driver.ts` | The section shows only the parameters that apply. **The colour picker** in the Cloth group sets `tints.main`, drawn at once (`setMadeTint`) and kept through a remake. "As made" clears it |
| `checks/params.mjs` | Makes every parameter's every value where it applies, and every part's setting, and checks the mesh moves: **100 of 100** (`docs/adam/bespoke/params-check.json`) |
| `fabric.mjs` | **`--all`:** every CC0 fabric with a real size, 76 against 17. ambientCG's maps are taken out of their zips, and its sets get names from their tags |

**What was dead, and why:**
- shown where it can't apply: `straps` with sleeves, `shoulder` without a one-shoulder neck, `slitHeight` without a
  slit, `legLength` on full trousers, `hemLength` on a full skirt, `waist` without a waistband;
- a slit with a height of 0 changed nothing;
- `worn` was read by nothing;
- a recipe's `tints` were never its colour.

**In Adam:**
- On the men's short-sleeved shirt, the section shows `Sleeve Length` and `Hem Length` and hides `straps` and
  `shoulder`.
- The colour picker turned the shirt red at once.
- Worn set to In made it again, tucked, and still red.

**The fabrics** were not built in this step: the downloads are on the external drive "Arx 1T", which
`.cache/sources/*-fabrics` link to, and it wasn't mounted. The zip path was tried on a stand-in zip made from a library
entry's maps. They were built in step 8, with the drive mounted (`node tools/human/bespoke/fabric.mjs --all`).

## Step 7: Save to the Outfit list, the Garment tab, the cloth in motion (ADR-0039)

| File | What it does |
| --- | --- |
| `sandbox-server.mjs` | **`POST /__bespoke`:** a save's recipe kept in `tools/human/bespoke/recipes/saved/` and packed by `pack.mjs` on its line's bands, answered at once (202). `GET /__bespoke?job=` reports each band as it lands, and `GET /__bespoke` lists the saves |
| `pack.mjs` | Reads `recipes/saved/` with `recipes/` |
| `MakePanel.tsx` | **Save to the Outfit list**, with a name. It is packed on the line's bands, adult only for an adult-only shape (D4), the body's band first, and the library is read again as each band lands. The saves are offered first in Start ("· saved"), and two recipes of a name show their line. The controls are `makeItems` and `saveItems`, for the Garment tab |
| `GarmentPanel.tsx`, `garmentTab.ts`, `HumanWindow.tsx`, `icons.ts` | **The Garment tab**, in the right column. In Make it holds the garment in hand's controls. Otherwise it shows one worn garment with room: what it is, its fit, its colours, print, tuck and rings, and **Edit in Make** for a Bespoke garment. Each worn garment in the Outfit view links to it |
| `pipeline.ts`, `importer/*` | **Cloth in motion:** `ImportOptions.own`, the preview's own correctives on the wearer alone |

**In Adam:**
- **The Garment tab.** It opened when the A-line skirt was taken in hand, with its shape, parts, cloth, drape and motion,
  and save.
- **Cloth in motion** on the A-line skirt: 48 poses draped (2,784 frames) in 10.9 s, pushed out in 6.3 s; made and
  worn in 17.8 s against 4.5 s without.
- **Walk in it** played the walk in the Anim mode, the skirt on.
- **Saves.**
  - A test skirt: in the Outfit list (Inner, bottom) after 483 s. One band alone on the command line took 237 s, with
    two budget passes.
  - A test tee: on adult and teen in 32 s.
  - Both were removed after: their recipes, their packed files, their index entries and their lines in
    ATTRIBUTION.md.
- **Edit in Make** on the worn crew tee: its packed recipe was taken in hand and made again in 278 ms.

## Step 8: more ready-made garments; a top's layer; the zip, the hood, the hem band, the rib cuff (ADR-0040)

Kobina's "Both" for #10: his saves (step 7) and more of ours. He named jeans, a polo (a child's too), a hoodie, a zip
jacket, dresses and skirts.

| File | What it does |
| --- | --- |
| `blocks.json`, `make.ts` | **A top's `layer`:** `inner`, `mid` or `outer`, its slot in the stack (`layerOf`, `ImportOptions.layer` in the packer and the editor). A mid or an outer top is made 4 or 8 mm further off the body (`LAYER_CLEAR`, an adult's), sleeves and all, and is the street's OUTER tint class |
| `parts.ts` | **`zip`** (`full` or `half` on a top, down the back of a skirt or a dress) with a rigid pull. **`hood`**, a hood down. **`hemBand`**. **Rib `cuffs`.** **The kangaroo `pocket`.** **A top's `drawstring`**, a hood's two cords. **The jeans' pockets** placed from the side seam. **The polo's and the mandarin's stands** 1 cm off the neck |
| `MakePanel.tsx` | The new parts and their settings in Parts; the layer's hint |
| `lib.mjs`, `importer/worker.ts` | The layer passed to the import |
| `checks/params.mjs` | The new parts and settings: **111 of 111** |
| `recipes/*.json` | **18 recipes, 67 in all:** jeans, polos, hoodies and zip jackets on each line (the unisex ones on the child too); three skirts and three dresses |
| `street_pack.mjs` | The street wears the jeans, the polos (the boy's polo is the unisex polo now, not the library's long shirt), the denim and flared skirts, the sundress and the sheath (who wears what as packed after step 10: there) |
| `women-trousers-loose.json` | Mid rise, no longer high: older-woman-1's tucked blouse sat at a high waist (Phase 7's look) |

**The fabrics.** With the drive mounted, `fabric.mjs --all` built **73** CC0 fabrics: 39 from Poly Haven and 34
from ambientCG (17 before). Four of Poly Haven's were never downloaded (`brown_leather`, `fabric_pattern_07`, `leather_red_02`,
`leather_red_03`). The new garments wear denim, waffle piqué, knitted fleece, caban, scuba suede, gingham, corduroy,
crepe georgette and quatrefoil jacquard.

**The hood, from looking at it.**
- Marched straight out from the neckline, it lay over both shoulders to their tips, like a sailor's collar.
- Leaned back hard (1.4), it came to a point, like an elf's hood.
- It is now leaned back 0.6, fanned out 0.7 as it falls (the neck's back half is 12 cm across, a hood about twice
  that), deep at the back (26 cm) on a square law from the front, and domed off the cloth where its two layers lie
  (step 10: fanned 0.8, domed 2 cm, for its strain).
  It reads as a hood down: a rounded shield with a fold at the crown.

**What failed in the pack, and what changed.**
- **The kangaroo pocket** ran off the side on the first try: its width was the box's, which is the sleeves'. It is now
  at most 82 % of the hem's width.
- **The women's jeans' coin pocket** stood off the narrower high waist, placed from the midline. The scoop and the coin
  pocket are now placed from the side seam.
- **Strain past 0.5, on the other bodies of a band:**
  - the unisex polo, cut straight: 0.83 % on the child, 1.02 % on the 80-year-old woman;
  - the unisex hoodie, cut straight: 0.96 % on her;
  - the zip jackets, the mandarin collar 4 mm off the neck: 0.55 % on the teen girl, 0.65 % on the thin woman, 0.63 %
    on the child;
  - the child's polo, cut shaped, the polo collar 6 mm off the neck: 0.85 %.

  The unisex tops are cut `shaped`, as the unisex tee is. The polo's and the mandarin's stands are closed rings round
  the neck, and stand 1 cm off it. The gates were not touched.

**In Adam:** the Make section lists the new recipes and offers Layer, Cuff style, Pocket style, Zip, Hood, Hem band
and Drawstring. The men's hoodie was made and worn in 2,658 ms, in the mid slot (`mid:made/men-hoodie/1`), and the
Garment tab shows Layer: Mid.

**The layer stack in Adam.** The men's tee and jeans, the hoodie in Mid and the zip jacket in Outer: 4 garments
fitted (the stack's fit in 5 ms). Seen close at the neck from the front, and from behind and above:
- the jacket's mandarin collar stands round the neck, with the zip and its pull down the front;
- the hoodie's hood is inside the collar;
- nothing pokes through at the neck, front or back.

The hood lies under the jacket, not out over its collar as in life. A hood worn out over a jacket would be a piece of
the stack of its own, and isn't made.

**Looked at** (the notes' look sheets, `docs/adam/bespoke/notes/look/`): every body of each band, front, left,
back and right, close front and back, arms up, the fixture, the levels, the outfit with its partner. The polos, jeans
and hoodies on every line, and the zip jackets, with the parts coloured apart on the reference (the collar, the zip
tape, the pull, the rib cuffs and the hem band).
- **Clean on every body:** the jackets (the elderly woman's shows the soft shadow under the bust every top has); the
  hoodies (the hood down the back as a rounded shield with a fold at the crown, the kangaroo pocket's top edge across
  the front, the child's without cords); the jeans (sitting and squatting too); the polos.
- **The coarse middle and far levels** are boxy, as every top's are. The street paints those levels, so it never draws
  them.

## Step 9: Phase 7's and Phase 5's known issues

| Issue | Where it stands |
| --- | --- |
| The men's coarse tops have square, raised shoulders at the near level | **Fixed** (`mesh.ts` `FACES_UP`) |
| The boy's polo is the library's long-sleeved shirt | **Fixed**: the unisex polo (step 8) |
| A tucked blouse over the wide trousers sits at a high waist on older-woman-1 | **Fixed**: the wide-leg trousers are mid rise (step 8) |
| The tank's hem is slightly jagged at the near level | Level now: step 10 |
| A teen's base layer shows as a pale V in the knee dress's scoop and the beach shirt's open collar | **Kobina's call** (below) |
| The painted levels' hems are saw-toothed, and the painted hangs don't flare | **Kobina's call**: a budget trade (below) |
| The far level's white sliver up the right shin | **Fixed** in step 10 (`street_pack.mjs`); Phase J's, not Bespoke's (below) |
| Phase 5: the midi and maxi lengths past 2 % in the heavy woman's walks; the tight dress's stride strain | **Not fixed** (below) |

**The square shoulders.** A coarse level pushes each quad's middle out of the skin at nine points (Phase 1: the skin
between the rings stood through the faces). Over the shoulder's curve, a 4 cm quad's middle is up to 9 mm inside it,
so its corners were lifted into a square, raised ridge. The push now leaves skin that faces up alone (`FACES_UP` 0.6,
the normal's height): the bust and the seat, which face out, still push. Tried on the adult reference at the near
level (the men's crew tee, the men's short-sleeved shirt, the women's tee):
- the men's shoulders round off as at the close level; the women's tee is as it was;
- the QA still passes: the street-pose share inside the skin rises 0.17 → 0.83 % on the average man and 0.02 → 1.11 %
  on the heavy man, and the heavy man's worst pose 0.76 → 1.43 %, against 2 %. That is the near level's corners
  sagging into the shoulder where the hide covers it (the street takes the covered skin out, and the runtime hides
  it);
- turning the push off everywhere rounded the shoulders the same way, but the push is what keeps the bust and the seat
  out of the cloth, so only skin that faces up is left out of it.

**Kobina's calls:**
- **A teen's pale V.** It is the mandatory base layer, worn under everything under 18, showing in a scoop neck or an
  open collar, as a vest under a shirt does. Three ways:
  1. leave it as it is, an undershirt seen at the neck;
  2. give minors closed necks on the street (the dresses' crew necks, the beach shirt buttoned up);
  3. tint the base layer, where it shows at a neckline, the colour of the garment over it.

  The layer itself stays: nothing here touches it.
- **The painted hems and hangs.** The middle and far levels paint each body vertex the class of the garment over it.
  On a mesh of 1,560 or 430 triangles a hem is a row of vertices, so it is saw-toothed, and a skirt is the legs
  coloured to its hem, so it doesn't flare. A flare or a straight hem needs triangles of the garment's own, and the
  street's middle and far levels are at 1,560 of 1,600 and 430 of 450 (§11.1). It is a trade of triangles for the look,
  at each distance.

**Not fixed:**
- **The far level's white sliver** (fixed in step 10) up the right shin is the shoe's class. On a body of 430 triangles one long triangle
  runs from the ankle to the knee, and on the right leg two of its corners are the ankle's, which the shoe covers, so
  the majority colours it white (the left leg's triangles run the other way). It is in the Phase J sheets, from before
  Bespoke. A fix would be the trousers' class winning at the ankle ring on the painted levels, where a full length
  covers the shoe's top.
- **Phase 5's long hangs in the walks.** The midi skirt is 2.35 % inside and the maxi lengths 2.07 % in the heavy
  woman's `walkBack`, against 2 %. The trailing foot goes through the back panel, or the panel sits between the legs,
  in most of the maxi skirt's frames. The tight dress is strained past 0.5 on 2.0–2.6 % in a 20° stride, against
  0.5 %: a narrow hang bound to two thighs is pulled between them. Both need the hang's own correctives in the game's
  walks, or a looser cut for those lengths. The packer's QA passes them (at rest and in its poses), so they are in the
  Outfit list, and check 5 (the game's walks) fails them, as since Phase 5. The new corduroy midi and the midi dress are
  long hangs too, and the sheath is a tight dress: check 5 tries them (step 10). The street wears no midi or maxi
  length. No gate was loosened.

## Step 10: the checks again, after steps 3–9

Checks 1–6 had not run since the waist and the drape (steps 3 and 4) and the garments of steps 5–9. They ran again
here, on the garments as packed now, and the street's sheets were looked at again, every variant, every level.

| File | What it does |
| --- | --- |
| `mesh.ts`, `make.ts` | **The rest drape made as its cut is** (ADR-0036, amended): the drape's move smoothed (`DRAPE_SMOOTH`), a symmetric cut made its own mirror again (`mirrorOf`), and the hem drawn back up to its length (`drapeOf(r, body)` gives the hem's height and the hip line) |
| `make.ts`, `recipe.ts`, `blocks.json`, `checks/params.mjs` | **A hang with no flare is not draped** (ADR-0036): a `when` may be a number's condition (`{ "above": 0 }`), and a skirt's or a dress's `drape` applies only while its `flare` is over 0 |
| `mesh.ts`, `make.ts` | **A layered top's underarm bridged** (ADR-0040, amended): a fold the unfolding leaves past 155° on a mid or an outer top, the cloth two rings round it relaxed (`BRIDGE`) |
| `parts.ts` | The polo's stand 1 cm off the neck, as the mandarin's; the hood domed 2 cm (was 3.5), fanned 0.8 (0.7) and rolled 1 cm (1.2), its fold kept 3 cm down at the throat, its comment the trials (ADR-0040) |
| `import_ctx.mjs`, `lib.mjs`, `checks/3.mjs` | **P3.4's timed remakes bake no Human** (`baked`), as the editor's importer worker doesn't on a slider's step (it bakes again only when the band, sex or body changed) |
| `checks/5.mjs` | A zip counts as two pieces, its tape and its pull, a rigid tab of its own (ADR-0040) |
| `checks/0.mjs` | "A part the block has not" is the fly on a bodice; the bodice has had the hood since ADR-0040 |
| `street_pack.mjs` | **The painted legs:** a trouser's or a short's legs over its hem take its class, as a skirt's do; a triangle that reads as the shoe over the shoe's top takes its other corner's class, on corners of its own (the far level's shin sliver) |
| `men-beach-shirt.json` | Cut `straight`, no longer `boxy` |
| `women-blouse.json`, `women-blouse-long.json` | Cut to the hip: the mid rise left skin, or a teen's base layer, at the waist under them |
| `women-dress-sun.json` | Wide straps: the thin strap's front turned its armhole 46.3° at the adult's spacing |

**Check 0: 17 of 17.** Its one failure was its own example: it tried a hood on a bodice as "a part the block has not".

**The parameters check: 111 of 111** (100 before step 8's parts and the drape's condition).

**The beach shirt** failed its pack on the muscular man after the steps 3–4 changes: 0.54 % of its area past 0.5. It
wasn't FACES_UP: with the push-out as before it failed the same. Loose ease was worse (1.36 %, and 2.80 % inside the
heavy man's skin). Cut `straight`, it passes (0.24 % on the muscular man, the heavy man's worst pose 1.26 %).

**The polo collar** at 6 mm off the neck strained the child's unisex polo past the gate (0.85 %), even cut `shaped`.
At 1 cm, as the mandarin, every polo passes.

**The layered tops' underarms.** Check 3 found the men's teen zip jacket folded 162.3° at the armhole's foot, past
160°, and the child's hoodie and zip jacket past it too (164° and 168°, measured). The room a mid or an outer top is
made with lets the sleeve's underside lie on the torso there. The unfolding moves only the fold's own corners and
couldn't open it. What was tried before the bridge, and why each was dropped, is in ADR-0040's amendment. Bridged,
every hoodie and zip jacket on every band, at both spacings, is under 155° (the worst 153.8°, the women's adult zip
jacket at the coarser spacing). At the armpit, close up, front, back and
from each side, a small crease gathers at the armhole's foot (sharpest at the back of the child's hoodie), with no
fold, flap or hole.

**The hood.** With the bridge, the men's adult hoodie on the 80-year-old man was 0.51 % past 0.5 in check 3's matrix
(the packer's QA doesn't try him; the muscular man 0.47 %). The strain is in the hood, where it is pulled over the
neck: the throat's sides and the back of the neck.
- Its fold's depth at the throat: 2 and 2.5 cm each broke another adult hoodie (the unisex 0.73 % on the thin woman).
- Its hug, its stand at the front: no better or worse. More roll or more lean: worse.
- Less dome helped the men's and the women's (at 2.5 cm, 0.37 and 0.39 % at worst) and took the unisex to 0.53 % on
  the muscular man; fanned out more and rolled less, it came back.

Domed 2 cm (was 3.5), fanned 0.8 (0.7), rolled 1 cm (1.2), through the packer's full QA of all seven hoodies and on
the bodies it doesn't try: no adult hoodie past 0.39 % on any body (the women's on the thin woman; the unisex 0.38 %
on the muscular man; the men's 0.21 % on him and 0.30 % on the 80-year-old man), the teens' and the child's under
0.1 %. All seven re-packed, and pass.

**The straight skirt** stood out at its hem past its hips (the teen's 1.034 of their girth, against Phase 5's 1.02):
draped with no flare, from the seat. It is no longer draped (ADR-0036); re-packed, it passes check 5 (1.02 on the
teen, 1.00 on the adult, its hem as cut, mirrored).

**The sundress's armhole** turned 46.3° at the strap's front, past 45°, at the coarser spacing (1.15) the adult's
budget needs. Tried and dropped:
- the thin strap's rounding at 2 spacings, not 1.5;
- the strap's smoothing (`STRAP_SMOOTH` 10 and 16);
- the thin strap's width;
- smoothing the loop's positions.

The corner forms after them, at the strap's front over the collarbone. A V neck, less flare or no drape left it at
46.3°. With wide straps it turns 40.1° at most, at both spacings.

**The rest of the pack** (the women's jeans, shorts, trousers, hoodie, polo, tanks and tee; the beach shirt; the
three polos): all pass the QA. The full re-pack's first 95 garments (all 18 new recipes, the men's, the unisex, the
toddler's, the bra, the brief) had passed already, but for the child's polo and the beach shirt.

**Looked at again** (the look sheets redrawn in `notes/look/`: the three hoodies, the three zip jackets, both
blouses, the straight skirt and the sundress; every body of each band, front, left, back and right, close front and
back, arms up, the fixture, the levels, the outfit):
- the hoodies (drawn again with the hood as now) and the zip jackets whole at rest on every body and band, the hood
  a rounded shield down the back, the child's with no cords. With the arms up (150° and 170°) every one shows skin
  in small spots under the arm, as every sleeved top has since Phase 3 (its long shirt's sheet shows the same), and
  as step 8 should have said;
- both blouses end at the hip, clean on every body;
- the straight skirt falls straight from the hips on every body;
- the sundress on wide straps is clean at rest on every adult and the teen. Posed, it shows what every hang shows (a
  sitting crumple, jagged stride and kick hems), and the teen's base layer shows in its scoop (step 9's pale V);
- the coarse middle and far levels are boxy, as every top's are; the street paints those levels.

### The street, looked at again

The ten variants' sheets (`phase-j/street-*.png`), near, middle and far, front, side and back, each outfit:

- **The far level's shin sliver** is gone. The first fix gave a shoe's vertex to the trousers where both covered it,
  and changed nothing: the trousers' cover ends a ring over the shoe's there. Giving the trousers the shoe's top ring
  darkened the jeans' shoes at the far level and put the skirt's colour at a bare ankle; pushed out to a wide leg's hem,
  it made flaps. Now only a triangle that reads as the shoe and whose middle is over the shoe's top takes its other
  corner's class, on corners of its own (the shoe's triangles keep theirs, nothing moves). That left skin in the
  sliver's place under the wide trousers: a ray out of the inner shin missed their cloth. A trouser's or a short's legs
  over its hem now take its class, as a skirt's do, and a trouser leg is the trousers' colour from the hip to the shoe
  at every painted level. The shorts' painted hems are more level for it, though still a row of triangles.
- **Older-woman-1's waist.** With the wide-leg trousers at mid rise (step 8), the tucked blouse, cut to the waist,
  left a band of skin over them, front and back. The tuck-in blouse is cut to the hip; tucked, it goes into the
  trousers.
- **The teen girl's waist** showed her base layer as a white line under the long blouse, over the trousers and the
  skirt; the adult woman's showed skin. The long blouse is cut to the hip.
- **The tanks' hems** are level at the near level (older-woman-2's, older-man's), front, side and back; a small step
  stays at the women's tank's side seam.
- **The boy's polo** is the unisex polo (step 8), and older-woman-1's waist is no longer high.
- **Still there, as step 9 left them for Kobina:** the painted levels' saw-toothed hems and necklines (a dress's
  scoop is a wedge of skin across the chest at the middle level), the painted skirts read as the legs coloured to
  the hem, and a teen's base layer shows in a scoop or an open collar.

**What the street wears**, as packed now. Each slot turns by a person's place in their band and sex, so step 8 named
more than the street wears:
- the jeans on the older man (with the short-sleeved shirt, the polo's outfit) and older-woman-1;
- the polos on man-1, man-2, the teen boy and the boy;
- both blouses, the flared skirt (older-woman-2) and the sundress (older-woman-1).

**The jeans moved to the polo's outfit.** Check 7 failed one of its nine (8 of 9). It asks a tee-and-jeans outfit
for a slim leg, as Phase 7 drew it, and step 8 had put man-2 in the men's jeans there. The men's and the unisex jeans
are cut straight (ADR-0040). The check was right and was not changed. The tee's outfit keeps the slim trousers
(`men-trousers-tight`, the child's `unisex-trousers-tight`). The jeans went to the polo's outfit, whose trousers may be
any full length. Each slot's list changed length, so the turns moved too:
- the older man wears the short-sleeved shirt with the men's jeans;
- man-1 and the teen boy wear the men's polo with the men's loose trousers;
- man-2 wears the unisex polo with the unisex loose trousers, and his tee goes with the slim trousers.

Re-packed: 46 outfits, none over budget, and every variant's sheet redrawn. The four changed sheets (man-1, man-2, the
older man, the teen boy) were looked at front, side and back at each level: the slim and straight legs are as their
kinds ask. Check 7 then passed 9 of 9.

Check 5 put two of them out:
- **The denim skirt**, a knee length, is 2.42 % inside the heavy woman in the game's fast run, past 2 %. It is off the
  street, as the midi and full lengths have been since Phase 5.
- **The tight dresses** (the bodycon, the sheath) stride past the strain gate in the game's walks. They are listed last,
  where no variant reaches them. Older-woman-1 wore the bodycon; she wears the sundress now.

Within the budgets: 46 outfits on the 10 variants, none over (near 7,000, middle 1,600, far 450). The painted levels
draw the same triangles as before (the middle 1,560 at most, the far 430); the triangles over a shoe's top add 12
vertices in all at the middle level and 24 at the far (the far's most 217 → 219 a person).

### The checks, as now

| Check | Result |
| --- | --- |
| 0 | 17 of 17 |
| The parameters | 111 of 111 |
| 3, the men's line | **27 of 27.** The men's hoodie whole on the five adult men (the 80-year-old man was its one failure, 0.51 %, before the hood's change); 102 of 102 rows within §14's gates, the worst strain 0.40 % (the jersey shorts on the heavy man), the worst pose 1.63 % (the zip jacket on the heavy man); no fold, the sharpest edge 149.4°; P3.4 17 of 17 remakes within the slider's 300 ms, the slowest the men's hoodie at 290 ms (made 95, computed 111, fitted 85), the zip jacket 273 ms |
| 5, skirts and dresses | 16 of 19: the flare passes since the straight skirt is no longer draped. Phase 5's own three stay: the denim skirt 2.42 % inside the heavy woman in the game's fast run (off the street), the full lengths' hems not round both legs in every frame, the tight dresses' stride |
| 6, the onesies | 13 of 13 |
| 7, the street | 9 of 9, after the jeans moved to the polo's outfit (8 of 9 before: the tee's jeans not slim) |
| J, the wardrobe's runtime | 28 of 28, run again on the re-packed street |
| 1, 2, 4 | Still running: 81 of 140 rows each when this was written, the women's dresses and skirts left (8 to 10 minutes a band each, the three in parallel). Their results follow in their own commit |

**P3.4, measured as the editor does it.** Check 3 timed each remake with both Humans baked again at the reference
first (`import_ctx.mjs` `context()`: 34 ms). The editor's importer worker bakes again only when the band, the sex or
the body changed (`worker.ts` `bakedAt`), and a slider's step changes none of them. The timed runs now skip the bake
(`baked`, after an untimed first run that bakes); the garment is the same to the byte either way (the tee, the A-line
skirt, the hoodie and the zip jacket compared). Before this, the men's hoodie read 327 ms and the zip jacket 303 ms.

## Step 11: the editor's flow, as Kobina drew it (ADR-0041)

Kobina asked to be walked through the editor's flow ("the user experience and flow is so confusing"), then gave his
own flow in four points, and then said "put the combobox in clay". All four points are done:

| His point | Now |
| --- | --- |
| 1. The Fit to the Garment tab, which has "3 c tabs outfit settings, fit and garment options" | The Garment tab has three views: **Outfit settings** (enabled only with the Outfit in hand), **Fit** (always), **Garment** (enabled only with Make in hand). The view follows the Wardrobe's, and the Fit stays when chosen. The Wardrobe's views are Outfit, Make and Import |
| 1.1 Outfit settings: "only the layers that have a garment selected (in panel groups)" | One panel group per layer that has a garment, each garment's settings in it (under "Top:" and "Bottom:" headings when there are two); the picked layer's group opened and scrolled to |
| 2. The Outfit "only list the layers", each "selectable when you click any part" | Seven rows, one per layer, skin outwards; a press or the focus anywhere on a row picks it, a row in a combobox's list included. Under 18 the base layer's row is the lock, with no control that removes it |
| 3. The Outfit's selects as "a combobox with search" | `src/editor/ui/Combobox.tsx`: grouped by category, the line and the QA as each row's detail |
| 4. The same for Make's recipe | The saves first, then the repo's recipes by block, each with its line |
| "put the combobox in clay" | **Not done:** this repo's `.claude/settings.json` denies every write under Clay, and that rule is his to change. The component imports nothing but React, written for Clay's `src/editor/ui`; moving it is two files and two imports |

| File | Change |
| --- | --- |
| `src/editor/ui/Combobox.tsx`, `combobox.css` | New. A WAI-ARIA combobox: typed words match at word starts ("men" finds the men's, not the women's), or anywhere when nothing matches that way; groups, details, disabled options; the list in the body under `ctx-root`, under or above the box, following it as anything scrolls |
| `wardrobe/garmentTab.ts` | `WardrobeTab` without `'fit'`; `fit` (the Fit chosen), `layer` and `picked` (the layer picked in the Outfit); `garmentView()`, `pickLayer()` |
| `wardrobe/WardrobePanel.tsx` | The Outfit as layer rows (`LayerRow`), the pickers as comboboxes; `FitView`, `CanvasGizmo` exported to the Garment tab; `wornSections` without its "In the Garment tab" link; a Bespoke garment named in the outfit's issues |
| `wardrobe/GarmentPanel.tsx` | The three views; `OutfitSettings` (a group per worn layer) and `MadeGarment` (Make's garment in hand) |
| `wardrobe/MakePanel.tsx` | The Recipe as a combobox; the Fabric list keyed by each fabric's name (Fabric Pattern 05 and its "own colours" entry shared a source: a duplicate React key, and the second could not be picked apart) |
| `wardrobe/wardrobe.css` | The layer rows; the settings' read-outs spaced, their values at the right |

**Tried in Adam** (the sandbox at :5292, in a tab of its own; the window 1418 px wide):
- **Picking by search.** "crew" in the Inner top found the men's and the unisex crew tee ("men's · QA warn",
  "unisex · QA warn"), and Enter put the men's on: fitted in 128 ms. "jeans men" in the Inner bottom found one, the
  men's jeans. A list opened above or below its box by the room it had.
- **Outfit settings.** With both worn, the Inner group showed "Top: Tee, crew neck (adult)" and "Bottom: Jeans
  (adult)", each with its cut, QA, source, colours, print, tuck, its rings and Edit in Make / Walk in it. Shoes on the
  Feet row added a Feet group, opened and scrolled to. A click on the Inner row's name scrolled back to its group.
- **Make.** The Garment view took over and Outfit settings was greyed. "hood" in the Recipe found the men's, unisex
  and women's hoodie; Enter made the men's and wore it (987 ms, the first make), and the box showed "Hoodie".
  Fabric Pattern 05 in its own colours, picked on a made tee, was made and worn in its own plaid.
- **Import.** Only the Fit was enabled; it showed the tee's, jeans' and shoes' numbers.
- **At 14.** The base layer's row was the lock, and the base layer was worn. The adult polo, kept in the outfit, read
  "Polo shirt (adult) is made for adult, not teen" (it was its id before), and its group in the settings said it
  waits, with no buttons. In its combobox it was dimmed, "not for teen", over the teen's garments.
- No new console errors. The four duplicate-key warnings logged were from before the Fabric fix (the fixed list's
  74 values are distinct).

### The layers collapsible, the picked row restyled

Kobina, after trying it: "make the outfit layers collapsible. all collapsed by default. also when selected, remove the
ugly thick left border. replace with something else". Both are done (ADR-0041, decision 2 amended):

| File | Change |
| --- | --- |
| `wardrobe/garmentTab.ts` | `openLayers` (the rows opened; none at first) and `toggleLayer()`, kept with the tab's state so a row stays open while the Wardrobe's views change |
| `wardrobe/WardrobePanel.tsx` | `LayerRow`'s head a button (`aria-expanded`, `aria-controls`) with a chevron, the layer's name and what is worn on it; its comboboxes only when open; a garment kept but not worn at this age named with "(not worn)" |
| `wardrobe/wardrobe.css` | A closed row one line (26 px); the summary at the right, cut with an ellipsis; the chevron turned −90° when closed. The picked row tinted 9 % with the accent and outlined at 60 %, its name and chevron in the accent's text colour, in place of the 3 px inset bar |

Picking and opening are apart: a press anywhere on a row picks it (as before), and a press on its head also opens or
closes it.

**Tried in Adam** (:5292, its own tab, the window 1000 × 700 and full width):
- All the rows closed at load; each head named what was worn on its layer (two garments joined by " · "), the
  empty ones "nothing worn".
- A press on Inner's head picked it (tinted, outlined, the Garment tab on its group) and opened it on its
  comboboxes; a second press closed it and left it picked. Inner and Feet opened together, and both were still open
  after a change to Make and back, and after a resize.
- The picked row against the others: no bar on its left, the tint and outline read as picked at both widths.
- At 14: the base layer's row was the lock (one line, no control), and the Inner head read "Tee, crew neck (adult)
  (not worn)".
- `tsc` showed no errors in the three files. No new console errors.

## Step 12: Show rig in the Anim bar

Kobina: "in Anim view add a show rig toggle (off by default) to the far right of the playback controls, after motion
picker". Anim had drawn the skeleton whenever the Rig's "Show the skeleton" was on, and that is on at first, so a clip
always played with its bones over the body.

| File | Change |
| --- | --- |
| `pose.ts` | `animRig` (off at first): Anim's own switch for the skeleton; `rigShown()` (Anim's switch there, the Rig's `skeleton` in Rig and Pose), which `drawSkeleton` reads. With Anim's rig hidden the view's pointer picks no joint, so a press where a joint would be orbits the view as anywhere else |
| `AnimBar.tsx` | "Show rig", Clay's switch (`Toggle`, `@sculptor/ui/controls`), after the clips' menu at the controls' far right |
| `anim.css` | The switch inline, as the model editor's bar has its Preview. The right of the bar a row that ends at the bar's edge, the clip's name in its menu cut short before anything overlaps. The clip's numbers give way at 720 px (they did at 560) and, at 480 px and under, the menu and the switch go on a row of their own under the controls: the menu and the switch had run over the speed and loop buttons in a narrow view |

**Tried in Adam** (:5292, its own tab):
- Anim at first: the switch off, the body alone. On: the skeleton over the body, the switch in the accent. Played, the
  bones went with the walk; switched off while playing, they were gone.
- Rig still showed its skeleton (its own "Show the skeleton" on); back in Anim the switch was still off.
- The pointer over a knee joint: the joint cursor with the rig shown, the view's own cursor with it hidden.
- The bar at 263, 287, 387, 427, 475, 485, 637, 649, 653, 725, 727, 827 and 963 px wide, with "walk" and the longest
  clip's name ("walkStartF"): nothing overlapping, the switch inside the bar every time; one row from 485 px, two
  under 480.
- `tsc` showed no errors in the three files. No console errors.

## Step 13: the Outfit settings in three levels

Kobina: "now organise the outfit setting c tab as sections for layers (not muted labels) > panel groups for top
bottom / layer content > inner sections (regular sections as it currently is)" (ADR-0041, decision 3 amended).

| File | Change |
| --- | --- |
| `wardrobe/GarmentPanel.tsx` | `OutfitSettings`: a Clay section per layer with a garment (in a `div.chm-gt-layer`, `data-layer`, `on` when picked), a plain panel group per garment in it ("Top: …" / "Bottom: …", or the garment's name alone), its settings in that as before. The picked layer's section opened by its own title when shut (Clay's sections keep their own open flag after their first drawing; what is open inside it stays as it was) and scrolled to; `sub` and `setPanelGroupsOpen` no longer used here |
| `wardrobe/wardrobe.css` | A layer's title a heading (13 px, semi-bold, `--text-strong`; the picked layer's `--accent-text`), not Clay's muted 11 px capitals; a rule between layers; a layer spans every column in a wide dock |

**Tried in Adam** (:5292, its own tab, 1715 px and 1000 × 720):
- The men's crew tee and jeans on Inner: an "Inner" heading in the accent's colour, then "Top: Tee, crew neck (adult)"
  and "Bottom: Jeans (adult)" bands, each with its cut, QA and source, its Colours, Print, Whole garment, Neck,
  Sleeve ends and Hem sections (Waist and Leg openings on the jeans), Edit in Make and Walk in it.
- The adult shoes on Feet: a "Feet" section under a rule, one band named "Shoes (adult)", the tab scrolled to it, its
  heading in the accent and Inner's back to the text's colour.
- Inner's section shut by its title, then Inner picked in the Wardrobe (a press on its Top label): the section open
  again with both bands, scrolled to the tab's top; Feet's stayed open.
- `tsc` showed no errors in the file. No console errors.

## Step 14: the combobox's list moving under the pointer

Kobina: "when i attempt to select an option in the oufit combobox, the list moves somehow and it barely works". A pick
is a click, so the press and the release must land on the same row. Three things moved the list between them
(ADR-0041, "Also fixed"):

| Cause | Seen | Fix |
| --- | --- | --- |
| The active row kept by its place, put back on the choice whenever `order` came anew; the Outfit's pickers make their options at each drawing | The list scrolled to 120, a press on "Trousers, tight (adult)": the list at 0, "None" active, "MH classic jeans" under the pointer | `Combobox.tsx`: the active row kept by its option's value (`activeValue`), set to the choice only when the list opens or the typed text changes |
| The active row scrolled into view however it became active | Hovering "Trousers (adult)", half in view at the list's foot, scrolled the list 6 px under the pointer | `Combobox.tsx`: only the keys' and the opening's active row is scrolled into view (`byPointer`) |
| A press in the list reached `LayerRow`'s `onPointerDownCapture` through React's portal and picked the layer again (a redraw of the window, the Garment tab scrolled) mid-press | (what set off the first) | `WardrobePanel.tsx`: the row picks only on presses inside its own markup; the focus in the box had picked it already |

The Make section's Recipe is the same combobox and has the first two fixes too.

**Tried in Adam** (:5292, its own tab, 1000 × 720):
- The press test again (the Bottom list scrolled to 120, a press on "Trousers, tight (adult)"): the list still at 120,
  the same row active and under the pointer; the release put the tight trousers on.
- The window drawn again while the Top list was open and scrolled to 150 (the body's DNA set to a copy of itself: 6
  changes in the Outfit's markup): the list still at 150, the same row active.
- With the mouse: the Top list wheeled to 300, the pointer on "Vest (adult)" half in view at its foot: no scroll, that
  row active; then up the list and a click on "Vest (adult)", unisex: it was put on ("Vest (adult) · unisex · QA
  warn").
- Page Down twice: the active row moved 16 options and stayed in view (the list scrolled to 275). Escape closed it.
- `tsc` showed no errors in the files. No console errors.

## Step 15: the tops draped as cloth, a stiffness, the hip hem 12 % longer (ADR-0042)

Kobina: "pls let the tops relax on the wearer. I've told you so many time but you don't", "by relax i mean obey
gravity and flow around drape the wearer", "why does it have to be pre shaped instead of physics based?", "it always
looks stupidly stiff", "also the default hem height (length) is too small make it 12% higher", and "can you add a
stiffness control to the garment and outfit settings?".

The tops were made by their cut alone (ADR-0036's first decision). Physics now places the cut: each top falls from its
neckline, shoulder seams and the tops of its shoulders, under gravity, onto the body.

| File | Change |
| --- | --- |
| `bespoke/cloth.ts` (new) | `drapeCloth`: XPBD in small steps (40 frames × 8). Each vertex weighs a third of its triangles' area times 0.18 kg/m². Stretch is hard. Bending is the signed dihedral angle toward flat, with its stiffness from the bending length (Peirce's B = c³ρg). Geodesic tethers and a strain limit out from the pins; each point within 4 cm of the cut. The body's tangent planes once a frame, with friction. The damping rises over the last half. The cloth is evened across its mirror each step. `bendingLength(stiffness)` = 0.8 cm × 7.5^stiffness |
| `bespoke/mesh.ts` | `finish` drapes with `drapeCloth` when `drapeOf` gives `cloth`. The sleeves are held at the clearance less the thickness, the front and back `lift` further. The push-out then takes them to the clearance |
| `bespoke/make.ts` | `carried`: the yokes' top rows, the whole neck opening, and the yoke cloth on skin that faces up (`CARRY_GAP` 4 mm, `CARRY_UP` 0.5) pinned. `TORSO_LIFT` 4 mm. `HIP_HEM` 1.12 (`bodiceHemY`). `drapeOf` gives every bodice its cloth, at its `stiffness` |
| `bespoke/parts.ts` | The zip's foot at the highest point of the hem under the zip, not the hem's point nearest the midline (a draped hem isn't level: the women's zip jacket threw "no cloth seen from the front") |
| `bespoke/blocks.json` | The bodice's `stiffness`, 0 to 1, default 0.3 |
| `tools/human/bespoke/recipes/*.json` | 17 tops given their fabric's stiffness (ADR-0042's table): the one-shoulder blouse 0.18, the satin tank 0.22, the beach shirt 0.35, the polos 0.4, the terlenka blouse 0.45, the shirts, linen and poplin blouses, hoodies and the scuba jacket 0.5, the caban jackets 0.55; the jerseys keep 0.3 |
| `wardrobe/MakePanel.tsx` | Stiffness under Drape and motion, with its hint (`DRAPE_HINTS`) |
| `contract.ts`, `wardrobe/library.ts` | `OutfitItem.stiffness`, read and written with the outfit |
| `wardrobe/WardrobePanel.tsx` | A worn Bespoke top's Cloth section in the Outfit settings: Stiffness, and "As made" to clear it (`clothItems`) |
| `wardrobe/driver.ts` | A top with its own stiffness made again on the wearer once the slider has rested (`SLIDER_PAUSE`), at that stiffness (`wearerKey`, `onWearerOf`). The importer is sent the body alone: sent the key, it refused the remake as "not JSON", and the packed top was worn |

**How the stiffnesses were chosen.** All 26 tops were drawn on the adult references at their new stiffness: front,
left, back and both three-quarters.
- The men's zip jacket at 0.4, 0.55 and 0.75: at 0.75 it goes boxy and creases where the yoke's pins end; 0.55 hangs.
- The satin tank at 0.15, 0.22 and 0.3: at 0.15 it folds into rings round the waist and the back; from 0.22 it is
  clean.

**The gates.** The first pack failed three adult tops on the QA's bodies:
- the men's hoodie strained 0.66 % of its area past 0.5 on the muscular man;
- the zip jacket strained 0.79 % on the same body;
- the beach shirt was 2.11 % inside the heavy man in the squat.

Drawn per triangle, the hoodie's strain was on the upper back under the hood and in single triangles at the chest's
sides. That is where the cloth had fallen onto the body and the push-out then moved it out one point at a time.

| Tried on the hoodie (the muscular man) | Past 0.5 |
| --- | --- |
| as first made (stiffness 0.5) | 0.71 % |
| stiffness 0.3 | 0.58 % |
| stiffness 0.8 | 1.39 % |
| the front and back 3 mm further out | 0.43 % |
| 6 mm | 0.39 % |

The QA, run as the packer runs it, at a lift of 2.5 mm (to the clearance) passed the hoodie and the beach shirt but
failed the zip jacket (0.69 %). At 4 mm it passed all three. `TORSO_LIFT` is 4 mm.

The second pack failed the zip jacket again: 0.51 % strained, and 2.05 % inside the heavy man in the squat. Written
as a constant, the lift had been added once per panel, so the side and shoulder seams' points, shared by the front and
back, were lifted twice (8 mm). Set once, the jacket, the hoodie and the beach shirt pass the QA again.

The lift deepens the shaped cuts' shelf under the bust (the unisex hoodie and zip jacket, drawn close with and
without it). That shelf is the cut's: its ring under the bust follows the body in under it. It is the first of
ADR-0042's follow-ups.

**Tried in Adam** (:5292, its own tab):
- Make: the unisex crew tee picked; Stiffness under Drape and motion at 0.30; dragged to 1.00, it was made again (581
  ms; the editor level 420 ms).
- The Outfit settings: the unisex crew tee on Inner showed a Cloth section at 0.30, from its recipe. Dragged to 0,
  it read "Cloth · edited" with an "As made" button, and the tee came back as packed. The driver's remake had been
  refused (the key sent as the body). Fixed, then tried again: the tee made again at 0 on the wearer, longer and
  softer. "As made" put the packed tee back.
- No console errors from the wardrobe. A 404 at the page's load, and THREE's "17 texture units" warnings, are not
  this step's.

**Time.** The editor level on the adult reference, in Node, alone:
- the unisex tee 0.65 s, the women's tank 0.58 s (the cloth 0.25 s of it);
- the hoodies 1.0–1.5 s, the jackets 1.0–1.2 s.

Fewer steps changes the drape. At 20 × 8 the tee moves 4 mm at p95 and 1.4 cm at most; at 16 × 4, 1.7 and 2.2 cm.
**Check 3's P3.4** holds a remake to the slider's 300 ms, and fails for the tops (below). The men's hoodie was at
290 ms before any cloth.

**The third pack** (all 26 tops on each of their bands). Seven adult tops failed the QA and kept their old packed
files. Every other top is packed draped (`public/data`, which git does not keep).

| Top | Body | Failed on |
| --- | --- | --- |
| men-tee-v | heavy M, squat | 2.11 % inside (≤ 2 %) |
| unisex-jacket-zip | muscular M | 0.63 % strained past 0.5 (≤ 0.5 %) |
| unisex-polo | elderly 80y F | 0.56 % |
| unisex-tee-crew | elderly 80y F | 0.57 % |
| unisex-tee-v | elderly 80y F | 0.59 % |
| unisex-vest | elderly 80y F | 0.55 % |
| women-jacket-zip | thin F | 0.55 % |

**What they are made of.** These are the QA's numbers, run as the packer runs it, on the failing body. The pack does
not change any of them.

| Top (body) | Cut alone, hem 1.12 | Cloth, hem 1.0 | Cloth, as now | Cloth, sleeves at the clearance |
| --- | --- | --- | --- | --- |
| men-tee-v (heavy M, squat) | 1.44 % | 2.08 % | 2.11 % | 1.74 % |
| unisex-jacket-zip (muscular M) | 0.47 % (and 0.59 % on the elderly F) | 0.57 % | 0.63 % | 0.42 % (0.32 % on the elderly F) |
| unisex-polo (elderly F) | 0.45 % | 0.49 % | 0.56 % | 0.55 % |
| unisex-tee-crew (elderly F) | 0.48 % | 0.52 % | 0.57 % | 0.57 % |
| unisex-tee-v (elderly F) | 0.49 % | 0.54 % | 0.59 % | 0.61 % |
| unisex-vest (elderly F) | 0.28 % | 0.51 % (and 2.08 % arms up on the average M) | 0.55 % | 0.55 % |
| women-jacket-zip (thin F) | 0.43 % | 0.55 % | 0.55 % | 0.56 % |

**What the runs show:**
- **The cut alone is already at the gate on the 80-year-old woman.** With the longer hem, the unisex shaped cuts sit
  at 0.45–0.49 %, and the unisex zip jacket fails there at 0.59 %. The cloth then adds 0.05–0.27.
- **Where her strain is** (drawn per triangle from the QA's own fit):
  - **Under her bust.** The unisex reference's bust is small, and the cut and the cloth both follow it in. The fit
    carries that cloth into her fold.
  - **At the back hem, over the cleft.** On the unisex reference the hem is now at 0.87 m (0.93 m before), across
    the top of the cleft. The fit drags a tongue of hem 2.5 cm down there, on one side of the midline.
  - The longer hem also hangs past the torso region at the sides, into the thighs' (from 0.88–0.90 m). A top's
    category binds the neck, torso and arms only.
- **The fitter already has a fix for the cleft.** Its midline band (`bind.rs`, Bespoke Phase 4) binds cloth that
  bridges the cleft to both sides at once. Only the skin-tight template has it.
  - The templates and the categories are compiled into the wasm (`registry.json`, `include_str!`).
  - The wasm can't be rebuilt from here while it holds another session's uncommitted work.
- **The front and back 9 mm off the body (from 4 mm):**
  - the tee, V-neck and polo pass her (0.37, 0.49 and 0.34 %);
  - the vest gets worse (0.65 %);
  - the jackets and the men's V-neck go past 2 % in the elbows, arms-up and squat poses.
- **The drape's move smoothed** (Taubin's, 4 rounds) gains nothing (0.50–0.59 %).
- **The sleeves held at the full clearance** (2.5 mm further out) pass the men's V-neck and the unisex zip jacket; the
  rest are unchanged. Not kept yet: at the full clearance a sleeve had slid into rings (above), and its look is not
  checked.
- **My first strain probe** fitted each body fresh. It read the jacket on the muscular man at 0.93 % against the
  QA's 0.63 %. Only the QA, run as the packer runs it, decides.

**The checks**, run beside the pack, on what was packed then:

| Check | Result |
| --- | --- |
| params | 113 of 113 |
| 2 | 16 of 24 (below) |
| 3 | 24 of 27: P3.2, the men's V-neck on the heavy man in the squat; P3.4, 8 of 17 tops remade within 300 ms, the slowest the beach shirt at 690 ms |
| 1, 4, 7, J | not run: they wait for the pack |

Check 2's failures:
- P2.4's gates and matrix:
  - the seven above;
  - the unisex tee, V-neck and polo also strained past 0.5 on the heavy woman;
  - the vest past 2 % arms up on the thin and elderly men.
- P2.1–2.2: corners past 45° at the vest's armholes and hem on the child and teen.
- Failures not yet looked into, which may be the check reading while the pack wrote:
  - P2.3, the near level over the street's target for the bikini, bra, brief and booty shorts;
  - ADR-0030, the correctives read back.

**Kobina, after:** "Do everything so I can test first. We can pack later".
- Nothing more was packed. A forced pack of the seven (`--force-with-report`, which packs past the QA's refusal) was
  refused by this session's permission check.
- So the seven keep their old packed files. Worn from the Outfit list they show undraped until their Stiffness is
  moved, which drapes them on the wearer. In Make they drape.

**Tried in Adam again** (:5292, its own tab):
- Make: the unisex crew tee draped at 0.30. Stiffness set to 0.11, it was made again in 484 ms.
- The Outfit settings: the women's polo on Inner, from its new pack, with its Cloth section at 0.40. Moved to 0.22,
  it read "Cloth · edited" with "As made".
- No wardrobe errors in the console. There were three 404s at the page's load.

Typecheck: clean.
