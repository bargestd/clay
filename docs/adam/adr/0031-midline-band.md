# ADR-0031: The midline band: a skin-tight garment bound to both sides where it crosses the body's midline

Status: accepted (Bespoke phase 4), 24 Nov 2026. Decided in the phase to meet its done-when; recorded here for
Kobina's review.

Reversible: the band is a fit template's `midline` (registry.json), the skin-tight template's alone at 0.03 m. Set it to
0 (or leave it out) and every garment on that template binds as before, to the bit. The other templates have none, and
their garments bind as before.

## Context

- **Phase 4's shells** (the bra, the brief, the bikini's two pieces, the booty shorts) are skin-tight: their outer
  surface 3.5 mm off the reference's skin, on the skin-tight template (σ 8 mm, r 3 cm, K = 4 anchors).
- **Fit strain at rest failed on the midline.** A brief's back crosses the buttocks' cleft and the booty shorts' front
  crosses between the thighs. There the cloth stands off the cage (the cage's own surface dips into the cleft), and
  the binding (C1) anchored each vertex to its K nearest cage triangles. Along the midline those were one side's or the
  other's, a point at a time: the cage is not a mirror there. On a body whose two sides part at the midline (a heavy
  woman's buttocks, a thin woman's thighs), neighbouring vertices followed different sides, and the triangles on the
  line were strained past 0.5:

  | Garment | Body | Strain past 0.5 (share of the area) |
  | --- | --- | --- |
  | brief | heavy F | 0.76 % |
  | bikini bottom | heavy F | 1.03 % |
  | booty shorts | thin F | 0.73 % |
  | booty shorts | heavy F | 0.63 % |

  §14's gate is 0.5 %.
- **What was measured and dropped:**
  - a midline span of the brief, cut so the line had its own vertices: worse;
  - the fitted and regular templates on the shells (wider σ and r): worse at rest, and no midline in them;
  - the band first written:
    - the anchors merged and cut back to K = 4 by weight, the two sides' proportions distorted: worse;
    - the band across the front under the crotch: the cloth there lies on the cage, and binding it to both thighs
      strained a thin woman's crotch;
    - the band's place across taken from the smooth surface S's x, not the cloth's rest x: S's midline is not the
      cloth's, and λ was wrong;
    - gated by the cloth's normal: the shells are two-sided, so half their vertices face in;
    - gated by the distance to the skin rather than the cage: worse.

## Decision

A fit template may name a **midline band**, `midline`: its half-width wm, in metres. The skin-tight template's is 0.03.
For each vertex v of the garment:

1. **Its strength.** band[v] = smoothstep(d0; 3 mm, 8 mm) × smoothstep(|dz|; 0.3, 0.7), smoothed over the cloth with
   six Jacobi passes (each vertex half itself, half its neighbours' mean):
   - d0 is the distance from v to the cage;
   - dz is the z part of the unit direction from its nearest anchor's foot to v.

   So the band holds where the cloth stands off the cage, behind it or in front, and fades to nothing where the cloth
   lies on the cage or stands off below it (the crotch).
2. **Its width.** wb = wm × band[v].
3. **The binding.** A vertex whose rest |x| < wb is bound to both sides at once:
   - the anchors of the band's two edge points, (−wb, y, z) and (+wb, y, z), each found as a vertex's are (its region
     its closest allowed triangle's, the walk and the excess as before);
   - weighted (1 − λ) and λ, with λ = smoothstep((x + wb) / 2wb) from the vertex's rest x;
   - merged, the (K+1)-th largest weight subtracted from all, renormalised, and cut to K.

   The stretch when the two sides part is spread over the band, not left in the triangles on the line.
4. **Everything else is as before.** A vertex outside the band is bound exactly as before, to the bit.

The band is computed by the binding (`fit/bind.rs`), so the runtime's Fitter, which binds a garment on each body
(`X.bind`), does the same.

## Consequences

- **Fit strain at rest, worst row of each garment after:**

  | Garment | Body | Before | After |
  | --- | --- | --- | --- |
  | brief | heavy F | 0.76 % | 0.02 % |
  | bikini bottom | heavy F | 1.03 % | 0.02 % |
  | booty shorts | thin F | 0.73 % | 0.38 % |
  | booty shorts | heavy F | 0.63 % | 0.36 % |

  The booty's front was then laid on the skin before the crotch (the cling, Phase 4's worklog); with it, Phase 4's
  check has the booty at 0.26 % (thin F) and 0.28 % (heavy F), the brief at 0.02 % and the bikini bottom at 0.02 %
  on the heavy woman.
- **Only the skin-tight template has a band.** A garment on another template binds as before, to the bit: its binding
  was compared before and after.
- **The cost** is at bind time only: two more anchor walks for a vertex in the band (a few hundred of a brief's
  vertices), and the strength's smoothing. Nothing per frame.
- **The crate's tests:** the 86 wardrobe tests pass.
- **Open:** a body whose midline is far off x = 0 (a pose at rest that isn't symmetric) would put the band off the
  cloth's line. The references and the street's rest are symmetric.
