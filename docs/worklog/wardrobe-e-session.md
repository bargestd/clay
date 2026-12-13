# Wardrobe Phase E session (21 Nov 2026)

Phase E, the cages and layering (E1–E4), is in `wasm/accra-human/src/wardrobe/layers/`, and ADR-0022 records its
decisions. No dependency was added, and Clay was not touched. The phases run on without a stop.

## Built

| File | Task | What it does |
| --- | --- | --- |
| `layers/mod.rs` | E1–E4 | the heights over the body cage and the cages; the height field of what is worn, with each triangle's bulge; the needs, the lift and the push-out off the field; the worn garments' triangles, the seams and the push-out along the skin's lines; the tuck; the measure |
| `layers/tests.rs` | E1–E3 | 7 tests on hm08: the heights read both sides of the cloth; a garment made inside the one under it is raised clear of it; one already clear barely moves; the lift spreads but never falls below the need; the push-out clears what the lift left and spares what is hidden; a tucked top is hidden inside the bottom and nowhere above it; the cages hold the garment between them |
| `fit/mod.rs`, `fit/resolve.rs` | E2 | `fit_raised`, Phase C's fit on a raised cage; the resolve holds a vertex over what is worn only out of the skin |
| `wardrobe/mod.rs` | E1–E4 | `WardrobeStack`; `WardrobeGarment::fit_over`, `layer_street`, `cages`, `cover`, `tucked_under`, `set_tucked`, `drawn`, `pushed`, `lifted`; `wardrobe_layer_clearance` |
| `tools/human/wardrobe/test_garments.mjs` | E4 | the jumper and the jacket, made on the bare body 10 and 18 mm off it |
| `tools/human/wardrobe/checks/e.mjs` | E4 | 4 bodies × 2 outfits × the rest, the street rest and 9 poses; the cages, the tuck, the time; the pictures |

## The check (`docs/adam/wardrobe/phase-e/`): 8 of 8

On the heavy man, the thin woman, the 14-year-old boy and the 6-year-old boy, each in a tucked outfit (shirt, trousers,
jumper, jacket) and an untucked one (trousers, shirt, jumper, jacket). PROMPT asks for 3 bodies; the child is the fourth.

| | Result |
| --- | --- |
| The cages | on the body cage's ids, the outer at least ε out; 10–15 mm apart (median), the stack of four up to 29 mm |
| No layer inside the one under it at rest | 48 pairs, the worst 0.16 % (jumper over shirt, the teen) |
| In the street rest | 48 pairs, the worst 0.41 % (jacket over jumper, the child) |
| Over the range of motion | 432 pairs, the worst 1.67 % (jacket over jumper, the child, elbows 140), 0 over 2 % |
| Each layer out of the body at rest | the worst 0.13 % (the jumper on the heavy man) |
| Deterministic | the same bytes again |
| An outfit of four within 40 ms | 33.8 ms median, 44.9 ms the most; over the stack 8.3 ms a garment, alone 2.6 ms |
| The tuck | nothing above the waistband's strip hidden (the highest 39–46 mm under its top); of the shirt's triangles 8 cm below it, 274 of 274 hidden on the adult, 272 of 282 on the teen, 296 of 328 on the child |

Reported, not gated:

- **§8's warning, the stack's strain:** 12 of 32 jumpers and jackets fitted over the stack have more than 0.5 % of their area
  past `strainFail`. The worst is the jacket on the thin woman, 3.46 % (0.56 % alone). It is at the armpit and the
  shoulders, where the raised cage grows faster than the cloth. The importer warns on it (Phase H).
- **The lift:** at most 16 mm under the shirt and trousers, 24 mm under the jumper, 32 mm under the jacket.
- **The push-out:** at most 1054 vertices moved over a fit, 51 mm the most; in the street rest 1361 vertices, 91 mm.
- **Fitted alone**, the baseline: 22 of 48 pairs over 0.5 %, the worst 93 % (the trousers through the shirt).

The pictures:

- `stack.png`: the stack layer by layer (shirt and trousers, + jumper, + jacket), from the side, posed, and the jacket
  fitted alone. Red is inside the layer under it.
- `slices.png`: the chest, the waist and the hip cut through, each garment alone and stacked.
- `tuck.png`: the shirt tucked and untucked, from the front and the side.

## What the check caught, in order

1. **The measure counted other body parts.** A sleeve's vertex measured the torso's cloth behind it as "under" it. The
   line from its own region's skin, crossed only by triangles of that region, took the rest from 20 pairs over to 9.
2. **The tuck hid the shirt above the waistband.** Hidden over the trousers' cage cover, the shirt went missing up to 71
   mm above it. Hidden over the trousers' body hide mask instead, the highest hidden triangle is 39 mm under it.
3. **Skin lines for every vertex were exact but slow:** 70 ms an outfit. A height field per cage triangle does most of
   the garment in under a millisecond, and the lines are kept for the regions' seams, where its planes don't meet.
4. **Several anchors' planes diverged.** Reading the field from every anchor put pushes of 1–11 m; the main anchor's
   plane only.
5. **The test garments were too tight.** A jacket 9 mm off the body over a jumper 6 mm off it stretched past
   strainFail over 10 % of the child's jacket. With a jumper's and a jacket's ease (10 and 18 mm), 3.5 % at most.
6. **The outfit took 44.6 ms.** Timed stage by stage, the raised fit's push-out off the skin took 8–18 ms an outfit:
   the raise brings a jacket's armpit nearer the skin, and held to ε there it pushed 4000 of its vertices over 4
   rounds. Over what is worn, a vertex is now held only out of the skin (§7.4: the layer below stands for the skin):
   3–7 ms. The seams' lines start each walk from the triangle found last, skip a garment with none of the vertex's
   regions, and make each worn garment's BVH on its first query: 33.8 ms.
7. **The street rest's armpit.** A child's arms brought down put a jacket's sleeve 49 mm into the jumper's sleeve,
   where the sleeve's underside is bound to the torso's cage and the field reads the torso's cloth. The seams now take
   every vertex bound to another region's triangle: 0.52 % to 0.41 %.

Tried and dropped, with no change: the lift capped by the body on the other side, a smoother lift, more rounds of the
street rest's push-out. Skipping the walk's check after the first round of lines saved 2 ms and took the rest's worst
from 0.16 % to 0.47 %.

## Open

- **The armpit.** Over the poses a jacket goes up to 1.7 % (50 mm deep) into the jumper's sleeve with the arms up,
  inside §14's 2 %. The stack's strain is there too.
- **HGLD's `innerCage`, `outerCage` and the tuck** are made by the runtime here; Phase H fills them at import, with the
  stack's strain warning.
- **Not ours:** clippy's older notes in `format.rs` (Phase A), `geom/cg.rs` (Phase B), `pose.rs` and `wardrobe/mod.rs`'s
  age test.
