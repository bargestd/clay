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
TOP, BOTTOM = 1.746, 1.436


def _len(v):
    return np.sqrt((v * v).sum(-1))


def ell(P, c, r, p: float = 2.0):
    """an ellipsoid (p = 2) or a squarer one (p > 2), as an approximate distance"""
    q = np.abs((P - np.asarray(c)) / np.asarray(r))
    k = (q ** p).sum(-1) ** (1.0 / p)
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


def head_sdf(P: np.ndarray, female: bool, part: str = "all") -> np.ndarray:
    P = np.asarray(P, np.float64)
    f = female
    # the skull and the mass of the face
    d = ell(P, (0, 1.662, -0.006), (0.0775, 0.083, 0.097))
    d = smin(d, ell(P, (0, 1.632, 0.016), (0.065 if f else 0.0665, 0.084, 0.0745)), 0.03)
    # the jaw: squarer than an ellipsoid, the man's wider and deeper
    d = smin(d, ell(P, (0, 1.567, 0.010), (0.0535 if f else 0.0575, 0.0495 if f else 0.0525, 0.069), 2.6 if f else 2.7), 0.02)
    d = smin(d, sph(P, (0, 1.5335 if f else 1.5325, 0.0745 if f else 0.0775), 0.0212 if f else 0.0222), 0.026 if f else 0.022)
    # cheekbones, and the fullness of the cheek below them
    d = smin(d, both(sph, P, (0.0455, 1.607, 0.054 if not f else 0.0555), 0.0225), 0.03)
    d = smin(d, both(sph, P, (0.035, 1.578, 0.058), 0.0200), 0.035)
    # the brow
    d = smin(d, cone(P, (-0.034, 1.649, 0.0805), (0.034, 1.649, 0.0805), 0.0098 if f else 0.0112, 0.0098 if f else 0.0112), 0.022)
    # the neck: from under the skull and the jaw down to its root, a little forward at the top
    k = 0.86 if f else 1.0
    d = smin(d, cone(P, (0, 1.605, -0.034), (0, 1.50, -0.002), 0.056 * k + 0.004, 0.054 * k), 0.03)
    d = smin(d, cone(P, (0, 1.56, 0.006), (0, 1.43, -0.004), 0.052 * k, 0.061 * k), 0.02)
    if part == "skull":
        return d
    fine = part == "all"        # the mesh leaves out what is smaller than its triangles: the paint has those
    # eye sockets, and in each the closed curve of the eye
    d = smax(d, -both(ell, P, (0.0325, 1.6265, 0.1005), (0.0205, 0.0125, 0.0155)), 0.012)
    d = smin(d, both(sph, P, (0.0318, 1.626, 0.0752), 0.0128), 0.006)
    # the nose: bridge, tip, wings
    d = smin(d, cone(P, (0, 1.636, 0.085), (0, 1.593, 0.1035 if f else 0.105), 0.0072 if f else 0.008, 0.0102 if f else 0.0125), 0.012)
    d = smin(d, sph(P, (0, 1.5885, 0.1075 if f else 0.111), 0.0098 if f else 0.012), 0.008)
    d = smin(d, both(sph, P, (0.0112 if f else 0.0135, 1.584, 0.0955 if f else 0.0965), 0.0088 if f else 0.0106), 0.007)
    if fine:
        d = smax(d, -both(ell, P, (0.0075, 1.5772, 0.105), (0.0042, 0.003, 0.0062)), 0.003)
    # the mouth: the mound it sits on, the two lips, the line between them
    d = smin(d, ell(P, (0, 1.556, 0.0695), (0.034, 0.024, 0.026)), 0.02)
    d = smin(d, ell(P, (0, 1.5632, 0.0905), (0.0235, 0.0082 if f else 0.0074, 0.0105)), 0.006)
    d = smin(d, ell(P, (0, 1.5498, 0.0892), (0.0205, 0.0094 if f else 0.0086, 0.0112)), 0.006)
    if fine:
        d = smax(d, -ell(P, (0, 1.5567, 0.105), (0.026, 0.0016, 0.008)), 0.0025)
        d = smax(d, -cone(P, (0, 1.577, 0.104), (0, 1.5675, 0.1045), 0.0026, 0.003), 0.004)    # the groove under the nose
    d = smax(d, -sph(P, (0, 1.5395, 0.1005), 0.0072), 0.008)                                   # the dip under the lower lip
    # ears: a flat lobe leaning back, hollowed
    for sx in (1.0, -1.0):
        q = P - np.array([sx * 0.0785, 1.612, -0.008])
        q = np.stack([q[..., 0] + sx * 0.42 * q[..., 2] - sx * 0.1 * (q[..., 1]), q[..., 1] + 0.18 * q[..., 2], q[..., 2]], -1)
        e = ell(q, (0, 0, 0), (0.0075, 0.0305, 0.0185), 2.3)
        if fine:
            e = smax(e, -ell(q, (sx * 0.006, 0.002, 0.003), (0.006, 0.019, 0.0105)), 0.004)
        d = smin(d, e, 0.006)
    return d


# the columns of the mesh: degrees from the front, to one side (the other mirrors them). The front of the face is
# close-set, with a column on each landmark (the wing of the nose, the corners of the eye and the mouth)
COLS = [
    [0, 4, 8, 11.5, 15.5, 20.5, 25.5, 31, 37, 44, 52, 61, 71, 82, 93, 103, 113, 127, 145, 163, 180],
    [0, 10, 21, 34, 52, 78, 104, 135, 180],
    [0, 40, 100, 180],
]
#: the heights a level's rings must include (brow, eye, nose, mouth, chin; the ear's top and bottom)
KEYS = [
    (1.447, 1.468, 1.49, 1.512, 1.521, 1.532, 1.5415, 1.5498, 1.5567, 1.5632, 1.571, 1.5775, 1.5885, 1.600, 1.6125, 1.6195, 1.6265, 1.6335, 1.641, 1.649, 1.659, 1.672, 1.69, 1.708, 1.724, 1.737),
    (1.47, 1.515, 1.535, 1.5567, 1.584, 1.6265, 1.649, 1.69, 1.73),
    (1.515, 1.60, 1.69),
]


def theta(level: int) -> np.ndarray:
    a = np.radians(COLS[level])
    return np.concatenate([a, -a[-2:0:-1] % (2 * np.pi)])


def head_tube(female: bool) -> Tube:
    from .body import w_neck
    t = Tube("head", BOTTOM, TOP, step=0.00125, nt=384, region=FACE, rings=(len(KEYS[0]) + 6, len(KEYS[1]) + 1, len(KEYS[2]) + 1), keys=KEYS,
             ends=("open", "pole"), weights=w_neck, theta=[theta(k) for k in range(3)])
    t.R = envelope([Field(lambda P: head_sdf(P, female, "mesh"))], t, rho_max=0.135, step=0.004)
    return t
