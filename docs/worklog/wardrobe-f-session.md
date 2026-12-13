# Wardrobe Phase F session (21 Nov 2026)

Phase F, the body hide masks (F1–F4), is in `wasm/accra-human/src/wardrobe/hide/`, and ADR-0021 records its
decisions. No dependency was added, and Clay was not touched. The phases run on without a stop (Kobina at 0.8).

## Built

| File | Task | What it does |
| --- | --- | --- |
| `hide/mod.rs` | F1–F3 | a garment's covered base vertices: the category's regions, §7.8's rays or the skin through the cloth, uncover.py's visibility test and the slit, the margin over the skin; packed bitsets, a level's triangle mask, the street's removal, the vertex records |
| `hide/tests.rs` | F1–F3 | 7 tests on hm08 and a shell off its torso: the chest hidden away from the borders, a shell too far off hides nothing, only the category's regions, skin through the cloth stays covered, the slit's band grows with the gap, the masks packed, stripped and recorded, the visibility directions |
| `wardrobe/mod.rs` | F1, F3 | `WardrobeGarment::hide`, `hide_triangles`, `hide_report`; `WardrobeBody::triangles`; `wardrobe_hide_level`, `wardrobe_hide_strip`, `wardrobe_hide_records` |
| `api.rs` | | the render topology, the base vertex count and the street's levels, for the levels' masks |
| `tools/human/wardrobe/checks/f.mjs` | F4 | the masks on 4 bands × 8 garments; the tears on 10 bodies × 4 outfits × 6 states × 16 views; the levels; the pictures |

## The check (`docs/adam/wardrobe/phase-f/`): 6 of 7

| | Result |
| --- | --- |
| The triangle order | the masks' 26756 base triangles are the pictures' |
| The regions | 0 hidden triangles outside a category's `hide.regions` |
| Deterministic | the same bytes made twice |
| Every garment hides skin | on the adult reference: vest 1750, tee 2326, three-quarter 3498, shirt 3860, shorts 1194, trousers 2606, cap 30, shoes 557 triangles |
| **No tears at rest** | **2 pixels in one of 640 view sets (the three-quarter top on the thin woman, from the side and above)** |
| No tears in the street rest | 0 |
| The levels | each outfit's mask on the editor's triangles and the street's four; the removal keeps the rest; the records match |

Reported, not gated:

- **Over the poses** (arms up, elbows, squat, sprint): 59 tear pixels in 2560 view sets. Arms up has 40 of them, the
  vest 37; the most in one set is 9.
- **Edge-on:** 9 pixels at rest and in the street rest, 172 over the poses.
- **The outline:** 0.
- **Skin through the cloth:** 5 pixels at most at rest, 49 over the poses.
- **Time:** 33 ms median per garment at import, 71 ms the most.

The pictures:

- `hidden.png`: each garment's hidden skin on each band's reference, front and back. The base layer is drawn on the
  rest of the skin.
- `tears.png`: two outfits on four bodies in the street rest, arms up and the squat, from three views, as the game
  draws them. Tears are red.
- `tears-close.png`: the worst tears at rest at four times the size. Magenta is a tear, cyan is edge-on.

## What the check caught, in order

1. **The check drew the skin two-sided.** Through the heel of a shoe it showed the inside of the foot, which the
   editor and the game cull (their skin is FrontSide). Drawn one-sided, every shoe tear went, and the poses fell from
   5000 pixels to 1903.
2. **Most of the rest was edge-on.** The torn skin was seen 93–97° off its normal: the shoulder under a vest's strap,
   looked at along the 5 mm gap. A hairline either way. Counted apart, the tears at rest fell from 73 to 8.
3. **uncover.py's test misses a slit.** Through an armhole or a neckline at a slant, the skin seen lay 2–6 cm inside,
   at 65–73° off its normal. A gap a centimetre wide lets too few of 40 directions through:
   - seen by one ray instead of 3 changed nothing;
   - a cap of 82° instead of 65° changed nothing.

   The slit's rule does it in closed form: skin under a gap `g` is uncovered within `g · tan 80°` of what is open. That
   took the tears at rest to 2, the street rest to 0, and the poses to 59.
4. **The correspondence is part of it.** Masks made on each target body (not allowed at runtime, W7) halved the tears
   before the slit. The last 2 pixels are the thin woman's chest under a neckline that stands farther off on her than
   on the reference.

## Open

- **2 tear pixels at rest.** The likely fix is masks made on the band's extremes too, a vertex hidden only where it is
  hidden on all of them (ADR-0021).
- **F4's sandbox shot.** The check renders the look-check's ring offline. The shot in the sandbox's street scene needs
  the runtime (Phase J), and Phase K takes it.
- **Not ours:** clippy's older notes in `format.rs` (Phase A), `geom/cg.rs` (Phase B), `pose.rs` and `wardrobe/mod.rs`'s
  age test.
