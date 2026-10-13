"""The heads, sculpted as a solid (rounded forms blended into each other, hollows taken out) and then read off as a
tube round the head's upright axis: rings across it, columns up it, close together on the face. The same solid gives
the painted faces their forms (tools/npc/people/faces.py reads it), so paint and shape agree by construction.

Landmarks, rest pose, metres: crown 1.742, brow 1.648, eyes 1.627 at +-0.032, tip of the nose 1.588, mouth 1.557,
chin 1.512. The axis is x = 0, z = 0."""
from __future__ import annotations

import numpy as np

from .rig import FACE
from .tube import Field, Tube, envelope

# (the head's mesh runs down the neck to its root: where it met a separate neck under the jaw, the two coarse surfaces
# crossed in a ragged line on every throat)
TOP, BOTTOM = 1.746, 1.462          # (BOTTOM is body.NECK_JOIN: the torso's mesh ends on the same ring)


def _len(v):
    return np.sqrt((v * v).sum(-1))


def ell(P, c, r, p: float = 2.0):
    """an ellipsoid (p = 2) or a squarer one (p > 2), as an approximate distance"""
    q = np.abs((P - np.asarray(c)) / np.asarray(r))
    k = (q ** p).sum(-1) ** (1.0 / p)
    return (k - 1.0) * min(r)


def ell_sq(P, c, r, p: float):
    """an ellipsoid squared off in plan only (round from the side): a jaw. A shape squared off in height too has a
    band of no curvature round its middle, which the light draws as a line across the face"""
    q = np.abs((P - np.asarray(c)) / np.asarray(r))
    k = np.sqrt((q[..., 0] ** p + q[..., 2] ** p) ** (2.0 / p) + q[..., 1] ** 2)
    return (k - 1.0) * min(r)


def sph(P, c, r):
    return _len(P - np.asarray(c)) - r


def cone(P, a, b, ra, rb):
    """a rod from a to b, rounded, its radius running from ra to rb"""
    a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0.0, 1.0)
    return _len(P - (a + t[..., None] * ab)) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def both(fn, P, c, *args):
    """a form on each side of the face"""
    c = np.asarray(c, np.float64)
    return np.minimum(fn(P, c, *args), fn(P, c * np.array([-1.0, 1.0, 1.0]), *args))


