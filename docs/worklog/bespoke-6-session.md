# Bespoke Phase 6 session (24 Nov 2026)

Phase 6 (P6.1–P6.2) is the toddler onesie:
- the bodice and the trouser joined as one tube set;
- short or long sleeves;
- legs none (a snap crotch) or full;
- a knit, `onepiece`, worn over the base layer.

It is checked on the infant's girth and proportions. Four recipes make four garments on the infant reference: the
short- and long-sleeved bodysuits, a short-sleeved romper and the sleepsuit. **The done-when holds: 13 of 13.**

On the way, the long sleeve's coarse levels were mended (a wing at the middle and far levels). That remade the men's
long shirt and the long blouse, which were repacked and pass the gates as before.

No dependency was added, and Clay was only read. The base layer is untouched: under 18 it stays first and always on.
The onesie goes over it, and nothing in the editor or the street can take it off.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `src/human/wardrobe/bespoke/make.ts` | P6.1 | **`onesie()`:** the bodice (crew, `hem: 'waist'`, straight, a deep armhole) and `trouser(..., join)` as one tube set. The bodice's hem ring is the trouser's last waist ring, so there is no waist opening, and the trouser's panels go in their own islands. Legs none is the trouser at a booty length, with the leg holes under it; full legs end at the ankle. **The constants:** `ONESIE_ARMHOLE_DROP` (3 cm a short sleeve, 2.5 cm a long one, against a tee's 0.8 cm: the infant's arm hangs against her side, and the cloth under it folded back on itself), `ONESIE_ANKLE` (5 cm, against a trouser's 3 cm: the infant's high instep was in the ring's section), `ONESIE_LEG` (the leg holes 4 cm lower: the base layer's leg line showed under them by up to 1.1 cm). **`ALTERNATIVE`:** a onepiece's category lists both of each pair of openings (a sleeve or a cuff, a leg hole or an ankle), and the block makes one of each |
| `src/human/wardrobe/bespoke/parts.ts` | P6.1 | **The snaps:** `count` rigid snaps (3) along the crotch seam's underside, front to back, `SNAP_GAP` (1.3 cm) apart, sized by the band's button radius |
| `src/human/wardrobe/bespoke/tube.ts`, `make.ts` | P6.2 | **The long sleeve at the coarse levels:** `around` grows a ring by 1/cos(π/n) before it is resampled to n points, so their polygon goes round the arm, not inside it; a long sleeve's ring of four takes it. `SLEEVE_FIRST_MAX`: the arm's first ring no further down than 0.6 of the way to the elbow. Before, at the middle and far levels a deep armhole pushed the first ring to the cuff, and the cap's rows were a web from the side to the wrist |
| `src/human/wardrobe/bespoke/look.ts` | P6.1 | A onesie's fold regions: a long sleeve's elbows (shared with the bodice), and its legs' as a trouser's from the waist's height |
| `wasm/accra-human/examples/wardrobe_bodies.rs` | P6.2 | Group 4: the infant at one year thin and heavy, at six months and at two and a half years (sex 0.5) |
| `tools/human/bespoke/look.mjs` | all | The infant band. The onepiece posed with its arms raised, squatting and sitting; its close frame at the snaps |
| `tools/human/bespoke/recipes/toddler-*.json` | P6.1 | **The four recipes:** the bodysuit short and long (legs none, three snaps), the romper (short, full legs) and the sleepsuit (long, full legs). Cotton jersey or jersey melange, knit |
| `tools/human/bespoke/checks/6.mjs` | all | The phase's check |
| `ATTRIBUTION.md` | P6.1 | The four garments |

## The check (`docs/adam/bespoke/phase-6/check.json`)

`node tools/human/bespoke/checks/6.mjs`: **13 of 13.**

- **Made:** all four on the infant reference through `compute` at their own levels.

  | Garment | editor | close | near | middle | far |
  | --- | --- | --- | --- | --- | --- |
  | Bodysuit, long sleeve | 6,616 | 2,872 | 968 | 144 | 128 |
  | Bodysuit, short sleeve | 4,888 | 1,912 | 712 | 112 | 112 |
  | Romper | 7,680 | 2,816 | 1,192 | 176 | 144 |
  | Sleepsuit | 9,408 | 3,904 | 1,448 | 224 | 160 |

  - The editor's budget is 16,000 triangles.
  - The close and near levels are within the street's targets (2,933–5,645 and 918–2,348).
  - The middle and far levels are reported only. Over their targets are the short bodysuit's middle (112 against 84)
    and every far level (128, 112, 144 and 160 against 82, 41, 104 and 145): the reducer's floor for a body in one
    piece with two sleeves and two legs, as Phase 5's hangs.
- **One piece of cloth:** each is a single piece, and the bodysuits' three snaps are rigid pieces of their own.
- **The line:** `toddler`, worn by the infant alone. `wearable()` refuses each on 9 of 12 cases: every band at sex 0,
  0.5 and 1 but the infant's.
- **Packed:** the QA passed, the garments read back the same by both sides, and each has `recipe.json` beside it.
- **P6.1:**
  - **Openings:** the bodice and the trouser are one tube set, so there is no waist opening. The openings are as asked:
    the neck, short sleeves or cuffs, and leg holes or ankles.
  - **Lengths:** a short sleeve ends over the elbow and a long one at the wrist. Leg holes fall between the crotch and
    the knee, and full legs end at the ankle.
  - **Snaps:** legs none have three snaps under the crotch; full legs have none.
  - **Fabric:** a knit at its real size.
  - **Over the base layer:** Outfit wears the onesie after the base layer, which stays first. The runtime fits the
    onesie over it with 0.00 % of the base layer inside.
- **P6.2, §14's gates unchanged:** 20 of 20 rows whole (a onesie has no fixture), on the infant at one year (the
  reference, thin and heavy), six months and two and a half years. The worst:
  - rest 0.00 %;
  - pose 1.54 % (the long bodysuit on the 2.5-year-old);
  - strain 0.44 %;
  - rigid 0.00 mm.
