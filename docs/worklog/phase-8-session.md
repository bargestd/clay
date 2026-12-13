# Phase 8 session (20 Nov 2026)

Adam, Phase 8 of `docs/adam/PLAN.md` (hair, body hair, the contract). It followed Phase 7 under the
standing instruction to chain phases, and Kobina's word on the hair: use Clay's new high-fidelity hair system and its
presets, add a baby's hair, and its high-quality lashes.
- Clay was read only and never built, run or benchmarked. Its hair system is imported from `@clay/hair/vendor/*` as
  it is.
- No dependency was added.
- The 16 faces' migration still waits for Kobina.
- Proof at the end. The decisions are in ADR-0012.

## Built

- **The hair's head** (`tools/human/hair_head.mjs` → `hair/head.json`, `head.bin`, `head_sdf.bin`, `scalp.bin`,
  4.9 MB): hm08's base mesh fitted to the hair system's reference cranium, with its distance field down to the
  shoulders.
- **The grow** (`src/human/hair/grow.ts`, a worker): his hair system headless, as Clay's own bake runs it. It makes
  his cards at a level, the stand-ins, an afro's body, his strands for short hair and the face, and his scalp map.
- **On any head** (`fit.ts`), three ways:
  - bound: strands, beard, brows, lashes, on hm08's triangles;
  - warped: the cards, through an RBF over anchors on the head, the neck and the shoulders;
  - rested (this session): the cards pushed back out where the warp sank them into the shoulders.
- **The presets** (`styles.ts`, `dna.ts`): his library, Clay's street slots (`s0`–`s15`), and ours for small
  children: a newborn's fuzz, a toddler's curls or wisps, the age's default under four. His brows, beards and
  moustaches.
- **The skin's paint** (`paint.ts`): his head material's paint spliced into the skin: the scalp's tone and follicles,
  a beard's skin, the brows drawn hair by hair.
- **One melanin colour** with the parts' own, and greys by age (reworked this session, below).
- **Body hair** (`body.ts`): strands bound to the skin by region, defaults by age and sex, a pool ranked so more hair
  adds hairs. New DNA field `bodyHair` (`schema.rs`, `dna.gen.ts`, the wasm).
- **The LOD handshake** (`lod.ts`): one table from the body's level to every kind of hair; `editor.setLevel(level)`
  previews it.
- **The body contract** (`contract.ts`; `tools/human/contract.mjs` → `contract.json`, `contract.bin`, 48 KB):
  - the Wardrobe's 18 regions and 37 landmarks;
  - sockets regressed like joints;
  - binding with the collision push;
  - hide masks and shoes;
  - a self-check every time it writes.
- **The base layer** (`baseLayer.ts`): every character under 18 wears a plain knit tank top and shorts, always, with
  no toggle (PROMPT §2). Its shape is made over the body at every bake.
- **Hair mode (G):** Style · Colour · Face.
- **Body hair mode (B):** Torso · Limbs · Hands, feet.
- **The Presets window's Hair tab:** a style or a beard in one click.
- **The look-check** (`tools/human/hair_shots.mjs`): eight sets, in `docs/adam/phase-8/look-*.png`.

## The look-check

