# Bespoke Phase 4 session (23–24 Nov 2026)

Phase 4 (P4.1–P4.5) is the women's line:
- the shell, a region of the body's surface drawn between landmarks and lifted as the base layer is;
- the bra, the brief and the bikini's two pieces, on the base layer, adult only;
- the women's tops on the sex-0 references: the blouse (crop, at the waist, past it, long-sleeved, one-shoulder), the
  tee, the tank (wide straps, thin straps with a bare back, one strap);
- the women's bottoms: the booty shorts and the trousers (tight, loose).

Fifteen recipes make 21 garments (the teen's are the tee, the blouse, the long blouse, the tank and the two trousers;
the rest are adult only by shape). All 21 pass §14's gates on all 81 matrix rows, none worse than the fixtures. The
street draws none of them yet (Phase 7 makes its outfits from recipes).

One decision was made in the phase to meet its done-when, and is recorded for Kobina's review: **ADR-0031, the
midline band**. A skin-tight garment is bound to both sides of the body where it crosses the midline, so a brief's
back and a booty's crotch don't strain when the two sides part. It is the skin-tight template's alone; every other
garment binds as before, to the bit.

No dependency was added, and Clay was only read.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `src/human/wardrobe/bespoke/shell.ts` | P4.1, P4.2 | **The shell:** `Radial`, the skin of some regions between two heights as a map round the torso's axis (each section's distance out at each angle, 0.5° apart); a shell's rings laid on it between curves, lifted `SHELL_OUT` (2 mm clearance, the base layer's, and a 1.5 mm knit) off the skin. **The bra:** a closed band hooked at the back's middle; cups and the centre gore over the bust to the straps' feet (`STRAP_IN`, 1.5 cm in from the apex in front, 2.7 cm behind); the straps over the shoulder on the upper hull of the body's profile, 3 mm further off (`STRAP_LIFT`). A bikini's are triangle cups on a string band. The map swells round each bust apex, so the cup rides over the nipple. **The brief:** from the waist (by the rise) to the leg lines (by the leg's height) round to the gusset; the gusset under the crotch, at least 6 mm a side where the thighs close in (`GUSSET_LEAST`); the cleft between the buttocks bridged with a lift of at most 6 mm (`BRIEF_BRIDGE`). A bikini's back is narrower |
| `src/human/wardrobe/bespoke/make.ts` | P4.1, P4.3, P4.4 | **The shells** (`shellOf`): the bra and brief blocks, and the trouser at booty length, made at the shell's clearance and thickness; a shell's near level kept at its own spacing (the street's only level of it). **The bodice's women's cuts:** the scoop (`SCOOP`), thin straps (`THIN_STRAP`), a bare back, the neckline's floor (`NECK_FLOOR`), and the single strap: its bare side's seam carried `BARE_RISE` (1.5 cm) over the torso's last ring, the edge straight across front and back to the strap's neck, the yoke laid in level rows (`levelYoke`). Nothing takes the two sides for mirrors. **The booty:** the leg is its hem ring at the buttocks' fold, the patch from it up to the bridge; a skin-tight pair laid on the skin in front of the crotch (`CLING`, faded over `CLING_UP`) |
| `src/human/wardrobe/bespoke/mesh.ts` | P4.3 | The UV relax ties a run of one point along a row (a level yoke's row padded with its first) to one UV, the cells' mean, each round. A ring's first point repeated at its last column keeps its two: that is its seam |
| `wasm/accra-human/src/wardrobe/fit/bind.rs` | P4.5 | ADR-0031's midline band: a vertex in the band bound to both sides, blended across it; every other vertex bound exactly as before |
| `wasm/accra-human/src/wardrobe/format.rs`, `src/human/wardrobe/format/{registry.json,types.ts}` | P4.5 | A template's `midline` (m); the skin-tight template's 0.03 |
| `src/wasm/human/accra_human_bg.wasm` | P4.5 | The wasm rebuilt (`npm run wasm`) |
| `tools/human/bespoke/recipes/women-*.json` | P4.2–P4.4 | Fifteen recipes: the bra, the brief, the bikini top and bottom; the tee, the blouse, the cropped blouse, the long blouse, the one-shoulder blouse, the tank, the strappy top, the one-shoulder tank; the booty shorts, the skinny and wide-leg trousers |
| `tools/human/bespoke/checks/4.mjs` | all | The phase's check |
| `ATTRIBUTION.md` | P4.2–P4.4 | The 21 garments, and the five new fabrics (crepe georgette, crepe satin, denim 05, scuba suede, terlenka) with their authors |
| `docs/adam/adr/0031-midline-band.md` | P4.5 | The midline band |

## The check (`docs/adam/bespoke/phase-4/check.json`)

`node tools/human/bespoke/checks/4.mjs`: **30 of 30.**

- **Made and levelled:** 21 garments from 15 recipes on the sex-0 references through `compute`, each one piece, with
  their own levels. The editor levels are within budget: the base pieces 3,128–4,304 of 6,000, the tops 4,648–11,344
  of 12,000, the booty 6,896 of 10,000, the trousers 9,600 of 10,000. The close levels are within the street's
  targets, 21 of 21. The near levels too, 16 of 16; a shell's is kept at its own spacing: the brief 868 (the street's
  target 196), the bra 744 (50), the bikini's 680 and 704 (24, 45), the booty 1,024 (495).
- **The line:** every garment is `women`, cut on sex 0, and worn by its band's women alone. `wearable()` was checked at
  sex 0, 0.49, 0.5 and 1 on the child, teen and adult: 21 of 21. Nine are adult only by shape (the bra, the brief, the
  bikini's two, the cropped blouse, the one-shoulder blouse and tank, the strappy top, the booty shorts).
- **P4.1, the shells lifted as the base layer is:** the outer surface 3.5 mm off the reference's skin. The medians
  3.56–3.65 mm; the nearest tenth no more than 2.5 mm under.
- **P4.2:** the bra and the bikini top in `base.top`, the brief and the bikini bottom in `base.bottom`, on the base
  layer, adult only.
- **P4.3, the tops:**
  - every neckline (crew, V, scoop, one shoulder), both straps (wide, thin), both backs (closed, bare) and all four
    hems (crop, at the waist, past it, at the hip) made;
  - a single strap's sides are not mirrors: the strap on the side asked for (the blouse's R, the tank's L), its
    armhole an opening; the bare side's armhole part of the neckline (openings: neck, the strap's armhole, hem); the
    neckline 17.8 cm from its foot under the bare arm to the strap;
  - the hide masks keep bared skin drawn in the editor and on the street: a scoop's chest, the bare back, a single
    strap's bare shoulder and collarbone, beside a thin strap at the shoulder's tip, the crop's belly. Under every
    other top the belly is hidden on the street.
- **P4.4, the bottoms:** the booty's hem at the buttocks' fold (72.9 cm both legs, the fold at 72.9); the trousers' hems
  2.8–2.9 cm over the ankle.
- **P4.5, the matrix:** **81 of 81 rows whole under §14's gates, none worse than the fixtures:**

  | Category | Teen | Adult |
  | --- | --- | --- |
  | long-sleeve top | 1 of 1 (fixture 1) | 5 of 5 (fixture 5) |
  | short-sleeve tops | 2 of 2 (fixture 2) | 15 of 15 (fixture 15) |
  | sleeveless tops | 1 of 1 (fixture 1) | 20 of 20 (fixture 16) |
  | trousers | 2 of 2 (fixture 2) | 10 of 10 (fixture 10) |
  | shorts | | 5 of 5 (fixture 3) |
  | base top, base bottom | | 10 of 10, 10 of 10 (no fixture) |

  The worst rows:
  - at rest: 0.00 %;
  - over the poses: 1.42 % (the one-shoulder blouse on the thin woman, arms up);
  - strain past 0.5: 0.44 % of the area (the wide-leg trousers on the thin woman).

  Each garment's worst pose: the base pieces 0.98–1.30 % (the bikini bottom on the muscular woman sitting), the
  tops 0.83–1.42 %, the booty 1.28 % (the muscular woman sitting), the trousers 0.69 % and 0.98 %; the teen's 0.13–0.53 %.
- **P4.5, the bra and the bikini top on the thin, heavy and muscular women:** poses 0.19–1.03 %, strain 0.00–0.01 %.
- **P4.5, the thin straps with the arms raised:** arms up 0.00–0.87 % and at 170° 0.00–0.48 % on every woman (the thin
  woman the worst).
- **P4.5, the armhole rule:** the straps of every sleeveless top, the bra and the bikini top are weighted to the
  street's spine, chest and neck alone: 7 of 7 (352–1,604 strap vertices).
- **ADR-0030:** every garment's own correctives fitted (0–34 keys; the bikini top needs none), packed flagged, and
  read back the same by the runtime key by key: 21 of 21.
- **The mesh:** 21 of 21 closed and manifold, 75 of 75 openings simple loops of the outer surface, no corner past 45°
  but a designed one, nothing folded (the sharpest edge 150°, the teen's blouse).
- **Packed:** 21 of 21 read back the same by both sides, `recipe.json` beside each.
- **The look:** each garment's fabric from the library at its real size, its detail atlas packed and read back, its
  seams and fold regions drawn: 21 of 21.

## Found on the way

- **The base pieces' pose gate.** The bra and the bikini top first went 0.6 % over the pose gate in the elbows pose,
  the bikini bottom squatting. The straps' feet were moved in from the bust's apex (1.5 cm in front, 2.7 cm behind)
  and the straps lifted 3 mm, as a strap in tension stands. The bikini bottom's inside cloth was its side strings at
  the hip's crease, where the squat folds the skin; the shells' clearance took it to 0.65 % on the thin woman.
- **The nipple through the cup.** On the average, heavy and muscular women the nipple stood 5 mm past the cup between
  its points. The map now swells round each bust apex (a maximum over a 1 cm window), so the cup rides over it.
- **The gusset.** Seen from below it was pinched between the thighs, skin through it front and back. It's now laid row
  by row, at least 6 mm a side where the thighs close in (`GUSSET_LEAST`), and flat between them.
- **The cleft.** Followed into the cleft between the buttocks, the brief's cloth crossed inside the cheeks beside it.
  Bridged whole, it stood on anchors 1–2 cm off the cage, and the thin woman's fit strained 0.90 % of the bikini past
  0.5. Lifted at most 6 mm over it (`BRIEF_BRIDGE`), the cloth lies in a shallow crease, no cheek shows and the strain
  is 0.23 %. The brief's back now reaches the buttocks' fold (the bikini keeps its cheekier cut).
- **The skin-tight garments strained on the midline** (the brief and bikini on the heavy woman, the booty on the thin
  and heavy): the binding took one side's anchors or the other's, a point at a time. ADR-0031's band binds them to
  both sides, blended: the brief 0.76 → 0.02 %, the bikini bottom 1.03 → 0.02 %. Five ways that didn't work are in
  the ADR. Every committed garment repacked the same to the bit (levels and manifests); the crate's 86 wardrobe tests
  pass.
- **The booty shorts' crotch.** Made as the trousers are, the booty strained on the crotch seam: the same area as the
  full trousers (0.22 %), on a garment a third the size. It's now made as a shell on the trouser's outline (the work
  order's construction), which with the midline band left 0.38 % (thin) and 0.36 % (heavy). The front then tented
  over the crotch: lerped straight from the one ring at the buttocks' fold up to the bridge, the patch stood off the
  groin. The front is now laid on the skin before the crotch (`CLING`: from 2 cm in front of the body's middle, the
  whole by 5 cm), the waist's front rings too, faded out over 6 cm above the bridge (`CLING_UP`; the patch alone left
  a shelf where it met the waist). The tent is gone, the groin's creases read through, and the strain is 0.26 % (thin)
  and 0.28 % (heavy). The muscular woman sitting, 2.4 % before, is 1.28 %. The fitted template was tried and dropped:
  sitting passed, strain failed (0.65–0.67 %).
- **The scoop.** The men's tank and the unisex vest already asked for a scoop, drawn as a crew until now: they are
  scooped too. Every scoop's corner is under 45° (the men's tank's 42.8°). Their phases' checks still pass on them:
  the men's tank 19 of 19 (worst pose 0.55 %), the vest 13 of 13 (worst pose 1.81 %, strain 0.35 %). Phases 2 and 3's
  `check.json` are kept as those phases left them.
- **The one-shoulder tops under the bare arm.** The first cut failed the thin woman with the arms up (3.42 %). The
  underarm gusset each armhole has made no difference along the bare side (3.34 %). The bare side's seam was carried
  2.5 cm up the side; at 1.5 cm (`BARE_RISE`) the arms up passed (1.4 %), but at 1 cm the elbows pose went to 4.07 %,
  cloth packed at the front of the armpit. A Coons patch from the bare seam (2.5 cm) to the strap's armhole (some 20 cm)
  had packed the armhole's row count into the seam's height: a fifth of the cloth's points within 3 cm of the bare
  armpit. The yoke is now laid in level rows (`levelYoke`), each row as many points as its length takes at a spacing
  blended from the ring's to the seam's, padded on the bare side with its first point (those cells fold to triangles).
  The one-shoulder blouse's worst is 1.42 %, the tank's 0.97 %; the blouse's editor level is 4,648 triangles (6,840
  before).
- **A padded row's UVs.** Each triangle's corner keeps its own UV cell, so a point repeated along a row got several
  UVs. The relax now ties each run to one (`mesh.ts`). Only runs within a row: a ring repeats its first point at its
  last column on purpose, as its seam.
- **The shells' coarse levels.** The QA's street penetration reposes the editor level, so a shell's coarse levels can
  follow the body's own coarse level. The near level is the street's only drawn level of a shell (the middle and far
  are painted on the body), so it's kept at its own spacing, over the street's target (above).
- **Check 4's rules** were first written too narrow (the one-shoulder's merged armhole as a missing opening, a shell's
  near level against the street's target); fixed before the run of record.

## The look

All 15 sheets (`docs/adam/bespoke/phase-4/look/`) looked at in full, cut into 57 parts: each garment front,
left, back and right on the five women and the teen girl (the teen's garments), close front and back, the poses each
category is checked in (arms up and 170° for the tops, squat and sitting for the bottoms), the fixture, every level
(close, near, middle, far), and worn with a partner. The pale grey on the teen is the base layer (always on under 18).

- **At rest, every body and band:** whole, nothing folded and no skin through. The bra's cups, gore, band and straps,
  the brief's and bikini's gussets and backs, the one-shoulder edges and the bare back read as cut. The booty's front
  lies on the groin; the cleft at the back is bridged.
- **Arms up (150° and 170°):** whole on every top and body.
- **Squatting and sitting:** whole on the brief, the bikini bottom and the booty. **The skinny trousers show the
  kneecap through at the front squatting**: the thin and average women and the teen (the rows: 0.38 %, 0.08 % and
  0.15 %, under the gate). Phase 3's men's tight trousers showed the same on the average man.
- **The crotch's front** on both trousers has the bridge's foot puckered in a short dark notch, as Phase 1's trousers
  have.
- **The levels:** the close level whole on every garment. The near level of the strappy and one-shoulder tops stands
  out at the strap's top in a fin (up to 35 mm off the skin; the women's tank 31 mm, made the same way). The middle and
  far levels are crude (the long blouse's far sleeves are flaps; skin shows through the booty's) and, as Phase 1 found,
  the street never draws them: it paints those levels on the body.
- **Close up**, the flat shading shows the rows as bands (known since Phase 3: the fabric's normal map hides it in the
  editor).

## Perf

```
Perf: Bespoke Phase 4 (the women's line, the midline band)
Scales with: nothing in the game's frame. The street draws none of these garments (Phase 7 makes its outfits from
  recipes). The midline band is bind time only (the runtime Fitter's bind of a skin-tight garment): two more anchor
  walks for a vertex in the band, a few hundred of a brief's
Frame: not measured (no change to anything the game draws or runs a frame; no skin-tight garment is on the street)
Download: the wasm 1,142,006 -> 1,154,686 bytes (+12.7 KB)
Main thread: none   Worker: the band's bind, not separately measured
Not measured: the band's bind time in the browser
```

## Open

- **The kneecap through the skinny trousers squatting** (above). The own correctives are fitted on the reference
  alone; the thin woman's knee pushes further.
- **The near level's strap fin** on the strappy and one-shoulder tops (and the women's tank).
- **The bridge's foot at the crotch's front**, on all the trousers since Phase 1.
- **Row banding** under flat shading.
- **ADR-0031** is for Kobina's review.