- **ADR-0030:** own correctives on every onesie (27–33 keys), packed flagged and read back the same.
- **Meshes:** closed and manifold. Every opening is a simple loop with no corner past 45° (the sharpest 38.2°), and
  there is no fold (the worst edge 156.8°, the gate 160°).
- **The look:** the fabric and its atlas with the crotch's and the hems' folds, plus the knees' with full legs and the
  elbows' with long sleeves.

### The long sleeve's repack (Phases 3 and 4)

The level hashes of every recipe were compared before and after the sleeve's change. Only four moved: the men's long
shirt, the long blouse, the long bodysuit and the sleepsuit. The shirt and the blouse were repacked on the teen and the
adult, and their look sheets were made again:
- `phase-3/look/men-shirt-long.png`;
- `phase-4/look/women-blouse-long.png`.

Under §14 their worst is: pose 0.76 %, strain past 0.5 on 0.23 % of the area, rest 0.00 %.

### The look (`docs/adam/bespoke/phase-6/look/`)

Every onesie was looked at:
- front, left, back and right, and close at the crotch from the front and the back, on the infant at one year (the
  reference, thin and heavy), six months and two and a half years;
- with its arms raised, squatting and sitting on the 1-year-olds and the 2.5-year-old;
- at each street level.

The long shirt's and the long blouse's sheets were looked at again at every level.

**At rest:** clean on every body.
- The sleeves end where asked, and the leg holes sit high on the thigh with no base layer under them.
- Full legs end over the ankle.
- The neck is a clean crew.

**Wrong:**
- **Squatting, full legs** (the romper, the sleepsuit): the knees show through in two or three skin-coloured dots each
  on every infant (the shin bent 130°, deeper than the matrix's poses).
- **The legless bodysuits' crotch:** the leg holes come within a few millimetres of each other under the crotch, so
  the snap panel is a narrow strip. From the back the last snap shows as a small disc at the 2.5-year-old's crotch.
- **The back:** a crease across the seat where the bodice joins the trouser (every onesie), and a pinched notch at
  the back crotch of the full legs.
- **The middle and far levels:** the neck stands up as a square funnel, and the sleeves are boxy and stand off the
  shoulder. They no longer web to the wrist or fold into a wing. The long shirt's and the long blouse's coarse sleeves
  are the same: wide and boxy round the arm, no web.

The middle and far meshes are not drawn in the street, which paints those levels on the body (P1.4).