The acceptance is "hair fits any head in shots". Every style is on a different head (age, sex, build, tone, one of
the pack's 16 face presets), three-quarters from the front.

| Set | What it shows | Seen |
|---|---|---|
| slots | Clay's 16 street slots, each on its own head | each style sits on its scalp at the hairline, the ears and the nape on every head |
| styles | 14 more of his styles across the textures | his straight, wavy, curly and afro-textured styles alike |
| children | 4 months to 14: the age's defaults (fuzz, curls, wisps), then his styles on children | a baby's own hair on a baby's head; the base layer under 18 |
| back | 8 styles from behind | long hair rests on the shoulders and the back (after the fix below) |
| face | 8 beards, 3 brows, the lashes close and from the front | beards follow every jaw; the lashes are his strands, on their lids |
| body | body hair: the age's, a hairy man, coily, 75, a woman's legs, a forearm, a man's legs | the flow along the forearm; dark hair on dark skin as faint as it is |
| minors | 8 (front, back), 15 (front, side), 16, and 18 with none | the base layer at every age under 18, and not at 18 |
| lod | one man at each level from one place, then each at its own distance (1.6 to 85 m) | the scalp's, brows' and beard's paint where the hair is no longer drawn |

His own thumbnails (Clay's `tools/hair/vendor/public/thumbs/hair/`, read only) were compared where a style looked
odd. The afro puff's temple pieces and the high bun's tendrils are his design, and ours match.

## Decisions

- **The cards rest on the body.** The warp is smooth between its anchors, and shoulders broader or higher than the
  base's rose into the hair. Every card vertex within 8 cm of the skin is bound in the worker to its base triangle
  and height, and pushed back out at every fit. Only out, at most 6 mm. On a slim woman with long straight hair,
  vertices more than 1 mm in fell from 1,490 to 133, and those more than 4 mm in from 364 to 11.
- **Grey on the cards is two fibres, mixed.** Past a pixel the strand pick becomes the grey's share, and the dark and
  grey fibres are each shaded and mixed: the fibre's shading is far from linear in its colour.
- **Greying by the skin.** The onset runs from 33 (fair) to 44 (darkest), about a quarter twenty years on, 0.8 at
  most. Fair skin's default hair is warmer (redness about 0.23 at melanin 0.1).
- **The far level keeps the brows' and the beard's paint.** The far skin is colour per vertex, so they cost nothing
  there, and a bearded face is still one at 85 m.
- **The Presets window's Clothing tab** names the Wardrobe and the contract it builds on: clothes are the Wardrobe's,
  not this phase's.

## Mistakes and fixes on the way

- **White speckle over dark braids and greying afros** (the look-check, slots s4, s11, s14): the grey pick read the
  atlas's mipped strand ids as noise. The first fix, the share past a pixel, turned a 45-year-old's braids mid-grey
  and a 60-year-old's afro white. The uniform was right (0.19 grey); the mean of the fibres' colours shades far
  lighter than the mean of their shadings. Fixed by shading both, and by the slower greying.
- **The far level was bald** (the LOD set): when a new grow came in, the paint followed the hair group's visibility,
  which the far levels turn off on purpose. The paint now follows what the stage asked for.
- **Long hair under the shoulders** (the back set). The first push bound only the vertices below the cut and within
  3 cm, and changed nothing. The measure showed why: 362 of the 364 deep vertices were above the cut, which is at the
  chest, not the neck. Now every vertex within 8 cm is bound.
- **The beard's skin was a panel on one cheek** (the face set, with the strands hidden): no paint on the chin or the
  lip, and a hard-edged patch on the jaw's side that showed through the strands as a darker blotch. His scalp map is
  baked by rays from a centre, and on hm08 those rays toward the chin meet the field under the jaw. The first fix, the
  vertices' coverage alone, painted the chin but left the jaw's side light, because the follicles still read the
  hair's length from the map. Now the vertices carry the length too (`aHairEdit.w`), and the coverage is smoothed
  over their rings.
- **From earlier in the phase:**
  - the contract's ray stepping hit the back of the neck (now Möller–Trumbore);
  - the eye's landmark had no skin under it (now the closest face point);
  - the hips socket sat at the waist;
  - the tank top's straps were cut;
  - the base layer read the nipples through (fixed by moving along normals smoothed over 8 rings);
  - an outfit could replace the base layer's slot (closed);
  - the push stopped at 1.87 mm (now iterated);
  - the near level lost the beard's paint.
- **A Python-in-heredoc edit did nothing** (the shell ran it as Python and hid the error); done with the Edit tool.

## Open

- **The body hair's draw cost** and a near-level overlay: Phase 10's gate (the preview's pane was hidden, so frame
  times were noise).
- **The street path for the cards' per-person head offsets** (Phase 10, by ADR-0012's rule), and the rest push there.
- **An underarm region** for body hair.
- **The base layer's hem** is a little stepped up close. Its shape moves into the worker at Phase 10.
- Carried:
  - scars and vitiligo (DNA fields), milk teeth;
  - the occlusion's head frame (Phase 9);
  - the seal's residuals, GPU normals (Phase 10);
  - a baby's cheek fold.

## Clay untouched

Nothing of this phase was written to Clay; its hair system and thumbnails were read.
- **Clay's HEAD:** `e31b3adc0a3fba4cfa05a500ad883d6803b080c0`, unchanged.
- **`node tools/clay-state.mjs --against=docs/adam/clay-start-state.txt`:** differs only by the untracked files
  recorded at Phase 4 and 5 (Clay's CompactTabbedView work and its worklog). The diff's SHA-256 (`9e54c758…`) and the
  untracked contents' (`b76ef5fb…`) are clay-pin.json's.
- **`npm run check-clay`:** ok; no change in Clay since 06:13:41; no overrides; the typecheck clean.
