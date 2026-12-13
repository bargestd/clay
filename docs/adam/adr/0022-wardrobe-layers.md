# ADR-0022: The Wardrobe's layers: heights over the body cage, the stack fit, the seams' lines and the tuck

Status: accepted (Wardrobe Phase E), 21 Nov 2026. Kobina asked for every phase to run without a stop, so this is
decided in the phase and recorded here for his review. Reversible: the layering is one module (`wardrobe/layers/`)
behind `WardrobeStack` and `WardrobeGarment::fit_over`, `layer_street`, `cages` and `tucked_under`. Phase C's
`fit` is unchanged for a garment worn alone.

## Context

- **§8:** each garment has an inner and an outer cage, the outer = the inner + its thickness + ε. An outfit is fitted
  in layer order, each garment to the outer cage of what is under it. A tuckable top is fitted to the body and the
  bottom over it, "with a hide-mask strip under the waistband". At most 4 layers. The importer warns when a garment's
  thickness would push the outer layers past the strain thresholds.
- **§7.4** has the push-out's φ measured against "the outer cage of the layer below" once there is one.
- **§14:** an outfit of six fitted in at most 40 ms (median) at the editor level, and at most 0.5 % of a garment's
  vertices through the layer under it at rest, 2 % over the range of motion.
- **I7:** nothing per frame beyond skinning. The street rest (the fit reposed for the street, Phase D) is fitted once a
  body, so a push-out there is allowed.
- The body cage (ADR-0018) is coarse: 1500 vertices. A garment's vertex is bound to K anchors on it, the main anchor
  carrying the most weight.

## Decision

### E1: heights, not separate cage meshes

A garment's layer is measured as **heights over the body cage**: for each cage vertex it covers, the lowest and highest
height of the cloth bound there, over the main anchor's triangle plane (`layers::heights`). The cages are the body cage
raised along its vertex normals: the inner by the lowest height, the outer by the highest + ε (`layers::cages`). They
share the body cage's ids, so HGLD's `innerCage` and `outerCage` are two float arrays on the cage's topology (filled at
import, Phase H). On the four test bodies the cages are 10–15 mm apart (median), and the stack of four is at most 29 mm
thick over the body cage.

### E2: the stack fit

`WardrobeStack` holds what is worn so far on one body. `fit_over` fits each garment over it, in layer order:

1. **A plain fit** (Phase C's, without the push-out) on the body.
2. **The need.** Each vertex's height over its main anchor's plane is read against **the field**: per cage triangle, a
   4×4 grid of the highest worn height, read the same way, less the triangle's own bulge (a least-squares quadratic of
   the body over the triangle), so a flat plane over a curved body doesn't read the cloth as lower than it is. The
   need is what lifts the vertex ε clear of it.
3. **The lift.** The needs are laid on the cage's corners (the largest one at each) and spread over the cage by the
   template's `relax` passes, never below the need.
4. **The raised fit.** Phase C's fit again on the cage raised by the lift, with its push-out off the skin. **A vertex over
   what is worn is held only out of the skin (φ ≥ 0), not ε off it:** the layers under it hold the ε (§7.4). Held to ε
   there, a jacket's armpit, which the raise brings nearer the skin, pushed 4000 of its 4700 vertices over 4 rounds:
   5 ms a garment.
5. **The push-out off the field:** 3 rounds of each vertex still within 1 mm of the field, moved along its main
   anchor's normal, the moves relaxed over the cloth.
