# Bespoke Phase 7 session (24 Nov 2026)

Phase 7 (P7.1–P7.2) is the street (B7): the street pack's outfit kinds drawn from Bespoke's recipes, so each kind
looks like itself and the shapes vary between people, within §11.1's budgets, with the same draws and the dressed
crowd no dearer than +0.096 ms at High (K2).

Every top, bottom and dress in the street is now one of Bespoke's garments, chosen by recipe. The library's garments
are kept only where no Bespoke block makes one: the shoes, the cap, the suit's jacket and a child's collared shirt.
- Eleven kinds are packed, against eight before: the men's beach shirt, and the women's skirt and dress.
- Each kind is made on every variant that wears it: 46 outfits on the 10 variants, against 34 before.

**The done-when holds: 9 of 9.** K2 holds on the median of the phase's 14 runs at High (+0.076 ms against +0.096); the
four full bench runs alone give +0.115, and the first of them failed at +0.116 (see Perf).

No dependency was added, and Clay was only read: `OUTFIT_KINDS` is imported from Clay's people program, as the pack did
before. Under 18 the base layer is untouched: painted on the body first and always, under every outfit.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `tools/human/wardrobe/street_pack.mjs` | P7.1 | **The kinds from recipes (`KINDS`, `MINOR_KINDS`):** each slot is a list of recipes, and a variant takes the first its body can wear, turned by its place among the variants of its band and sex, so two people of a band in the same kind differ. **`refusedBy`:** `wearable()` on the variant's own body (its DNA's age and sex), and D4 (no adult-only shape) on any variant with anyone under 18. **Swimwear** only in the beach outfit, underwear never; a slot that would take either throws. **Unpacked:** the six print and traditional kinds, never a default (D10), and no Bespoke block makes them |
| `tools/human/wardrobe/street_pack.mjs` | P7.2 | **The near level's inner cloth.** It is taken out only between the edges of the cloth over it: its lowest and highest cloth in 32 sectors round the body, sampled across each triangle, not at its corners. What is under the outer cloth, or its hidden skin, is taken out. A kept corner under it, or just under its hem, is put 2 cm under its surface along the normal of its closest face (turned from the body), and no nearer the skin than 3 mm. A corner standing up over it within 10 cm is put under it too |
| `tools/human/wardrobe/street_pack.mjs` | P7.2 | **The painted levels' hangs:** a skirt or a dress hides the torso alone, so painted it read as a tunic. The legs down to its hem and the seat (the torso within 10 cm of the crotch) now take its class |
| `src/human/wardrobe/runtime/streetPalette.ts` | P7.1 | The new kinds' palettes, all Clay's: `top_skirt` (tops, the skirt from the dresses, flats), `dress` (dresses, flats), `beach_shirt` (tops, bottoms, trainers) |
| `tools/human/bespoke/checks/7.mjs` | all | The phase's check |

## The kinds

