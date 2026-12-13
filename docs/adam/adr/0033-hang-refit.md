# ADR-0033: A hang's refit: its displacement smoothed over the cloth where it stands off the cage

Status: accepted (Bespoke phase 5, P5.1), 24 Nov 2026. Decided in the phase to meet §14's strain gate; recorded here
for Kobina's review.

Reversible: the smoothing runs only for a garment whose category the registry marks `hang` (`Garment::hang_passes`
non-zero). With it at 0 a skirt refits as any garment does, to the bit; every other garment's refit is unchanged, and
was compared before and after.

## Context

- **The refit (B5, `fit/refit.rs`)** carries a garment from the body it was made on to another: each cloth vertex is
  a weighted sum of its K anchors' points on the new cage plus their offsets in the anchors' frames. The normal part
  of an offset keeps its length.
- **A hang stands far off the cage.** A skirt's hem is 10–30 cm off the legs' cage; on another body each anchor's
  frame turns a little and the offset turns with it, and neighbours bound to different triangles (between the legs, to
  different thighs) part. The A-line skirt's own strain at rest, past 0.5, as a share of its area:

  | Body | Before |
  | --- | --- |
  | thin F | 3.58 % |
  | average F (the reference) | 0.00 % |
  | heavy F | 5.77 % |
  | muscular F | 6.18 % |
  | elderly F | 2.61 % |

  §14's gate is 0.5 %.

## Decision

A hang's refit is its surface on the authoring body's cage S plus its displacement S′ − S, smoothed over the cloth
where the cloth stands off the cage:

1. **The displacement** d(v) = S′(v) − S(v): S′ the refit on the new cage, S the same binding evaluated on the
   reference cage it was bound on.
2. **Its smoothing:** Jacobi passes, each vertex's displacement held by (1 − a) to its own and drawn by a to its
   neighbours' mean. a is the vertex's height over the cage (its anchors' weighted normal offset), smoothstepped from
   HANG_NEAR (1 cm, none) to HANG_FAR (4 cm, all). The cloth on the body (the waistband, the seat) keeps its own
   displacement and steers the rest.
3. **How far it smooths:** the passes are (HANG_RADIUS / the cloth's mean edge)², HANG_RADIUS 12 cm, at most 128: each
   level smooths over the same distance on the cloth.
4. **The result** S + smoothed d; then the detail (B5's) as any garment's.

The runtime's Fitter refits with the same code (`X.fit`), so the game and the editor fit a hang the same way.

## Consequences

- **Strain at rest after**, the same skirt: heavy F 0.12 %, every other woman 0.00 %; Phase 5's check has every
  skirt and dress on every woman (the worklog has the table).
- **The cost:** at fit time only, the passes over the hang's vertices: on the editor's level (9,216 triangles) a few
  milliseconds, once a fit. Nothing per frame (I7 stands).
- **What it gives up:** a hang's cloth no longer follows each anchor's frame exactly where it stands off the body; it
  follows the neighbourhood's mean. On a body much wider at the hips than the reference the flare's offset is carried
  by the waist and seat's displacement, not by its own anchors, which is what the cloth would do.
