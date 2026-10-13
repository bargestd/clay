"""The heads, sculpted as a solid (rounded forms blended into each other, hollows taken out) and then read off as a
tube round the head's upright axis: rings across it, columns up it, close together on the face. The same solid gives
the painted faces their forms (tools/npc/people/faces.py reads it), so paint and shape agree by construction.

The axis is x = 0, z = 0; the crown is at 1.7485. Every other landmark is a head's own: shape()."""
from __future__ import annotations

import numpy as np

from .rig import FACE
from .tube import Field, Tube, envelope

# (the head's mesh runs down the neck to its root: where it met a separate neck under the jaw, the two coarse surfaces
# crossed in a ragged line on every throat)
TOP, BOTTOM = 1.7485, 1.462          # (BOTTOM is body.NECK_JOIN: the torso's mesh ends on the same ring)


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


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def sph(P, c, r):
    return _len(P - np.asarray(c)) - r


def cone(P, a, b, ra, rb):
    """a rod from a to b, rounded, its radius running from ra to rb"""
    a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0.0, 1.0)
    return _len(P - (a + t[..., None] * ab)) - (ra + (rb - ra) * t)


def both(fn, P, c, *args):
    """a form on each side of the face"""
    c = np.asarray(c, np.float64)
    # (blended where the two meet at the middle of the face: a plain minimum leaves a crease up the brow)
    return smin(fn(P, c, *args), fn(P, c * np.array([-1.0, 1.0, 1.0]), *args), 0.008)


def face_mass(P, c, r, p: float):
    """the face from cheekbones to chin as one form: an ellipsoid squared off in the front view only (seen from the
    front its sides run down nearly straight and turn in round the jaw to a broad chin; from the side it is round).
    `p`: 2 an oval, towards 3 a square jaw"""
    q = np.abs((P - np.asarray(c)) / np.asarray(r))
    k = np.sqrt((q[..., 0] ** p + q[..., 1] ** p) ** (2.0 / p) + q[..., 2] ** 2)
    return (k - 1.0) * min(r)


def column(P, y0: float, y1: float, z0: float, z1: float, rx: float, rz: float, flare: float = 0.0):
    """an upright column, oval in plan (a neck): its centre runs from z0 at y0 to z1 at y1; `flare` widens its foot"""
    t = np.clip((P[..., 1] - y0) / (y1 - y0), 0.0, 1.0)
    w = rx * (1.0 + flare * (1.0 - t) ** 2)
    q = np.sqrt((P[..., 0] / w) ** 2 + ((P[..., 2] - (z0 + (z1 - z0) * t)) / rz) ** 2)
    return np.maximum((q - 1.0) * min(rx, rz), np.maximum(y0 - P[..., 1], P[..., 1] - y1))