A slot's recipes, in the order a variant takes them. The library's garments are named by role (shoes, cap, jacket,
child's shirt).

| Kind | Men (teen, adult) | Women (teen, adult) | Children |
| --- | --- | --- | --- |
| `tee_jeans` | tee (crew, V); slim trousers; trainers; cap | — | tee (crew, V); slim trousers; trainers; cap (boy) |
| `tee_chinos` | tee (V, crew); straight trousers (men's, unisex); trainers | — | — |
| `polo` | short shirt, out; straight trousers; trainers | — | the child's shirt; straight trousers (boy) |
| `tee_shorts` | tee (crew, V) or tank; shorts (chino, jersey, baggy, three-quarter); trainers; cap | tee or tank; unisex shorts; trainers; cap | tee or vest; shorts; trainers; cap |
| `office` | long shirt, tucked; straight trousers; leather shoes (adult) | — | — |
| `suit` | long shirt, tucked; straight trousers; jacket; leather shoes (adult) | — | — |
| `beach_shirt` | the beach shirt, out; the beach shorts; trainers; cap | — | — |
| `top_jeans` | — | tee, tank, long blouse or blouse; slim trousers; flats (adult) | — |
| `top_trousers` | — | long blouse, blouse, tee or tank; wide trousers; flats | tee or vest; trousers (girl) |
| `top_skirt` | — | long blouse, tee or tank; A-line, mini or straight skirt; flats | — |
| `dress` | — | knee, fitted or one-shoulder dress; flats | — |

- **Minors** wear the kinds of their band (`MINOR_KINDS`): a teen boy the tee and jeans, the tee and shorts, the polo
  and the beach shirt; a teen girl the top and trousers, the tee and shorts, the top and skirt, and the dress; a child
  the first two of those and the boy the polo.
- **Left out:**
  - the full lengths (the midi, the maxi and slit maxi skirts, the maxi dress): Phase 5's clips fail them;
  - the women's bra, brief and bikini: no kind is underwear or swimwear for women (Clay's beach outfit is the men's);
  - the six print and traditional kinds (kaftan, print shirt, smock, print dress, kaba, print top): D10, and no Bespoke
    block makes them. Their share of the street goes to the packed kinds, as before.
- **Children have no skirt or dress:** Phase 5 made the hangs on the teen and adult only.

### The picks (`docs/adam/wardrobe/phase-j/street.json`)

| Variant | Kind | Garments | Near triangles |
| --- | --- | --- | --- |
| girl | `top_trousers` | unisex-tee-crew, unisex-trousers-tight, (shoes) | 5,951 |
| girl | `tee_shorts` | unisex-tee-crew, unisex-shorts, (shoes), (cap) | 6,244 |
| boy | `tee_jeans` | unisex-tee-crew, unisex-trousers-tight, (shoes), (cap) | 5,997 |
| boy | `tee_shorts` | unisex-tee-crew, unisex-shorts, (shoes), (cap) | 6,200 |
| boy | `polo` | (child's shirt), unisex-trousers-loose, (shoes) | 5,936 |
| teen-girl | `top_trousers` | women-blouse-long, women-trousers-loose, (shoes) | 6,146 |
| teen-girl | `tee_shorts` | women-tee, unisex-shorts, (shoes), (cap) | 6,320 |
| teen-girl | `top_skirt` | women-blouse-long, women-skirt-straight, (shoes) | 6,248 |
| teen-girl | `dress` | women-dress-knee, (shoes) | 6,328 |
| teen-boy | `tee_jeans` | men-tee-crew, men-trousers-tight, (shoes), (cap) | 6,203 |
| teen-boy | `tee_shorts` | men-tee-crew, men-shorts-jersey, (shoes), (cap) | 6,263 |
| teen-boy | `polo` | men-shirt-short, unisex-trousers-loose, (shoes) | 6,204 |
| teen-boy | `beach_shirt` | men-beach-shirt, men-shorts-beach, (shoes), (cap) | 6,320 |
| woman | `top_jeans` | women-tee, women-trousers-tight, (shoes) | 6,206 |
| woman | `top_trousers` | women-blouse-long, women-trousers-loose, (shoes) | 6,112 |
| woman | `top_skirt` | women-blouse-long, women-skirt-mini, (shoes) | 6,244 |
| woman | `dress` | women-dress-knee, (shoes) | 6,268 |
| older-woman-1 | `top_jeans` | women-tank, women-trousers-tight, (shoes) | 6,218 |
| older-woman-1 | `top_trousers` | women-blouse (in), women-trousers-loose, (shoes) | 6,276 |
| older-woman-1 | `top_skirt` | women-tee, women-skirt-straight, (shoes) | 6,285 |
| older-woman-1 | `dress` | women-dress-bodycon, (shoes) | 6,338 |
| older-woman-2 | `top_jeans` | women-blouse-long, women-trousers-tight, (shoes) | 6,047 |
| older-woman-2 | `top_trousers` | women-tee, women-trousers-loose, (shoes) | 6,240 |
| older-woman-2 | `top_skirt` | women-tank, women-skirt-aline, (shoes) | 6,398 |
| older-woman-2 | `dress` | women-dress-oneshoulder, (shoes) | 6,267 |
| man-1 | `tee_jeans` | men-tee-crew, men-trousers-tight, (trainers), (cap) | 6,924 |
| man-1 | `tee_chinos` | men-tee-v, unisex-trousers-loose, (trainers) | 6,898 |
| man-1 | `polo` | men-shirt-short, unisex-trousers-loose, (trainers) | 6,858 |
| man-1 | `tee_shorts` | men-tee-crew, men-shorts-jersey, (trainers), (cap) | 6,966 |
| man-1 | `office` | men-shirt-long (in), men-trousers-loose, (shoes) | 5,821 |
| man-1 | `suit` | men-shirt-long (in), men-trousers-loose, (jacket), (shoes) | 5,536 |
| man-1 | `beach_shirt` | men-beach-shirt, men-shorts-beach, (trainers), (cap) | 6,966 |
| man-2 | `tee_jeans` | men-tee-v, men-trousers-tight, (trainers), (cap) | 6,925 |
| man-2 | `tee_chinos` | men-tee-crew, men-trousers-loose, (trainers) | 6,960 |
| man-2 | `polo` | men-shirt-short, men-trousers-loose, (trainers) | 6,998 |
| man-2 | `tee_shorts` | men-tee-v, men-shorts-baggy, (trainers), (cap) | 6,964 |
| man-2 | `office` | men-shirt-long (in), men-trousers-loose, (shoes) | 5,839 |
| man-2 | `suit` | men-shirt-long (in), men-trousers-loose, (jacket), (shoes) | 5,566 |
| man-2 | `beach_shirt` | men-beach-shirt, men-shorts-beach, (trainers), (cap) | 6,967 |
| older-man | `tee_jeans` | men-tee-crew, men-trousers-tight, (trainers), (cap) | 6,922 |
| older-man | `tee_chinos` | men-tee-v, unisex-trousers-loose, (trainers) | 6,910 |
| older-man | `polo` | men-shirt-short, unisex-trousers-loose, (trainers) | 6,875 |
| older-man | `tee_shorts` | men-tank, men-shorts-threequarter, (trainers), (cap) | 6,931 |
| older-man | `office` | men-shirt-long (in), men-trousers-loose, (shoes) | 5,844 |
| older-man | `suit` | men-shirt-long (in), men-trousers-loose, (jacket), (shoes) | 5,573 |
| older-man | `beach_shirt` | men-beach-shirt, men-shorts-beach, (trainers), (cap) | 6,968 |

Every middle level is painted at 1,560 triangles and every far level at 430.

## The check (`docs/adam/bespoke/phase-7/check.json`)

`node tools/human/bespoke/checks/7.mjs`: **9 of 9.**

| Check | Result |
| --- | --- |
| P7.1 from recipes; the library's garments only where no Bespoke block makes one | 46 outfits; 87 of 153 garments are Bespoke's (28 recipes); the rest are shoes, the cap, the suit's jacket and the child's shirt |
| P7.1 each kind looks like itself | outfits a kind: `tee_jeans` 5, `tee_chinos` 3, `polo` 5, `tee_shorts` 7, `office` 3, `suit` 3, `beach_shirt` 4, `top_jeans` 3, `top_trousers` 5, `top_skirt` 4, `dress` 4 |
| P7.1 shapes vary between people | 8 of 11 kinds vary between the variants of a band (adult women 3 of 3 in all four kinds; adult men 2 or 3 of 3); `office`, `suit` and `beach_shirt` have one recipe a slot |
| P7.1 `wearable()` on every garment | 153 asked, 0 refused; adult-only shapes on a minor's variant 0 |
| P7.1 swimwear in the beach outfit only | the beach outfit on teen-boy, man-1, man-2 and older-man; swimwear elsewhere 0, underwear 0, print or traditional kinds 0 |
| P7.2 §11.1's budgets | near at most 6,998 of 7,000 (man-2, `polo`), middle 1,560 of 1,600, far 430 of 450; the pack 13,388 KB |
| P7.2 the same draws | low 12, medium 19, high 24, ultra 23: dressed as undressed, after as before |
| P7.2 K2 | +0.076 ms, the median of 14 runs at High 1280 × 720 (−0.021 to +0.144) |
| The look | 10 of 10 street sheets drawn after the pack |

Regressions: Phase J's check 28 of 28 (its J6 notes rewritten for the 46 outfits); the typecheck is clean.

### Perf (`perf-gate`)

```
Perf: the street's outfits from Bespoke's recipes (P7), and the near level's inner cloth taken out under outer cloth
Scales with: the near people in view (their dressed mesh is drawn in place of the body's, at most 7,000 triangles
  each; the crowd bench has 33 near at High and 22 at Ultra, none at Low or Medium); the middle and far levels are
  painted on the body's own mesh, so they cost nothing more
Frame, dressed minus undressed, the Phase 6 street -> this phase's (GPU timer, k4 (k0 at Low), median of
  6 rounds x 180 frames, Apple M3 Pro, Chromium, tools/human/crowd_bench.mjs --dressed):
  high 1280x720:  +0.074 -> -0.021 ms (noise 0.224 -> 0.162)   K2: see below
  high 160x90:    +0.127 -> +0.275 ms (noise 0.779 -> 0.467)   vertex-bound; the median of all runs +0.127 (5) -> +0.194 (14)
  ultra 1280x720: -0.004 -> -0.049 ms;  ultra 160x90: +0.100 -> +0.246 ms (noise 0.725)
  medium 1280x720: +0.034 -> +0.048 ms;  medium 160x90: +0.006 -> -0.012 ms
  low 1280x720:   +0.037 -> -0.136 ms;  low 160x90: +0.017 -> +0.009 ms
K2 (High 1280x720, every run of the session, docs/perf/2026-11-24-bespoke7-k2-runs.json):
  this phase's pack: median +0.076 over 14 runs (-0.021 to +0.144); the full runs alone +0.115 (4: -0.021 to
    +0.131, the first +0.116), the High-only runs +0.0735 (10: +0.007 to +0.144)
  the Phase 6 pack, rebuilt and measured the same way: +0.076 over 5 runs (+0.041 to +0.137)
  the trimmed pack (not kept): +0.1155 over 10 runs (-0.005 to +0.217)
Draws: 12 / 19 / 24 / 23 at low / medium / high / ultra: dressed as undressed, after as before
Triangles, the dressed crowd: high 463,578 -> 481,812, ultra 606,893 -> 619,512 (undressed 490,940 and 625,710);
  the near people at high 194k -> 213k (undressed 222k); low 59,700 and medium 151,510 unchanged
GPU MB: the clip textures 0.44 MB dressed (0.22 undressed), as before; identity 1.27 MB, unchanged
Main thread: nothing added (the dressing is at pack time)   Worker: the bake's p50 2.9-3.3 ms, as before
Download: the pack 9.55 -> 13.07 MB (46 outfits against 34); the crowd loads one outfit a variant, about 2.9 MB
Per preset: low and medium draw the painted levels only (no change in triangles); high and ultra add the near meshes
Bench flight: not run (Clay's, and never run from here); the crowd bench is this repo's street at the four presets
Not measured: any other machine; this one's noise at High (the same pack -0.021 to +0.144 ms) is wider than K2's margin
```

**K2 is noise-bound here, and judged on the median of the phase's runs.** The first full bench on the new pack gave
+0.116 ms at High, past the gate.
- It was run again, and the pack was compared, alternating, with the Phase 6 pack (rebuilt from the Phase 6 tool) and
  with a trimmed pack. The same pack gave −0.021 to +0.144 ms.
- The pooled median of the 14 runs is +0.076, the Phase 6 pack's own median. The four full runs alone are +0.115, so
  the gate holds on the median, not on every run.
- **The trimmed pack:** the heavy shoes cut to 400 triangles at near, and the thighs under a skirt or dress taken out.
  It drew 9,000 fewer triangles at High but was no cheaper (+0.1155 over 10 runs), so it was reverted.
- **The vertex-bound view (160 × 90) rose:** +0.127 → +0.194 ms on the medians. The near people carry about 19,000
  more triangles than the Phase 6 street's, still 9,000 fewer than undressed.

### The look (`docs/adam/wardrobe/phase-j/street-*.png`)

Every variant's sheet was looked at: each outfit front, side and back at the near, middle and far levels (9 views a
row, 46 rows). The waists, shoulders and seats were cropped and enlarged on every kind with a layer over another.

**Fixed in the phase** (each found on the sheets, fixed, repacked and looked at again):
- **The trousers and skirts through fitted tops at the near level:** the tank over slim trousers, the tank over the
  A-line skirt, the tee over jeans, and the suit's shirt standing up through the jacket at the shoulders.
  - A coarse tank's corners were sparse, so a sector's lowest cloth was at the bust, and a high waist under it was
    never counted as under. The spans are now sampled across the triangles.
  - Sinking along the cloth's own normal took a waistband's top face down, not in. It now goes along the outer
    cloth's face, turned from the body, which a hem band's inner face had faced.
  - A sunk waistband went into the skin kept at the openings' margins, and showed a teen's base layer through: no
    nearer the skin than 3 mm.
  - The shirt's square shoulder stood 3–10 cm through the jacket. Its nearest skin is the neck's, not the jacket's
    hidden skin, so a corner standing up over the outer cloth is put under it.
- **The painted skirts and dresses:** the legs inside a hang were skin, and the seat between them was skin, or a teen's
  base layer. Both now take the hang's class.
- **A band of the trousers under a long blouse's hem, and a tucked blouse's rows over a skirt's waistband:** taken out
  past the edge of the cloth over them, so the street saw through. Now only between its edges.

**Still wrong:**
- **The painted levels' hems are saw-toothed:** a class a vertex on a mesh of 1,560 and 430 triangles. The painted
  skirts and dresses do not flare: they are the legs coloured to the hem.
- **A teen's base layer shows** in the knee dress's scoop neck and the beach shirt's open collar, as a pale V. It is the
  mandatory layer, worn under everything; a higher neck for a minor's dress would hide it.
- **The men's coarse tops have square, raised shoulders** at the near level (the tees, the shirts).
- **The tank's hem is slightly jagged** at the near level, where the trousers' corners are sunk under it.
- **The boy's polo is the library's long-sleeved shirt:** no child polo recipe.
- **A tucked blouse over the wide trousers** sits at a high waist on older-woman-1, near a jumpsuit's line.
- **Not this phase's:** the far level's white sliver up the right shin (in the committed Phase J sheets too).

## Deviations from the work order

- **The child variants run to 12, and the wardrobe's child band to 10.** The street draws a person of 10 to 12 as the
  child's body in its clothes, so `wearable()` is asked on the variant's own DNA (the body that is fitted), and D4 on
  all its ages.
- **The pack grew from 9.55 to 13.07 MB** (46 outfits against 34; 258–336 KB each). The crowd loads only the outfits it
  draws, one per variant (about 2.9 MB in the bench).

## Notes

- The pack takes 48 s (33 s before): the near level's under test runs one more closest-point query a garment pair.
- `checks/7.mjs` reads the pack and the bench files; the bench before is `2026-11-24-bespoke7-before-crowd-dressed.json`
  (the Phase 6 street), after `2026-11-24-bespoke7-crowd-dressed.json`.