def head_sdf(P: np.ndarray, female: bool, part: str = "all", child: bool = False) -> np.ndarray:
    """`part`: "skull" (no features: what hair is grown on), "mesh" (what the triangles follow), "all" (with the hollows
    too small for triangles: the paint's forms are read off this). `child`: a child's softer face on the same head
    (smaller nose and brow, fuller cheeks, a small chin): the paint for a child is read off it."""
    P = np.asarray(P, np.float64)
    f, c = female, child
    soft = f or c
    # ---- the skull, the forehead, the mass of the face
    d = ell(P, (0, 1.664, -0.008), (0.0768, 0.082, 0.096))
    d = smin(d, ell(P, (0, 1.676, 0.030), (0.066, 0.052, 0.0625)), 0.03)
    d = smin(d, ell(P, (0, 1.618, 0.018), (0.064 if soft else 0.0655, 0.076, 0.0725)), 0.03)
    # ---- cheekbones running back towards the ears, and the soft of the cheek under them
    zy = (0.0485, 1.611, 0.047)
    d = smin(d, both(sph, P, zy, 0.0225 if not c else 0.021), 0.03)
    d = smin(d, both(sph, P, (0.0385, 1.573, 0.0525), 0.0235 if c else 0.0215 if f else 0.0205), 0.034)
    # ---- the jaw: squarer than an ellipsoid, a man's wider and deeper; the chin on the front of it
    d = smin(d, ell_sq(P, (0, 1.567, 0.010), (0.0495 if c else 0.0515 if f else 0.0578, 0.047 if c else 0.0490 if f else 0.0525, 0.069), 2.4 if c else 2.45 if f else 2.75), 0.02)
    chin_r = 0.0185 if c else 0.0200 if f else 0.0222
    d = smin(d, sph(P, (0.0, 1.5355 if soft else 1.5330, 0.0745 if c else 0.0758 if f else 0.0782), chin_r), 0.03)
    # ---- the brow: an arch over each eye, less of one on a woman and a child
    br = 0.0080 if c else 0.0086 if f else 0.0112
    d = smin(d, both(lambda Q, a: cone(Q, a, (np.sign(a[0]) * 0.041, 1.6485, 0.0715), br, br * 0.9), P, (0.003, 1.6462, 0.0838)), 0.02)
    # ---- the neck: from under the skull and the jaw down to its root, a little forward at the top
    k = 0.8 if c else 0.86 if f else 1.0
    d = smin(d, cone(P, (0, 1.605, -0.034), (0, 1.50, -0.002), 0.056 * k + 0.004, 0.054 * k), 0.03)
    d = smin(d, cone(P, (0, 1.56, 0.006), (0, 1.43, -0.004), 0.052 * k, 0.061 * k), 0.02)
    if part == "skull":
        return d
    fine = part == "all"        # the mesh leaves out what is smaller than its triangles: the paint has those
    # ---- eye sockets, and in each the closed curve of the eye
    d = smax(d, -both(ell, P, (0.0335, 1.6265, 0.1005), (0.0222 if soft else 0.0214, 0.0134 if soft else 0.0128, 0.0155)), 0.012)
    d = smin(d, both(sph, P, (0.0332, 1.6262, 0.0748), 0.0130), 0.006)
    # ---- the nose: the bridge, the tip, the wings, the strip between the nostrils
    tip_z = 0.1005 if c else 0.1050 if f else 0.1078
    tip_r = 0.0090 if c else 0.0098 if f else 0.0112
    wing_x, wing_r = (0.0100, 0.0082) if c else (0.0112, 0.0090) if f else (0.0128, 0.0104)
    d = smin(d, cone(P, (0, 1.637, 0.0835 if not c else 0.081), (0, 1.596, tip_z - 0.0075), 0.0074 if soft else 0.0084, tip_r * 0.9), 0.012)
    d = smin(d, sph(P, (0, 1.5885, tip_z), tip_r), 0.008)
    d = smin(d, both(sph, P, (wing_x, 1.5840, 0.0945 if not c else 0.0905), wing_r), 0.010)
    if fine:
        d = smax(d, -both(ell, P, (0.0080, 1.5772, 0.1040 if not c else 0.0985), (0.0044, 0.0027, 0.0062)), 0.0028)
    # ---- the mouth: the mound it sits on, the two lips (the upper with its bow, the lower fuller), the line between
    # (the lips' heights are the paint's: tools/npc/people/faces.py draws the colour to the same lines)
    lu, ll = (0.0080, 0.0102) if c else (0.0100, 0.0128) if f else (0.0092, 0.0120)
    lw = 0.0218 if c else 0.0250
    d = smin(d, ell(P, (0, 1.556, 0.0692), (0.033, 0.024, 0.0262)), 0.02)
    d = smin(d, ell(P, (0, 1.5567 + lu * 0.46, 0.0893), (lw, lu * 0.62, 0.0106)), 0.006)
    d = smin(d, both(sph, P, (0.0056, 1.5567 + lu * 0.66, 0.0938), 0.0046), 0.005)             # the bow's two peaks
    d = smin(d, ell(P, (0, 1.5567 - ll * 0.48, 0.0880), (lw * 0.9, ll * 0.60, 0.0116)), 0.006)
    if fine:
        d = smax(d, -ell(P, (0, 1.5567, 0.105), (lw * 0.96, 0.0014, 0.008)), 0.0020)
        d = smax(d, -cone(P, (0, 1.5772, 0.104), (0, 1.5567 + lu + 0.001, 0.1048), 0.0024, 0.0030), 0.004)  # the groove under the nose
    d = smax(d, -sph(P, (0, 1.5567 - ll - 0.0045, 0.1012), 0.0046), 0.006)                     # the dip under the lower lip
    # ---- ears: a flat shell leaning back and out, with its rim, its hollow and its lobe
    for sx in (1.0, -1.0):
        q = P - np.array([sx * 0.0778, 1.613, -0.008])
        q = np.stack([q[..., 0] + sx * 0.42 * q[..., 2] - sx * 0.1 * (q[..., 1]), q[..., 1] + 0.18 * q[..., 2], q[..., 2]], -1)
        e = ell(q, (0, 0, 0), (0.0072, 0.0305, 0.0185), 2.3)
        if fine:
            e = smax(e, -ell(q, (sx * 0.0065, 0.004, 0.003), (0.0062, 0.0185, 0.0105)), 0.004)
            e = smax(e, -ell(q, (sx * 0.006, -0.008, 0.008), (0.006, 0.007, 0.005)), 0.003)
        d = smin(d, e, 0.006)
    return d


# the columns of the mesh: degrees from the front, to one side (the other mirrors them). The front of the face is
# close-set, with a column on each landmark (the wing of the nose, the corners of the eye and the mouth)
# (the near level's face is no denser than its outline needs: its shading comes from the faces' second sheet, the
# sculpture's own direction texel by texel, tools/npc/people/faces.py)
COLS = [
    [0, 4, 8, 11.5, 15.5, 20.5, 25.5, 31, 37, 44, 52, 61, 71, 82, 93, 103, 113, 127, 145, 163, 180],
    [0, 10, 21, 34, 52, 78, 104, 135, 180],
    [0, 40, 100, 180],
]
#: the heights a level's rings must include (the neck, chin, mouth, nose, eye, brow; the ear's top and bottom)
KEYS = [
    (1.476, 1.49, 1.509, 1.515, 1.522, 1.530, 1.5385, 1.5445, 1.5498, 1.5567, 1.5636, 1.5680, 1.5725, 1.5772, 1.5825, 1.5885, 1.5945, 1.6005, 1.6125,
     1.6195, 1.6262, 1.6335, 1.641, 1.649, 1.659, 1.672, 1.69, 1.708, 1.724, 1.737),
    (1.49, 1.515, 1.535, 1.5567, 1.584, 1.6265, 1.649, 1.69, 1.73),
    (1.515, 1.60, 1.69),
]


def theta(level: int) -> np.ndarray:
    a = np.radians(COLS[level])
    return np.concatenate([a, -a[-2:0:-1] % (2 * np.pi)])


def head_tube(female: bool) -> Tube:
    from .body import w_neck
    t = Tube("head", BOTTOM, TOP, step=0.00125, nt=384, region=FACE, rings=(len(KEYS[0]) + 3, len(KEYS[1]) + 1, len(KEYS[2]) + 1), keys=KEYS,
             ends=("open", "pole"), weights=w_neck, theta=[theta(k) for k in range(3)])
    t.R = envelope([Field(lambda P: head_sdf(P, female, "mesh"))], t, rho_max=0.135, step=0.004)
    t.gap = 0.0025
    return t