6. **The push-out off the seams' lines.** Where the cage's regions meet (the armpit, the shoulder, the crotch, the
   neck), the planes of neighbouring triangles don't meet, and the field misreads. There, and wherever a vertex is bound
   to a cage triangle of another region than its own (a sleeve's underside bound to the torso), each vertex is
   measured as E4 measures it: along the line from its closest skin of its own region, against the outermost crossing
   of that line by a worn triangle of that region. It is moved out along that line. The closest skin is found by Phase
   C's walk from the triangle it found last, checked by a BVH query no wider than the walk; each worn garment's BVH is
   made when a line first meets its regions, and a garment with none of the vertex's regions is skipped.
7. The garment's heights, its field cells and its triangles are added to the stack.

`layer_street` does steps 5–7 on the street rest: each garment is reposed there on its own (Phase D) and then pushed
clear of what is under it.

**A hem hanging past what it binds** (29 Nov 2026, the police shirts worn out: `uniforms.md`). A top binds the neck,
the torso and the upper arms. A hem below the torso is bound to the torso's lowest triangles, past their edge and
under their plane. Steps 2–6 read it wrongly there. The field under its clamped anchor is the trousers' at the hip,
so the need asked a lift of 48 mm. The raised fit then swung the hem on the tilted frames, up to 30 cm on the woman.
Step 6 measured it from the belly's skin and drew it 5 cm toward the fly. Now a vertex **hangs** when it is past its
main anchor's triangle by more than half a triangle (fully at one and a half) and its nearest skin is a thigh the
garment doesn't bind (`layers::hanging`). Its need, and both push-outs, are scaled by one less its hang. After the
raised fit it is held where the plain fit put it, moved along its triangle's normal by that triangle's mean lift
(`hold_hanging`), and then pushed out of the skin. Where the lift reaches none of the triangles a hanging vertex is
anchored to, it has nothing to hold and the step is skipped (`lift_reaches`). The Wardrobe's own tops over its
trousers fit as before, bit for bit (a sweatshirt over jeans moves 0.035 mm), and the stack's time is as before.

**The plain fit carries a hanging hem too** (Phase C's refit, `fit/refit.rs` `carry_hanging`). The binding keeps
each vertex's hang on the authoring body (`Bound::hang`). By its hang, a vertex takes the cage's move under its
anchors with its offset as bound, turned only by the best rotation of the whole cage the garment binds, not by its
own triangles' frames. On a heavy man the hip's triangles turn under the belly. A hem 20 cm past them, turned with
them, went 25 mm into the crease of the thigh. The lower pockets and the cloth under them are bound to other
triangles; they swung apart, and the hem was jagged. On its own body the carry changes nothing, and a turned body
turns the garment with it (Phase C's test). The hang counts only a thigh's skin. Taken over any skin the garment
doesn't bind, it also caught trouser hems over the feet, maxi hems, shoe collars and hat brims: 116 of the library's
287 garments fitted otherwise, by up to 9 cm. Over the thighs alone, 33 change: the 16 police shirts, and 17 of the
Wardrobe's tops by at most 4.6 mm, their QA as before to 0.01 %.

### E3: the tuck

At import, on the band's reference body, the bottom's body hide mask (Phase F's, with its margin and the slit at the
waistband) marks the skin it covers. A tuckable top's triangle is hidden when the closest skin of its own region has
all three corners covered (`tucked_under`). Those vertices are left where the fit puts them: the push-outs skip them,
and the stack doesn't count them. The strip under the waistband stays drawn because Phase F's mask leaves a margin
uncovered there. On the test bodies, the highest hidden top triangle is 39–46 mm under the waistband's top, and
nothing above it is hidden.

The first try hid the top's triangles over the bottom's cage cover. That hid the shirt up to 71 mm *above* the
waistband, where the trousers' cage cells reach past the cloth.

### E4: the measure

A garment's clearance over the one under it is measured per vertex (`wardrobe_layer_clearance`). The line runs from
its closest skin point **of its own region**, along that skin's normal. The lower garment's outermost crossing of it,
**by a triangle with a corner of that region**, is subtracted from the vertex's height. Without the region filter, an
arm's vertex measured the torso's cloth behind it as "under" it.

### §8's strain warning, not a gate

A garment stretched over a stack strains where the raised cage grows faster than the cloth: the armpit and the
shoulders. On the test outfits, 12 of 32 jumpers and jackets fitted over the stack have more than 0.5 % of their area
past `strainFail`. The worst is the jacket on the thin woman: 3.5 %, against 0.56 % alone. §8 makes this the
importer's warning, so the check reports it (`strainWarnings`), and Phase H's importer warns on it.

The test garments are made with ease. A jumper is 10 mm off the body and a jacket 18 mm. At 6 and 9 mm the child's
jacket strained over 10 % of its area. A real jacket is cut larger than the jumper under it.

## Measured

On 4 bodies (heavy man, thin woman, 14-year-old boy, 6-year-old boy) × 2 outfits (tucked: shirt, trousers, jumper,
jacket; untucked: trousers, shirt, jumper, jacket). The worst pair's share of the upper garment's vertices inside the
one under it:

| Approach | Rest | Street rest | Over the poses | Outfit |
| --- | --- | --- | --- | --- |
| Each garment fitted alone | 22 of 48 pairs over 0.5 %, the worst 93 % | | | |
| The lift only, measured without the region filter | 20 of 48 over | 48 of 48 over | 301 of 432 over | |
| The region filter, a 2 cm reach | 9 over | 24 over | 7 over | |
| Skin lines for every vertex | 0.05 % | 0.07 % | 1 over (2.8 %) | 70 ms |
| The field only | 11 over | 21 over | 20 over | 5 ms of push-out |
| The field and the seams' lines | pass | pass | pass | 45 ms |
| … the raised fit held out of the skin only over the stack | pass | 0.52 % | pass | 37 ms |
| … and the seams by region (the decision) | **0.16 %** | **0.41 %** | **1.67 % (0 of 432 over)** | **34 ms median** |

- **Out of the body at rest:** 0.13 % at most (the jumper on the heavy man), against Phase C's 0.5 %.
- **Deterministic:** the same bytes again.
- **The time:** 33.8 ms median, 44.9 ms the most, for four layers. Each over the stack takes 8.3 ms median, and alone
  2.6 ms. Of an outfit: the raised fits' push-out off the skin 3–7 ms, the seams' lines 14 ms, the BVHs of what is
  worn 2.6 ms, the plain fits 0.9 ms, the field's push-out 0.6 ms. An outfit of six adds shoes and a hat, which attach
  (Phase G) and don't stack.

Tried and dropped:

- **Every field cell read from several anchors.** Tilted planes put pushes of 1–11 m.
- **Rays along the anchor's normal** instead of the skin's line. More vertices were missed.
- **Caps on the seams' push.** The street rest failed, and the strain didn't move.
- **The lift capped by the free space** along each cage normal (the arm, seen from the torso under it). Only 40 cage
  vertices have the body within 12 cm on the other side, and nothing changed.
- **A smoother lift** (8 spread passes). Nothing changed: the raise brings the armpit near the skin either way.
- **The walk unchecked after the first round of the seams' lines.** The rest's worst rose from 0.16 % to 0.47 %.

## Consequences

- An outfit is fitted in layer order on one body, and each garment's result depends on what is under it. An edit that
  takes one garment off refits the ones over it.
- Phase H fills HGLD's `innerCage`, `outerCage` and the tuck at import, and warns on the stack's strain.
- The armpit is the weak place. Over the poses (arms up, mostly), up to 1.7 % of a jacket goes into the jumper's sleeve,
  up to 50 mm deep, inside §14's 2 %. The push-out over the stack moves up to 1000 vertices, by 51 mm the most.
- No dependency was added.
