# ADR-0021: The Wardrobe's body hide masks: §7.8's rays, the slit at an opening, and what counts as a tear

Status: accepted (Wardrobe Phase F), 21 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible: the masks are one module (`wardrobe/hide/`) behind
`WardrobeGarment::hide`, and HGLD v1's `bodyHideMask` (ADR-0018) holds whatever it makes.

## Context

- **§7.8:** for each body vertex, 3 rays (the normal, and ±15° round it) must meet the garment's inner surface within
  the template's `hideDistance` (1–4 cm), farther than a margin from every opening loop. A triangle is hidden when its
  3 corners are covered; an outfit's masks are OR-ed.
- **W7:** masks are made once at import on the band's reference body; the body's correspondence carries them to every
  body. No ray casting at runtime.
- **F1** adds `uncover.py`'s visibility test (Clay's hero): hidden skin must be skin no view can reach. **F2:** no
  tears at the collar, cuffs or ankles. **F3:** the union, a bitset or vertex records for the main character and the
  close people, and pack-time removal for the street. **F4:** no body seen through garments, no holes at openings.
- **The body's levels:** the editor's render triangles, and the street's close, near, middle and far (levels.rs). Each
  level vertex is a base vertex, so one mask per base vertex serves every level.

## Decision

### A mask is made per base vertex, in four steps

1. **The category's regions only** (registry `hide.regions`): shorts hide the torso and thighs, never the hand by them.
2. **§7.8's rays** all meet the cloth within `hideDistance`, each hit farther than `hide.openingMargin` (1.5 cm) from
   the loops. Or **the skin stands through the cloth** (uncover.py's poke: the garment within 4 cm behind it, or half
   the body's thickness there): it stays covered whatever follows, since drawn it would show through.
3. **No view reaches it.**
   - uncover.py's test as it was: of 40 directions within 65° of the normal, fewer than 3 get 30 cm out, run within
     15 cm of what step 2 left open.
   - **The slit** (new): skin under a gap `g` to the cloth (straight out) is uncovered when it lies nearer than
     `g · tan 80°` (5.7 g) over the skin to what is open. Seen from a view up to 80° off its normal, skin under a gap
     `g` shows that far in from the opening.
4. **The margin** (F2): covered skin within the category's `hide.margin` (the vest's 2 cm, else 1.5 cm) over the skin
   of what is open is uncovered, so as the cloth slides in a pose the opening's edge shows skin, not the hole behind.

The masks are deterministic, and take 33 ms median per garment at import (71 ms the most, shoes on the infant).

### The levels, the union and the records (F3)

- `wardrobe_hide_level(human, level, covered)` carries an outfit's OR-ed vertex mask to a level's triangles. A
  triangle is hidden when its 3 corners' base vertices are covered. The face's parts (eyes, teeth) and every group but
  the body are never hidden. That is HGLD's `bodyHideMask` at the matching level.
- **The street:** `wardrobe_hide_strip(index, mask)` removes the hidden triangles when the variant is packed, as
  `cover()` does now.
- **The main character and the close people:** the per-level bitset, or `wardrobe_hide_records(masks, n)`, a word per
  base vertex with a bit per garment (up to 32), as uncover.py and hero.ts keep them. An edit that takes one garment
  off draws its skin again.

### What counts as a tear (the check)

The check draws the outfits as the game does: the hidden triangles left out, **the skin one-sided** (the editor's
skin material is FrontSide, as the game's is), and the cloth two-sided. A **tear** is a pixel where a hidden triangle
would be in front, faces the view within 80°, and what shows instead isn't cloth. Two things are counted apart and
reported:

- **The outline:** hidden skin just past the cloth's edge against the background. The cloth's outline lies a pixel
  inside the skin's, which is not a hole. Measured: none.
- **Edge-on:** the skin seen more than 80° off its normal. What shows is a hairline along the gap under the cloth,
  one pixel at four times the check's size, and the same skin drawn would be a hairline too.

## Measured, in order (10 bodies × 4 outfits, 16 views at 160 × 300)

| Rule | Tears at rest | In the street rest | Over 4 poses |
| --- | --- | --- | --- |
| §7.8 and uncover.py's test, the skin drawn two-sided | 109 | 72 | 5000 |
| uncover.py's cap at 82° (not 65°), the skin two-sided | 109 | 72 | 5126 |
| The skin one-sided, as the editor draws it | 77 | 28 | 1903 |
| uncover.py seen by 1 ray of 40 (not 3) | 76 | 28 | 1912 |
| The slit at 65° | 73 | 26 | 1837 |
| Edge-on counted apart (the slit at 65°) | 8 | 7 | 279 |
| **The slit at 80° (chosen)** | **2** | **0** | **59** |

- **The skin drawn two-sided** showed the foot's inside through the heel of a shoe. The game culls it, and every shoe
  tear went with it.
- **uncover.py's test** finds a wide opening, but not a slit a centimetre wide: too few of 40 directions pass through
  it. Seen by one ray, or over a wider cap, changed nothing. The slit's rule is the same test done in closed form for
  the one shape it misses.
- **Each body's own masks** (fitted and made on every target body, which W7 rules out at runtime) halved the tears
  before the slit: 37 at rest, 5 in the street rest, 1304 over the poses. Part of what is left is the
  correspondence.

**The cost:** the masks hide 6–79 % fewer triangles on the adult reference (most on the cap and the shoes, which stand
off the head and foot):

| Garment | vest | tee | three-quarter | shirt | shorts | trousers | cap | shoes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Hidden before the slit | 2009 | 2669 | 3707 | 4107 | 1491 | 2963 | 140 | 1097 |
| Hidden with it | 1750 | 2326 | 3498 | 3860 | 1194 | 2606 | 30 | 557 |

Skin through the cloth didn't change: 5 pixels at most at rest, 49 over the poses (the three-quarter top on the infant,
arms up).

## Consequences

- **The gate at rest fails by 2 pixels.** One view of one outfit on one body: the three-quarter top on the thin woman,
  from the side and above. Through the neckline, under the front, her upper chest 3–6 cm from the neckline, the cloth
  7–11 mm off it. Her chest is smaller than the reference's, so the neckline stands farther off than where the mask was
  made. The street rest passes, and over the poses 59 pixels show in 2560 views (the vest at arms up the most, 9).
- **What would close it**, in order of cost:
  1. Make the masks on the band's extremes too (thin, heavy, muscular), and keep a vertex hidden only where it is
     hidden on all of them. Still at import (W7); 3–4 more fits and masks per garment.
  2. A wider margin on the tops' necklines.
- **Hidden skin is less than §7.8 alone gives.** Skin under a wide gap near an opening is drawn, and the cloth covers
  it. It would show only where a pose pushes the cloth into the skin, and the check's skin-through-cloth count didn't
  move.
- **F4 asks for the sandbox's street scene** in the look-check's ring. This check renders the same ring of views
  offline, through the wasm the worker runs; the sandbox shot needs the runtime (Phase J), and Phase K takes it.
