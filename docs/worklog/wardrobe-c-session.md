# Wardrobe Phase C session (21 Nov 2026)

Phase C, the fit (C1–C7), is in `wasm/accra-human/src/wardrobe/fit/`, and ADR-0019 records its decisions. No
dependency was added, and Clay was not touched. The phases run on without a stop (Kobina at 0.8).

## Built

| File | Task | What it does |
| --- | --- | --- |
| `fit/mod.rs` | | the garment as the fit holds it (adjacency, rigid groups, slivers, template), the body cage's state on a body (`CageAt`), the scratch buffers, `fit()` |
| `fit/bind.rs` | C1 | regions by a vote, region-consistent candidates by a Dijkstra walk over the cage (18 linked region pairs), continuous truncated weights, the push-out's probes |
| `fit/detail.rs` | C2 | S by normal-only smoothing with rigid groups pinned, D in S's vertex frames, the detail energy |
| `fit/refit.rs` | C3 | §7.1–7.2 on a new body; `loose` scales the height over the body's cage |
| `fit/surface.rs` | C4 | the skin by region (own and linked), the closest-point walk |
| `fit/resolve.rs` | C4 | the need on the cage, relaxed, the push along the skin's normal, smoothed; the walk checked every 2.5 mm of travel; the guard |
| `fit/rigid.rs` | C5 | Kabsch per group, rigidScaled's clamp, the falloff rings |
| `fit/report.rs` | C6 | strain as written and the fit's own (by count and by area), penetration, contact, rigidity, detail per unit of area |
| `fit/tests.rs` | C7 | 8 tests: identity (also quantised), rigid motion, a normal offset under `regular` and `loose`, rigid groups, the push-out, no anchors across sides, determinism, folds |
| `wardrobe/mod.rs` | | `WardrobeBody`, `WardrobeGarment`: bind, fit, report, `strains` and `distances` (I2's overlays) |
| `tools/human/wardrobe/checks/c.mjs` | C7 | every test garment of every band fitted to its band's bodies, the gates, the pictures |

## The check (`docs/adam/wardrobe/phase-c/`): 40 of 40

The check runs 176 fits: 8 garments × 4 bands (the adults' 10 bodies, the teens' 6, the child's 2, the infants' 4).
Each fit uses the binding quantised as HGLD v1 stores it.

| | Result |
| --- | --- |
| On its own body | the garment back within 0.0034 mm |
| The fit's own strain (footwear's 22 fits in Phase G) | p99 0.276 at the median, 0.642 at the worst (shorts on the muscular man); past 0.5: at most 0.415 % of a garment's area (gate 0.5 %); `fitted` p99 0.07 |
| Strain as §7.9 writes it (the body's change in it) | p99 0.455 at the median; reported |
| Inside the body | at most 0.054 % of a garment's vertices (gate 0.5 %), the deepest 0.26 mm; in another limb where the body touches itself: 0.03 % |
| Rigid groups | 0 mm |
| Detail energy | at least 0.904; the fold shirt (3 mm folds, 4 cm apart) 0.98–1.10 on every adult |
| Deterministic | the same bytes twice, and from a garment bound afresh |
| Time (Node's wasm, one thread) | one garment 2.1 ms median (gate 8); the shirt, 4,780 vertices, 4.9 ms; an outfit of 6, 10.5 ms (gate 40) |

The pictures:

- `fit-adults.png`: two outfits on the 10 adults.
- `fit-strain.png`: the fit's own strain, plus a row of the strain as written for comparison.
- `fit-minors.png`: the teen, child and infant bands, each from its reference, with the base layer on every body
  (W12).
- `fit-folds.png`: the fold shirt.

## What the check caught, in order

1. **Crotch-seam needles.** The procedural crotch seams have triangles of 0.01°, at strain 3,191. Slivers under 5° are
   now counted and left out of the strain.
2. **A trouser leg pushed into its own thigh, 47 mm deep.** It was measured against the other thigh where a heavy
   man's thighs touch, and pushed further each round. Vertices are now measured against their own region's skin and
   its links, and the overlap is reported as `contact`.
3. **Too slow.** The first push-out queried the BVH for every vertex: 15 ms median, 25 ms for the shirt. A walk from
   the last closest triangle, measuring only the vertices that moved, brought it to 1.9 ms.
4. **Strain mostly measured the body.** The skin itself has p99 0.49 from the reference to an average man. The fit's
   own strain, against the body's change carried by the cage, is now the one gated (ADR-0019).
5. **Tangential jitter from the detail.** Plain smoothing slid vertices sideways. Normal-only smoothing took p99 from
   0.63 to 0.26.
6. **A button 0.07 mm off rigid.** It had been smoothed to a point. Rigid groups are now pinned in the smoothing.
7. **The push-out made things worse.**
   - The infant tee went from 0 % inside to 2.8 %: pushed along the cage's normal, the armpit was pushed into the
     arm. Pushes now go along the skin's normal.
   - The guard came next: a push that leaves a vertex deeper is halved, then undone.
   - Undoing a push whole notched the 11y M's shorts at the crotch, at strain 11. Halving it first fixed that.
   - A heavy man's crotch still went from 2 vertices inside to 18 (25 mm deep). The walk had stopped on the near
     thigh. A BVH check no wider than the walk's distance, every 2.5 mm of travel, fixed it (0 inside). A check after
     every push did too, but cost 10.6 ms a garment.
8. **The per-triangle gate.** "No triangle past 0.5" failed 146 of 176 fits, almost all on 1–2 mm triangles the
   fixtures copied from the body's nipples and armpits. The gate now reads §14 over the share of the area
   (ADR-0019).
9. **Detail on a smaller body.** The 11y M's shorts were at 0.798. The energy grows with size², so it is now taken
   per unit of area.

**Tried and dropped:**

- Carrying an anchor's in-plane offset with its triangle's own stretch made p99 worse on 5 of 6 fits.
- Pushing along the cage's normal for vertices that are clear themselves sent the infant tee's p99 from 0.37 to 0.50.

## Open, for the phases that own them

- **G3, the shoes.** A shoe's sole is rigid, and the foot grows, so the toe cap stretches: p99 0.82, and 1.55 % of the
  area past 0.5. The sole must become rigidScaled along the foot (§7.10).
- **E, the layers.** The fixtures' tops and bottoms both sit at ε and interleave where they overlap. The tops' manifests
  say layer `mid` where the registry says inner.
- **D, the poses.** Penetration over the range of motion.
- **The elderly woman's chest.** A top has up to 5.6 % of its area past 0.25 (a warning, not a failure). The breasts sag
  past the coarse cage.