def shape(female: bool, child: bool = False) -> dict:
    """A head's measurements (metres, rest pose). The man's and the woman's are read off Kobina's reference pictures
    (13 Oct 2026) with the model laid over them in the pictures' own cameras, landmark by landmark: where the eyes,
    the brows, the nose's base, the mouth's line, the chin, the ears and the hairline are, how wide each is, and the
    head's outline row by row. A child's has a larger skull over a short round face with full cheeks, a small nose
    and no brow to speak of.
    The paint (faces.py) reads the same numbers, so a lip's colour ends where its form does.
    `eye`: half-width, opening above and below its line. `ear`: x, y, half-depth, half-height, how far it stands
    out (the tangent of its angle to the head's side). `nose`: (y, z, radius) of its root, middle and tip, and its
    wing (x, y, z, radius)."""
    if child:
        return dict(cranium=((0, 1.664, -0.012), (0.0800, 0.0880, 0.1000)), fore=((0, 1.682, 0.030), (0.0670, 0.0560, 0.0640)),
                    face=((0, 1.6020, 0.0120), (0.0745, 0.0800, 0.0760), 2.15), chin=((0, 1.5420, 0.0640), 0.0175), cheek=((0.0390, 1.5800, 0.0500), 0.0225),
                    zyg=((0.0500, 1.6120, 0.0460), 0.0190), brow=0.0050, brow_y=1.6465, brow_z=0.0750, muzzle=((0, 1.5600, 0.0640), (0.0320, 0.0240, 0.0270)),
                    eye_x=0.0325, eye_y=1.6262, eye=(0.0158, 0.0060, 0.0045), eye_z=0.0685, socket_z=0.0915,
                    nose=dict(root=(1.632, 0.0780, 0.0066), mid=(1.598, 0.0910, 0.0078), tip=(1.5915, 0.0960, 0.0084), wing=(0.0100, 1.5880, 0.0880, 0.0076)),
                    mouth=dict(y=1.5567, w=0.0225, up=0.0070, lo=0.0090, z=0.0818, smile=0.0030), neck=(0.0410, 0.0400, 0.06), ear=(0.0790, 1.612, 0.0172, 0.0284, 0.42), hairline=1.704)
    if female:
        return dict(cranium=((0, 1.662, -0.012), (0.0725, 0.0860, 0.0950)), fore=((0, 1.678, 0.027), (0.0620, 0.0530, 0.0640)),
                    face=((0, 1.6080, 0.0160), (0.0630, 0.0765, 0.0710), 2.6), chin=((0, 1.5530, 0.0700), 0.0225), cheek=((0.0370, 1.5750, 0.0500), 0.0235),
                    zyg=((0.0450, 1.6160, 0.0470), 0.0190), brow=0.0056, brow_y=1.6540, brow_z=0.0765, muzzle=((0, 1.5700, 0.0720), (0.0340, 0.0260, 0.0290)),
                    eye_x=0.0315, eye_y=1.6330, eye=(0.0172, 0.0039, 0.0035), eye_z=0.0680, socket_z=0.0915,
                    nose=dict(root=(1.640, 0.0765, 0.0078), mid=(1.611, 0.0915, 0.0088), tip=(1.6040, 0.1005, 0.0100), wing=(0.0110, 1.6000, 0.0910, 0.0080)),
                    mouth=dict(y=1.5687, w=0.0262, up=0.0095, lo=0.0128, z=0.0935, smile=0.0018), neck=(0.0460, 0.0450, 0.06), ear=(0.0725, 1.618, 0.0160, 0.0245, 0.5), hairline=1.715)
    return dict(cranium=((0, 1.662, -0.012), (0.0795, 0.0860, 0.0985)), fore=((0, 1.678, 0.024), (0.0730, 0.0540, 0.0640)),
                face=((0, 1.6060, 0.0260), (0.0695, 0.0880, 0.0630), 2.5), chin=((0, 1.5420, 0.0690), 0.0240), cheek=None,
                zyg=((0.0530, 1.6160, 0.0460), 0.0200), brow=0.0085, brow_y=1.6490, brow_z=0.0780, muzzle=((0, 1.5660, 0.0675), (0.0400, 0.0270, 0.0300)),
                eye_x=0.0357, eye_y=1.6290, eye=(0.0159, 0.0032, 0.0027), eye_z=0.0675, socket_z=0.0915,
                nose=dict(root=(1.636, 0.0765, 0.0118), mid=(1.608, 0.0930, 0.0136), tip=(1.6000, 0.1025, 0.0128), wing=(0.0162, 1.5960, 0.0920, 0.0108)),
                mouth=dict(y=1.5641, w=0.0273, up=0.0078, lo=0.0124, z=0.0902, smile=0.0028), neck=(0.0680, 0.0570, 0.07), ear=(0.0810, 1.6150, 0.0170, 0.0262, 0.72), hairline=1.718)


def jaw_line(th, S: dict):
    """the height of the jaw's lower edge round the head: from the chin's foot up to the ear"""
    a = np.clip((np.abs(th) - np.radians(15)) / np.radians(71), 0.0, 1.0)
    return S["chin"][0][1] - S["chin"][1] + 0.003 + 0.034 * (a * a * (3.0 - 2.0 * a)) ** 1.4


def chin_shadow(P, female: bool, child: bool = False) -> np.ndarray:
    """how far the head's own shadow lies on the foot of the neck and the collar (0 none .. 1 full), where the faces'
    sheet (which shades the neck above) has run out: for the vertices' shade (build.py)"""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    k = lambda a, b, v: (lambda t: t * t * (3.0 - 2.0 * t))(np.clip((v - a) / (b - a), 0.0, 1.0))
    return k(1.496, 1.478, y) * k(1.395, 1.44, y) * k(0.115, 0.08, np.hypot(x, z)) * (0.5 + 0.5 * k(-0.06, 0.02, z))


def mouth_line(x, M: dict):
    """the height of the line between the lips across the mouth: a little down at its middle and up at its corners (a
    face at rest that is about to smile, not a sullen one)"""
    return M["y"] + M["smile"] * (np.minimum(np.abs(x) / M["w"], 1.25) ** 2 - 0.22)


def head_sdf(P: np.ndarray, female: bool, part: str = "all", child: bool = False) -> np.ndarray:
    """`part`: "skull" (no features: what hair is grown on), "mesh" (what the triangles follow), "all" (with the hollows
    too small for triangles: the paint's forms are read off this). `child`: a child's head."""
    P = np.asarray(P, np.float64)
    S = shape(female, child)
    M = S["mouth"]
    MY, EY = M["y"], S["eye_y"]
    # ---- the skull, the forehead, the face from cheekbones to chin, the chin's own roundness
    d = ell(P, *S["cranium"])
    d = smin(d, ell(P, *S["fore"]), 0.03)
    d = smin(d, face_mass(P, *S["face"]), 0.028)
    d = smin(d, sph(P, *S["chin"]), 0.03)
    d = smin(d, both(sph, P, *S["zyg"]), 0.035)
    if S["cheek"] is not None:
        d = smin(d, both(sph, P, *S["cheek"]), 0.04)
    # ---- the neck: straight down from under the skull, its back in from the skull's (no roll at the nape), a little
    # wider at its foot
    rx, rz, flare = S["neck"]
    d = smin(d, column(P, 1.40, 1.615, -0.011, -0.004, rx, rz, flare), 0.024)
    if part == "skull":
        return d
    fine = part == "all"        # the mesh leaves out what is smaller than its triangles: the paint has those
    # ---- the brow: a soft arch over each eye (hardly any on a child)
    br, by, bz = S["brow"], S["brow_y"], S["brow_z"]
    ex = S["eye_x"]
    d = smin(d, both(lambda Q, a: cone(Q, a, (np.sign(a[0]) * (ex + 0.0125), by + 0.0015, bz - 0.011), br, br * 0.85), P, (ex - 0.0255, by, bz)), 0.022)
    # ---- eye sockets, shallow, and in each the closed curve of the eye
    d = smax(d, -both(ell, P, (ex + 0.0012, EY + 0.0003, S["socket_z"]), (0.0180, 0.0118, 0.0150)), 0.016)
    d = smin(d, both(sph, P, (ex, EY, S["eye_z"]), 0.0125), 0.006)
    # ---- the nose: its bridge, its round tip, its wings, all one soft form
    N = S["nose"]
    d = smin(d, cone(P, (0, N["root"][0], N["root"][1]), (0, N["mid"][0], N["mid"][1]), N["root"][2], N["mid"][2]), 0.014)
    d = smin(d, sph(P, (0, N["tip"][0], N["tip"][1]), N["tip"][2]), 0.010)
    wx, wy, wz, wr = N["wing"]
    d = smin(d, both(sph, P, (wx, wy, wz), wr), 0.011)
    if fine:
        d = smax(d, -both(ell, P, (wx * 0.80 + 0.0008, wy - wr + 0.0036, wz + 0.0090), (0.0048, 0.0026, 0.0062)), 0.0028)
    # ---- the mouth: the mound it sits on, the upper lip with its bow, the fuller lower lip, the line between
    d = smin(d, ell(P, *S["muzzle"]), 0.022)
    Q = P - np.array([0.0, 1.0, 0.0]) * (mouth_line(P[..., 0], M) - MY)[..., None]            # (the lips' forms follow the mouth's line)
    d = smin(d, ell(Q, (0, MY + M["up"] * 0.46, M["z"]), (M["w"] * 0.86, M["up"] * 0.62, 0.0106)), 0.006)
    d = smin(d, both(sph, Q, (0.0056, MY + M["up"] * 0.66, M["z"] + 0.0045), 0.0046), 0.005)
    d = smin(d, ell(Q, (0, MY - M["lo"] * 0.48, M["z"] - 0.0013), (M["w"] * 0.78, M["lo"] * 0.60, 0.0116)), 0.006)
    if fine:
        d = smax(d, -ell(Q, (0, MY, M["z"] + 0.016), (M["w"] * 0.84, 0.0014, 0.008)), 0.0020)
        d = smax(d, -cone(P, (0, wy - 0.0078, M["z"] + 0.015), (0, MY + M["up"] + 0.001, M["z"] + 0.0158), 0.0024, 0.0030), 0.004)   # the groove under the nose
    d = smax(d, -sph(P, (0, MY - M["lo"] - 0.0045, M["z"] + 0.0125), 0.0046), 0.006)           # the dip under the lower lip
    # ---- ears: a flat shell standing out and back from the head's side, hollowed
    ear_x, ear_y, ear_r, ear_h, lean = S["ear"]
    for sx in (1.0, -1.0):
        q = P - np.array([sx * ear_x, ear_y, -0.008])
        q = np.stack([q[..., 0] + sx * lean * q[..., 2] - sx * 0.1 * (q[..., 1]), q[..., 1] + 0.18 * q[..., 2], q[..., 2]], -1)
        e = ell(q, (0, 0, 0), (0.0072, ear_h, ear_r), 2.3)
        if fine:
            e = smax(e, -ell(q, (sx * 0.0065, 0.004, 0.003), (0.0062, ear_h * 0.62, ear_r * 0.6)), 0.004)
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
def keys(female: bool, child: bool = False) -> tuple:
    """the heights a level's rings must include: the neck, the chin, the mouth with its lips, the nose's base and tip,
    the eye with its lids, the brow, the forehead and the crown (by this head's own landmarks)"""
    S = shape(female, child)
    M, N = S["mouth"], S["nose"]
    my, ey, by = M["y"], S["eye_y"], S["brow_y"]
    cb = S["chin"][0][1] - S["chin"][1]                       # the chin's foot
    ny, ty = N["wing"][1] - 0.0080, N["tip"][0]
    k0 = [1.476, 1.49, cb - 0.008, cb + 0.004, cb + 0.012, 0.5 * (cb + 0.012 + my - M["lo"] - 0.005), my - M["lo"] - 0.005, my - M["lo"] * 0.92, my - M["lo"] * 0.5, my, my + M["up"] * 0.55, my + M["up"],
          0.5 * (my + M["up"] + ny), ny, ny + 0.0055, ty + 0.002, ty + 0.009, 0.5 * (ty + 0.009 + ey - 0.0068), ey - 0.0137, ey - 0.0068, ey, ey + 0.0073, ey + 0.0148, by + 0.003, by + 0.0125,
          1.672, 1.69, 1.708, 1.724, 1.736, 1.7435, 1.7472]
    k0 = sorted(set(round(v, 4) for v in k0))
    k1 = (1.49, round(cb + 0.004, 4), round(my - M["lo"] - 0.005, 4), round(my, 4), round(ny + 0.004, 4), round(ey, 4), round(by + 0.002, 4), 1.69, 1.73, 1.7445)
    return (tuple(k0), k1, (round(cb + 0.004, 4), round(0.5 * (my + ey), 4), 1.69))


def theta(level: int) -> np.ndarray:
    a = np.radians(COLS[level])
    return np.concatenate([a, -a[-2:0:-1] % (2 * np.pi)])


def head_tube(female: bool, child: bool = False) -> Tube:
    """the head's mesh (and the neck's, down to where the torso's takes over). `child`: a child's head on the same
    rings and columns, for what a child's vertices are moved by (build.py)"""
    from .body import w_neck
    KEYS = keys(female, False)                 # (a child's head is the grown one's vertices moved: the same rings)
    t = Tube("head", BOTTOM, TOP, step=0.00125, nt=384, region=FACE, rings=(len(KEYS[0]) + 3, len(KEYS[1]) + 1, len(KEYS[2]) + 1), keys=KEYS,
             ends=("open", "pole"), weights=w_neck, theta=[theta(k) for k in range(3)])
    t.R = envelope([Field(lambda P: head_sdf(P, female, "mesh", child))], t, rho_max=0.135, step=0.004)
    t.gap = 0.0025
    return t
