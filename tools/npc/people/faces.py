"""The faces: painted here, nobody's photograph. Each is a cell of two sheets, laid round the front of the head (the
angle about the head's upright axis across, height down), so it does not smear at the cheek as a flat projection does.

A face is paint over forms. The forms are read off the sculpted head (tools/npc/people/head.py) texel by texel: where
each texel lies on it and which way the surface faces there. That, with the fine relief the paint adds (the dome of an
eye, the fold of a lid, a nostril), is the second sheet: the surface's direction, so the sun lights a lid or a lip as
it would the real form, and the coarse mesh under it shades like the sculpture. The first sheet is colour: skin with
its zones, eyes with their lids and lashes, brows drawn hair by hair, lips, a beard or its shadow. What differs from
one person to the next comes from a list of numbers (MEN, WOMEN, BOYS, GIRLS).

The colour sheet is for one reference skin; its alpha says how far a texel is skin (1) or its own colour whatever
the skin (0: the white of an eye, a lash). The shader multiplies skin by the person's own tone
(src/npc/materials.ts), so every face comes in every complexion. The second sheet's alpha is how matt the surface is
there (an eye is wet, a lip and the bridge of a nose shine more than a cheek).

Painted at twice the sheet's resolution and averaged down, so every edge is soft by a texel."""
from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter

from .head import head_sdf, jaw_line, mouth_line, shape

PX = 320                        # a face's cell (square)
SS = 2                          # painted at this many times that
TH_MAX = np.radians(105.0)      # how far round the head a cell reaches, each way
KW = 1.6                        # how much closer its columns are at the front than at the ear
Y_TOP, Y_BOT = 1.724, 1.476
#: the skin the sheet is painted in (linear)
REF = np.array([0.240, 0.125, 0.078])
#: the second sheet's alpha is the roughness's multiplier over this
GLOSS_MAX = 1.25


def u_of(th):
    return 0.5 + 0.5 * np.arcsinh(np.asarray(th) / TH_MAX * np.sinh(KW)) / KW


def th_of(u):
    return TH_MAX * np.sinh(KW * (2.0 * np.asarray(u) - 1.0)) / np.sinh(KW)


def v_of(y):
    return (Y_TOP - np.asarray(y)) / (Y_TOP - Y_BOT)


def sstep(a, b, x):
    t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss(x, w):
    return np.exp(-((x / w) ** 2))


def _hash(ix, iy, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def noise(x, y, seed: int = 0):
    """smooth noise, 0 .. 1, one cell per unit"""
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    return (_hash(ix, iy, seed) * (1 - fx) + _hash(ix + 1, iy, seed) * fx) * (1 - fy) + (_hash(ix, iy + 1, seed) * (1 - fx) + _hash(ix + 1, iy + 1, seed) * fx) * fy


def forms(female: bool, child: bool = False, cache: Path | None = None) -> dict:
    """What the sculpted head gives every face of a kind: each texel's place on it, the way the surface faces there,
    and how shut in that place is (1 open, towards 0 in a hollow), near and wide."""
    W = PX * SS
    src = Path(__file__).with_name("head.py").read_bytes()
    key = hashlib.sha1(src + bytes([female, child, W & 255, W >> 8]) + repr((TH_MAX, KW, Y_TOP, Y_BOT)).encode()).hexdigest()[:12]
    tag = ("g" if female else "b") if child else ("f" if female else "m")
    f = cache / f"faceforms_{tag}_{key}.npz" if cache else None
    if f and f.exists():
        return dict(np.load(f))
    if cache and cache.exists():                                  # the head has changed: the old forms are of no use
        for old in cache.glob(f"faceforms_{tag}_*.npz"):
            old.unlink()
    sdf = lambda P: head_sdf(P, female, "all", child)
    u = (np.arange(W) + 0.5) / W
    th = th_of(u)[None, :] + np.zeros((W, 1))
    y = (Y_TOP - u * (Y_TOP - Y_BOT))[:, None] + np.zeros((1, W))
    dirs = np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], -1)
    org = np.stack([np.zeros_like(y), y, np.zeros_like(y)], -1)
    rho = np.arange(0.135, 0.0, -0.003)
    hit = np.zeros((W, W), bool)
    lo = np.zeros((W, W))
    hi = np.zeros((W, W))
    for r0 in range(0, W, 32):
        P = org[r0:r0 + 32, :, None, :] + dirs[r0:r0 + 32, :, None, :] * rho[None, None, :, None]
        ins = sdf(P) < 0
        first = np.argmax(ins, 2)
        hit[r0:r0 + 32] = ins.any(2) & (first > 0)
        lo[r0:r0 + 32], hi[r0:r0 + 32] = rho[first], rho[np.maximum(first - 1, 0)]
    rows = lambda fn: np.concatenate([fn(slice(r0, r0 + 64)) for r0 in range(0, W, 64)])
    for _ in range(10):
        mid = 0.5 * (lo + hi)
        m = rows(lambda k: sdf(org[k] + dirs[k] * mid[k][..., None]) < 0)
        lo, hi = np.where(m, mid, lo), np.where(m, hi, mid)
    P = org + dirs * (0.5 * (lo + hi))[..., None]
    e = 0.0006
    g = np.stack([rows(lambda k: sdf(P[k] + np.array(d) * e) - sdf(P[k] - np.array(d) * e)) for d in ((1, 0, 0), (0, 1, 0), (0, 0, 1))], -1)
    n = g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-12)

    def occ(dists):
        a = np.zeros((W, W))
        for d in dists:
            a += np.clip((d - rows(lambda k: sdf(P[k] + n[k] * d))) / d, 0.0, 1.0)
        return 1.0 - a / len(dists)

    out = {"P": P, "n": n, "hit": hit, "near": gaussian_filter(occ((0.0015, 0.003, 0.005)), 1.2 * SS), "wide": gaussian_filter(occ((0.008, 0.014, 0.022, 0.032)), 4.0 * SS), "th": th}
    if f:
        f.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(f, **out)
    return out


# ---- what makes one face another. Lengths in metres; where a feature is comes from the head (head.shape).
# `eye`: its width and its opening above and below as multiples of the head's own, and the tilt of its outer corner
# `iris`: its colour (linear). `white`: how light the white of the eye is
# `brow`: its thickness where it is fullest, how far its lower edge is above the eye's line at its inner end, how far
#   that edge rises to the arch, how far the tail drops from the arch, where along it the arch is (0 .. 1), and how
#   square its inner end is (0 soft .. 1 blunt)
# `lash`: the upper line's thickness; `wing`: its flick past the corner; `lashes`: how long the lashes stand (0 none);
# `liner`: how heavily the lids are lined; `shadow`: a colour worn on the lid
# `lip`: natural, or a colour worn; `lipk`: how fully it covers; `full`: how full the lips are painted (1 = the form's)
# `beard`: none, shadow, light (a moustache and a chin's shadow), strap (stubble along the jaw, round the mouth and on
#   the chin), goatee, full, tache, circle; `beardk`: how dense
# `age` 0 .. 1 greys the brow and beard and draws the lines of a face that has laughed and frowned a while
# The first man and the first woman are Kobina's reference pictures, measured (fit/overlay.py lays one over the other).
BASE = {"eye": (1.0, 1.0, 1.0, 0.03), "iris": (0.020, 0.009, 0.004), "white": 0.50, "brow": (0.0104, 0.0136, 0.0028, 0.0010, 0.5, 0.6), "lash": 0.0019, "wing": 0.0, "lashes": 0.0,
        "lip": "natural", "lipk": 1.0, "full": 1.0, "beard": "none", "beardk": 0.0, "age": 0.0, "shadow": None, "blush": 0.0, "mole": None, "seed": 1, "gaze": 0.0, "liner": 0.0}
MEN = [
    {"beard": "strap", "beardk": 0.66, "seed": 11},
    {"eye": (0.98, 1.10, 1.05, 0.02), "brow": (0.0084, 0.0140, 0.0022, 0.0, 0.5, 0.8), "beard": "circle", "beardk": 0.9, "seed": 12},
    {"eye": (1.02, 1.22, 1.10, 0.05), "brow": (0.0076, 0.0146, 0.0026, 0.0006, 0.5, 0.5), "beard": "none", "seed": 13},
    {"eye": (0.98, 1.05, 1.05, 0.02), "brow": (0.0090, 0.0140, 0.0024, 0.0, 0.5, 0.8), "beard": "full", "beardk": 0.92, "seed": 14},
    {"eye": (1.00, 1.15, 1.08, 0.04), "brow": (0.0080, 0.0144, 0.0026, 0.0004, 0.5, 0.6), "beard": "tache", "beardk": 0.85, "seed": 15},
    {"eye": (0.97, 1.00, 1.10, 0.00), "brow": (0.0078, 0.0140, 0.0022, 0.0004, 0.5, 0.5), "beard": "shadow", "beardk": 0.4, "age": 0.75, "seed": 16},
    {"eye": (1.00, 1.12, 1.05, 0.04), "brow": (0.0082, 0.0142, 0.0026, 0.0, 0.5, 0.7), "beard": "goatee", "beardk": 0.9, "seed": 17},
    {"eye": (0.97, 1.00, 1.12, 0.00), "brow": (0.0078, 0.0140, 0.0022, 0.0006, 0.5, 0.5), "beard": "full", "beardk": 0.82, "age": 1.0, "seed": 18},
]
_F = {"white": 0.56, "lash": 0.0018, "lashes": 0.0024}
WOMEN = [
    _F | {"eye": (1.00, 1.00, 1.00, 0.10), "brow": (0.0058, 0.0185, 0.0065, 0.0080, 0.55, 0.3), "white": 0.20, "lash": 0.0026, "wing": 0.0030, "lashes": 0.0026, "lip": "natural",
          "shadow": (0.030, 0.012, 0.008), "liner": 0.8, "seed": 21},
    _F | {"eye": (0.98, 0.97, 0.98, 0.08), "brow": (0.0050, 0.0166, 0.0050, 0.0034, 0.60, 0.3), "lash": 0.0016, "lashes": 0.0022, "lip": "natural", "full": 1.05, "seed": 22},
    _F | {"eye": (1.02, 1.04, 1.04, 0.12), "brow": (0.0042, 0.0174, 0.0062, 0.0044, 0.64, 0.2), "lash": 0.0020, "wing": 0.0040, "lashes": 0.0032, "lip": "red", "shadow": (0.10, 0.045, 0.02), "blush": 0.5,
          "liner": 0.8, "seed": 23},
    _F | {"eye": (0.97, 0.94, 0.98, 0.07), "brow": (0.0052, 0.0164, 0.0046, 0.0030, 0.60, 0.4), "lash": 0.0016, "lashes": 0.0020, "lip": "brown", "mole": (0.024, -0.054), "seed": 24},
    _F | {"eye": (0.99, 1.00, 0.98, 0.10), "brow": (0.0042, 0.0170, 0.0060, 0.0042, 0.62, 0.2), "wing": 0.0028, "lashes": 0.0028, "lip": "nude", "blush": 0.3, "liner": 0.5, "seed": 25},
    _F | {"eye": (0.95, 0.88, 0.98, 0.04), "brow": (0.0048, 0.0162, 0.0042, 0.0028, 0.60, 0.3), "lash": 0.0013, "lashes": 0.0, "lip": "natural", "age": 0.8, "seed": 26},
    _F | {"eye": (1.00, 1.00, 1.00, 0.11), "brow": (0.0046, 0.0168, 0.0054, 0.0038, 0.62, 0.3), "wing": 0.0024, "lashes": 0.0026, "lip": "berry", "shadow": (0.05, 0.03, 0.06), "liner": 0.6, "seed": 27},
    _F | {"eye": (0.98, 0.97, 0.98, 0.08), "brow": (0.0052, 0.0166, 0.0048, 0.0032, 0.60, 0.4), "lash": 0.0016, "lashes": 0.0022, "lip": "plum", "lipk": 0.7, "seed": 28},
]
# children: large round eyes with a great dark iris and a clear white, soft short brows, small plain lips
_C = {"white": 0.50, "lash": 0.0012}
BOYS = [
    _C | {"eye": (1.00, 1.00, 1.00, 0.04), "brow": (0.0038, 0.0150, 0.0016, 0.0008, 0.5, 0.2), "full": 0.95, "seed": 31},
    _C | {"eye": (0.98, 0.96, 0.96, 0.03), "brow": (0.0040, 0.0148, 0.0014, 0.0008, 0.5, 0.3), "full": 0.95, "seed": 32},
]
GIRLS = [
    _C | {"eye": (1.02, 1.03, 1.00, 0.06), "brow": (0.0034, 0.0152, 0.0022, 0.0010, 0.55, 0.2), "lash": 0.0014, "lashes": 0.0014, "full": 0.95, "seed": 33},
    _C | {"eye": (1.00, 1.00, 0.98, 0.05), "brow": (0.0036, 0.0150, 0.0020, 0.0010, 0.55, 0.2), "lash": 0.0013, "lashes": 0.0012, "full": 0.95, "seed": 34},
]
# what is worn on the lips: the upper, the lower
LIPS = {"mauve": ((0.135, 0.045, 0.058), (0.235, 0.085, 0.105)), "plum": ((0.065, 0.014, 0.028), (0.10, 0.024, 0.04)), "red": ((0.17, 0.010, 0.014), (0.25, 0.016, 0.02)),
        "brown": ((0.075, 0.022, 0.016), (0.115, 0.034, 0.026)), "nude": ((0.120, 0.040, 0.034), (0.190, 0.066, 0.058)), "berry": ((0.11, 0.010, 0.042), (0.17, 0.016, 0.06))}
HAIRC = np.array([0.012, 0.010, 0.009])


def over(col, alpha, c, a, skin: float = 0.0):
    """lay colour c with coverage a over the sheet; `skin`: how far the laid colour follows the person's skin"""
    a = np.clip(a, 0.0, 1.0)[..., None]
    col[:] = col * (1 - a) + np.asarray(c) * a
    alpha[:] = alpha * (1 - a[..., 0]) + skin * a[..., 0]


def paint(F: dict, spec: dict, female: bool, child: bool = False) -> dict:
    """one face at the painting's resolution: linear colour, the share of skin, the fine relief (m) and how matt"""
    s = BASE | spec
    S = shape(female, child)
    W = PX * SS
    x, y, z = F["P"][..., 0], F["P"][..., 1], F["P"][..., 2]
    th = F["th"]
    ax, ath = np.abs(x), np.abs(th)
    man = not (female or child)
    seed = s["seed"]
    age = s["age"]
    # ---- the head's landmarks
    EX, EY, BY, HL = S["eye_x"], S["eye_y"], S["brow_y"], S["hairline"]
    N, M = S["nose"], S["mouth"]
    MY = M["y"]
    nwx, nwy, _, nwr = N["wing"]
    TIP = N["tip"][0]
    NB = nwy - nwr                                   # the nose's base
    CB = S["chin"][0][1] - S["chin"][1]              # the chin's foot
    col = np.zeros((W, W, 3)) + REF
    alpha = np.ones((W, W))
    relief = np.zeros((W, W))
    matt = np.ones((W, W))
    hair = HAIRC * (1 - 0.85 * age) + np.array([0.21, 0.205, 0.20]) * 0.85 * age
    front = z > 0.07
    blob = lambda cx, cy, rx, ry: np.exp(-(((ax - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))
    # ---- the skin itself, painted as a portrait is: light where a face catches it (the brow's middle, the bridge and
    # tip of the nose, the cheekbones, the chin), deep where it turns away or is shut in (under the brow, down the
    # nose's sides, under the nose and the lower lip, the cheek's hollow, the sides of the face). The sun then lights
    # the forms themselves, by the second sheet
    pores = noise(th * 300.0, y * 1000.0, seed + 3) - 0.5
    col *= (1.0 + 0.018 * pores + 0.02 * (noise(th * 9.0, y * 40.0, seed) - 0.5))[..., None]
    bridge = gauss(x, 0.0062) * sstep(TIP - 0.002, TIP + 0.010, y) * sstep(EY + 0.014, EY - 0.002, y)
    tip = blob(0.0, TIP + 0.0008, 0.0068, 0.0058)
    cheek_top = blob(EX + 0.004, EY - 0.0190, 0.022, 0.0115)
    # (a man's nose has a bridge the light runs down; a woman's and a child's are soft, the light on the tip)
    light = (0.24 if man else 0.10) * blob(0.0, 0.5 * (BY + HL) + 0.004, 0.040, 0.024) + (0.45 if man else 0.14) * bridge + (0.30 if man else 0.46) * tip + (0.40 if man else 0.24) * cheek_top \
        + 0.14 * blob(0.0, CB + 0.021, 0.015, 0.010)
    under_brow = blob(EX - 0.003, EY + 0.0080, 0.029, 0.0105)
    side_nose = np.exp(-(((ax - 0.0120 - 0.30 * np.clip(EY - y, 0.0, 0.04)) / 0.0050) ** 2)) * sstep(nwy - 0.004, nwy + 0.012, y) * sstep(EY + 0.006, EY - 0.008, y)
    # under the jaw, down the neck: the head's own shadow
    # the jaw's own line, read off the sculpture column by column (where the face's surface turns under to the neck):
    # an oval face has an oval's shadow under it. Where there is no turn (the side of a thick neck, the nape) the
    # line goes on up towards the ear
    turned = (F["n"][..., 1] < -0.35) & (y < MY - 0.008) & (z > -0.02)
    top = np.where(turned, y, -1.0).max(0)
    guess = jaw_line(th[0], S)
    jl = np.where(top > 0, top, guess)
    jl = gaussian_filter(np.minimum(jl, guess + 0.012), 3.0 * SS)[None, :]
    # (a man's jaw is drawn hard against his neck; a woman's and a child's turn under softly)
    under_jaw = ((0.55 * sstep(jl + 0.003, jl - 0.004, y) + 0.45 * sstep(jl + 0.002, jl - 0.016, y)) if man else 0.58 * sstep(jl + 0.006, jl - 0.022, y)) \
        * (0.55 + 0.45 * sstep(np.radians(150), np.radians(95), ath)) * (0.35 + 0.65 * sstep(Y_BOT + 0.012, Y_BOT + 0.045, y))
    deep = (0.80 if man else 0.10 if child else 0.46) * under_brow + (0.30 if man else 0.12 if child else 0.28) * blob(EX, EY - 0.0015, 0.024, 0.0100) + (0.22 if man else 0.09) * side_nose + 0.52 * under_jaw \
        + (0.30 if not (female or child) else 0.12) * blob(EX - S["eye"][0] - 0.002, EY + 0.001, 0.0075, 0.0095) \
        + 0.26 * blob(0.0, NB - 0.0036, 0.017, 0.0042) + 0.24 * blob(0.0, MY - M["lo"] - 0.0046, 0.016, 0.0048) + 0.13 * blob(0.054, MY + 0.010, 0.016, 0.024) \
        + 0.17 * np.exp(-(((ax - (nwx + nwr + 0.0030 + 0.42 * np.clip(nwy - y, 0.0, 0.05))) / 0.0052) ** 2)) * sstep(nwy + 0.006, nwy - 0.004, y) * sstep(MY - 0.012, MY + 0.004, y) * front \
        + 0.36 * sstep(np.radians(30), np.radians(86), ath)
    col *= (1.0 + light)[..., None]
    col *= 1.0 - np.clip(deep, 0.0, 0.86)[..., None] * np.array([0.92, 1.0, 1.06])           # (skin in shade is deeper and warmer, not greyer)
    matt *= 1.0 - 0.10 * np.clip(bridge + tip + cheek_top, 0.0, 1.0)
    cheek = blob(EX + 0.008, EY - 0.030, 0.019, 0.015)
    col *= 1.0 + cheek[..., None] * (np.array([0.07, 0.0, -0.02]) + s["blush"] * np.array([0.22, -0.03, 0.0]))
    # ---- the forms: shade from the sculpture's hollows
    col *= (0.72 + 0.28 * F["near"])[..., None] * (0.88 + 0.12 * F["wide"])[..., None]
    # ---- the nose: the nostrils' dark, the crease round the wing
    nose_z = z > 0.075
    for sx in (1.0, -1.0):
        dx, dy = (x * sx - (nwx * 0.84 + 0.0008)), (y - (NB + 0.0050))
        rx_, ry_ = dx * 0.95 + dy * 0.31, -dx * 0.31 + dy * 0.95
        hole = sstep(1.25, 0.40, np.hypot(rx_ / (0.0062 if man else 0.0036), ry_ / (0.0034 if man else 0.0021))) * nose_z
        over(col, alpha, (0.020, 0.008, 0.006), (0.74 if man else 0.58) * hole)
        relief -= 0.0010 * hole
        rr = np.hypot(x * sx - nwx + 0.0026, y - nwy)
        ang = np.arctan2(y - nwy, x * sx - nwx + 0.0026)
        crease = np.exp(-((rr - (nwr + 0.0018)) / 0.0018) ** 2) * sstep(-0.6, 0.4, ang) * sstep(2.5, 1.5, ang) * nose_z
        col *= (1.0 - (0.30 if man else 0.14) * crease)[..., None]
        relief -= 0.00025 * crease
    matt *= 1.0 - 0.12 * np.clip(tip, 0, 1) * nose_z
    # ---- lips: the upper with its bow, the deeper of the two; the lower fuller, lighter and rosier towards its middle
    kf = s["full"]
    WU, WL = M["w"], M["w"] * 0.92
    kx = np.clip(1.0 - (x / WU) ** 2, 0.0, 1.0)
    bow = 1.0 - 0.22 * gauss(x, 0.0042) + 0.07 * gauss(ax - 0.0072, 0.004)
    hu_, hl_ = M["up"], M["lo"]
    line_y = mouth_line(x, M)                        # (its corners a little up: the sculpture's own line)
    top = line_y + hu_ * kf * kx ** 0.55 * bow
    bot = line_y - hl_ * kf * np.clip(1.0 - (x / WL) ** 2, 0.0, 1.0) ** 0.5
    up_m = sstep(-0.0006, 0.0006, top - y) * sstep(-0.0003, 0.0004, y - line_y) * (ax < WU) * front
    lo_m = sstep(-0.0007, 0.0007, y - bot) * sstep(-0.0003, 0.0004, line_y - y) * (ax < WL) * front
    lip_m = np.maximum(up_m, lo_m)
    crease = 0.95 + 0.10 * noise(x * 2400.0, y * 110.0, seed + 5)
    skin_now = col.copy()
    tu = np.clip((y - line_y) / np.maximum(top - line_y, 1e-5), 0.0, 1.0)
    tl = np.clip((line_y - y) / np.maximum(line_y - bot, 1e-5), 0.0, 1.0)
    round_up = 0.78 + 0.22 * np.sin(np.pi * tu ** 0.8)
    # the lower lip turns under: light along its upper middle, deep at its lower edge and its corners
    round_lo = (0.82 + 0.22 * gauss(tl - 0.36, 0.30) * gauss(x, WL * 0.62) - 0.26 * tl ** 2.5) * (1.0 - 0.25 * (ax / WL) ** 2)
    up_c = skin_now * np.array([0.27, 0.115, 0.09]) * (crease * round_up)[..., None]
    lo_c = (skin_now * np.array([0.74, 0.46, 0.50]) + np.array([0.070, 0.017, 0.021])) * (crease * round_lo)[..., None]
    if female and not child:
        up_c = skin_now * np.array([0.37, 0.20, 0.21]) * (crease * round_up)[..., None]
        lo_c = (skin_now * np.array([0.52, 0.28, 0.36]) + np.array([0.030, 0.006, 0.012])) * (crease * round_lo)[..., None]
    if child:                                           # a child's lips are hardly darker than its skin
        up_c = skin_now * np.array([0.62, 0.40, 0.40]) * (crease * round_up)[..., None]
        lo_c = (skin_now * np.array([0.80, 0.54, 0.56]) + np.array([0.040, 0.010, 0.012])) * (crease * round_lo)[..., None]
    worn = 0.0
    if s["lip"] != "natural":
        wu, wl = LIPS[s["lip"]]
        worn = s["lipk"]
        sh = (0.6 + 0.4 * F["near"])[..., None] * crease[..., None]
        up_c = up_c * (1 - worn) + np.asarray(wu) * sh * round_up[..., None] * worn
        lo_c = lo_c * (1 - worn) + np.asarray(wl) * sh * round_lo[..., None] * worn
    col[:] = col * (1 - up_m[..., None]) + up_c * up_m[..., None]
    col[:] = col * (1 - lo_m[..., None]) + lo_c * lo_m[..., None]
    alpha[:] = alpha * (1 - lip_m * (0.25 + 0.75 * worn))
    # (lips are matt here, the upper one most: it faces the sky, and with any gloss the sky lay along it and it was no darker than skin)
    matt = matt * (1 - up_m) + 1.10 * up_m
    matt = matt * (1 - lo_m) + (1.04 - 0.06 * worn) * lo_m
    relief += 0.00022 * (np.sin(np.pi * tu) * up_m + np.sin(np.pi * tl) * lo_m) + 0.00004 * (crease - 1.0) / 0.06 * lip_m
    line = np.exp(-(((y - line_y) / 0.0008) ** 2)) * sstep(WU + 0.0018, WU - 0.004, ax) * front
    over(col, alpha, (0.018, 0.007, 0.007), 0.92 * line)
    relief -= 0.00022 * line
    corner = np.exp(-(((ax - WU - 0.0006) / 0.0032) ** 2 + ((y - line_y) / 0.0030) ** 2)) * front
    col *= (1.0 - 0.22 * corner)[..., None]
    # the lip's edge: a faint light rim above the upper lip
    col *= (1.0 + 0.09 * np.exp(-(((y - top - 0.0013) / 0.0011) ** 2)) * (ax < WU * 0.75) * front)[..., None]
    # ---- a beard, or its shadow: hair where it grows, each kind by its own outline
    b = s["beard"]
    if b != "none":
        ragged = 0.0025 * (noise(th * 40.0, y * 150.0, seed + 9) - 0.5)
        # where the cheek's hair stops: from in front of the ear down round to the corner of the mouth
        cheek_line = MY - 0.0037 + 0.062 * sstep(np.radians(22), np.radians(88), ath) ** 1.3 + ragged
        # and where it stops below: under the jaw's edge, which rises from the chin towards the ear
        under = CB - 0.009 + 0.036 * sstep(np.radians(18), np.radians(86), ath) ** 1.4 + ragged
        jaw = sstep(-0.002, 0.004, cheek_line - y) * sstep(np.radians(106), np.radians(90), ath) * sstep(-0.004, 0.006, y - under)
        # a moustache: thickest under the nose, thinning out and turning down past the corners of the mouth
        mt = np.clip(1.0 - (x / (WU + 0.0045)) ** 2, 0.0, 1.0)
        lip_top = np.where(ax < WU, top, MY - 0.004 * np.clip((ax - WU) / 0.007, 0.0, 1.0))
        tache = sstep(-0.0004, 0.0014, y - lip_top) * sstep(0.0018, -0.0014, y - lip_top - 0.0074 * mt ** 0.6 + ragged) * (mt > 0) * (z > 0.06)
        tache *= 1.0 - 0.55 * gauss(x, 0.0022) * sstep(0.004, 0.0, y - lip_top - 0.004)                 # thinner in the groove
        chin = sstep(1.3, 0.7, np.hypot(x / 0.0235, (y - CB - 0.0145) / 0.0190) + 8.0 * ragged) * sstep(0.0, 0.003, bot - 0.0018 - y) * sstep(-0.004, 0.006, y - CB + 0.009) * (z > 0.02)
        patch = sstep(1.2, 0.6, np.hypot(x / 0.0055, (y - (MY - hl_ - 0.0034)) / 0.0058)) * sstep(0.0, 0.001, bot - 0.0006 - y) * (z > 0.06)
        # from the moustache's ends down round the mouth to the chin's beard, coming in as it goes
        link_x = WU - 0.006 + 0.0085 * sstep(CB + 0.010, MY + 0.002, y)
        link = sstep(1.25, 0.5, np.abs(ax - link_x) / 0.0040) * sstep(CB + 0.004, CB + 0.016, y) * sstep(MY + 0.006, MY - 0.001, y) * (z > 0.05)
        edge = sstep(0.050, 0.014, y - under)                                  # the jaw's own edge
        strap = np.maximum(np.maximum(jaw * (0.45 + 0.55 * edge), 0.80 * tache), np.maximum(0.42 * chin, 0.70 * link))
        m = {"strap": strap, "shadow": np.maximum(np.maximum(jaw, tache), chin), "light": np.maximum(np.maximum(tache, 0.85 * chin), 0.7 * link), "full": np.maximum(np.maximum(jaw, tache), np.maximum(chin, patch)),
             "tache": tache, "goatee": np.maximum(chin, patch), "circle": np.maximum(np.maximum(chin, tache), np.maximum(patch, link))}[b]
        m = m * (1.0 - lip_m)
        if b in ("shadow", "light", "strap"):
            m = gaussian_filter(m, 2.2 * SS) if b == "strap" else m             # stubble has no outline
            dots = sstep(0.38, 0.72, noise(th * 620.0, y * 1800.0, seed + 7))
            if b == "strap":
                col *= 1.0 - np.clip(m * s["beardk"] * (0.62 + 0.16 * dots), 0.0, 0.9)[..., None] * (np.array([0.96, 1.0, 1.02]) - 0.25 * age)
                over(col, alpha, hair, 0.22 * m * s["beardk"] * dots)
            else:
                over(col, alpha, hair, m * s["beardk"] * (0.30 + 0.5 * dots))
            relief += 0.00012 * dots * m
        else:
            tex = 0.70 + 0.30 * noise(th * 480.0, y * 1250.0, seed + 7) + 0.25 * (noise(th * 90.0, y * 260.0, seed + 8) - 0.5)
            over(col, alpha, hair * (0.8 + 0.6 * tex[..., None]) * (0.6 + 0.4 * F["near"])[..., None], np.clip(m * 1.15, 0, 1) * s["beardk"] * np.clip(tex + 0.1, 0.0, 1.0))
            relief += 0.00035 * (tex - 0.7) * m
            matt = matt * (1 - m) + 1.1 * m
    # ---- eyes and brows
    kw, ku, kl, tilt = s["eye"]
    w, hu, hl = S["eye"][0] * kw, S["eye"][1] * ku, S["eye"][2] * kl
    for sx in (1.0, -1.0):
        ex0, ey0 = (x * sx - EX), (y - EY)
        ex, ey = ex0 * np.cos(tilt) + ey0 * np.sin(tilt), -ex0 * np.sin(tilt) + ey0 * np.cos(tilt)
        near_eye = (np.abs(ex) < w * 1.7) & (np.abs(ey) < 0.024) & (z > 0.05)
        k = np.clip(1.0 - (ex / w) ** 2, 0.0, 1.0)
        # the upper lid peaks a little towards the nose, the lower sags a little towards the temple
        up = hu * k ** 0.70 * (1.0 - 0.18 * ex / w)
        lo = -hl * k ** 0.60 * (1.0 + 0.22 * ex / w)
        inside = np.minimum(up - ey, ey - lo)
        m = sstep(-0.00030, 0.00035, inside) * (np.abs(ex) < w) * near_eye
        # ---- the lid above: its fold, the deeper tone of the lid itself, what is worn on it
        fold_y = up + 0.0024 + 0.0030 * k ** 0.8
        lid = sstep(-0.0004, 0.0005, ey - up) * sstep(0.0008, -0.0003, ey - fold_y) * (np.abs(ex) < w * 1.12) * near_eye
        col *= (1.0 - (0.30 if man else 0.40 if female and not child else 0.12) * lid)[..., None]
        if s["shadow"] is not None:
            over(col, alpha, s["shadow"], 0.72 * lid * sstep(-w * 1.1, w * 0.2, ex), 0.3)
        fold = np.exp(-(((ey - fold_y) / 0.00085) ** 2)) * sstep(w * 1.12, w * 0.45, np.abs(ex)) * near_eye
        col *= (1.0 - (0.22 if man else 0.34) * fold)[..., None]
        relief -= 0.00008 * fold
        # ---- under the eye: the lower lid's roll, light, then a faint hollow
        roll = np.exp(-(((ey - lo + 0.0020) / 0.0015) ** 2)) * sstep(w * 1.05, w * 0.4, np.abs(ex)) * near_eye
        col *= (1.0 + 0.07 * roll)[..., None]
        hollow = np.exp(-(((ey - lo + 0.0062) / 0.0032) ** 2)) * sstep(w * 1.1, w * 0.2, np.abs(ex + 0.25 * w)) * near_eye
        col *= (1.0 - (0.03 + 0.16 * age) * hollow)[..., None]
        # ---- the eye: its white (lightest beside the iris, in the lid's shade above and towards its corners), the
        # iris, large and dark, the pupil, the light in it
        R = 0.0068 if child else 0.0058 if man else 0.0066            # the iris
        shade = (0.45 + 0.55 * sstep(0.0, 0.0026, up - ey)) * ((0.08 + 0.92 * np.exp(-(((np.abs(ex) - R - 0.0018) / 0.0018) ** 2))) if man else (1.0 - 0.80 * sstep(R + 0.002, R + 0.009, np.abs(ex))))
        white = np.array([1.0, 0.80, 0.72]) * s["white"] * (1.5 if man else 1.0) * (1 - 0.25 * age) * shade[..., None]
        over(col, alpha, white, m, 0.25)
        over(col, alpha, (0.26, 0.09, 0.075), 0.55 * np.exp(-(((ex + w - 0.0016) / 0.0015) ** 2 + ((ey + 0.0004) / 0.0012) ** 2)) * m, 0.5)   # the corner by the nose
        gz = s["gaze"] * sx
        IY = 0.0005
        ir = np.hypot(ex - gz, ey - IY)
        ang = np.arctan2(ey - IY, ex - gz)
        fibre = 0.86 + 0.28 * noise(ang * 11.0, ir * 700.0, seed + 2)
        lower = 0.75 + 0.5 * sstep(0.003, -0.004, ey - IY)                               # light comes through from above: the lower iris glows
        lid_shade = 0.55 + 0.45 * sstep(0.0, 0.0030, up - ey)
        iris = np.asarray(s["iris"]) * (0.5 + 1.0 * sstep(0.0022, R * 0.78, ir) - 1.05 * sstep(R * 0.74, R, ir))[..., None] * (fibre * lower * lid_shade)[..., None]
        over(col, alpha, np.maximum(iris, 0.004), m * sstep(R + 0.00040, R - 0.0004, ir))
        over(col, alpha, (0.004, 0.003, 0.003), m * sstep(0.0030, 0.0023, ir))
        gx, gy = ex - gz + 0.0019 * sx, ey - 0.0016                                           # the light: from the same side of the world in both eyes
        over(col, alpha, (0.80, 0.80, 0.80), (0.55 if man else 1.0) * m * sstep(0.0011, 0.0004, np.hypot(gx, gy * 1.15)), 0.25)
        relief += 0.00030 * np.clip(1.0 - (ir / (R * 1.15)) ** 2, 0.0, 1.0) * m             # the dome over the iris
        matt = matt * (1 - m) + 0.80 * m                                                     # an eye is wet (its light is painted: a true gloss put the whole sky in it)
        # ---- lashes: a dark line on the upper lid, heavier towards the outer corner; a finer one below; lashes
        # standing off it and a line drawn out past the corner where they are worn
        t_up = s["lash"] * (0.55 + 0.45 * sstep(-w, w * 0.5, ex)) * (1.0 + s["liner"] * 0.6)
        lash = sstep(-0.0004, 0.0002, ey - up) * sstep(t_up + 0.0004, t_up - 0.0002, ey - up) * (np.abs(ex) < w * 1.03) * near_eye
        over(col, alpha, (0.007, 0.005, 0.004), lash)
        matt = matt * (1 - lash) + 1.1 * lash
        if s["lashes"] > 0:
            comb = 0.5 + 0.5 * np.sin((ex / w) * 46.0 + 3.0 * noise(ex * 900.0, 3.0, seed + 12))
            reach = s["lashes"] * (0.35 + 0.65 * sstep(-w * 0.6, w * 0.9, ex))
            st = sstep(0.0, 0.0002, ey - up - t_up) * sstep(reach, reach * 0.2, ey - up - t_up) * sstep(0.35, 0.75, comb) * (np.abs(ex) < w * 1.06) * near_eye
            over(col, alpha, (0.007, 0.006, 0.006), 0.8 * st)
        if s["wing"] > 0:
            wx_ = ex - w
            wy_ = ey - (0.85 * wx_ + 0.0002)
            over(col, alpha, (0.007, 0.006, 0.006), sstep(0.0, 0.0006, wx_ + 0.001) * sstep(s["wing"], s["wing"] * 0.4, wx_) * sstep(0.0011, 0.0003, np.abs(wy_) + 0.25 * np.maximum(wx_, 0)) * near_eye)
        low_line = sstep(0.00030, -0.0002, ey - lo) * sstep(-0.0013, -0.0004, ey - lo) * sstep(-w * 0.9, w * 0.0, ex) * (np.abs(ex) < w) * near_eye
        over(col, alpha, (0.016, 0.010, 0.008), (0.70 + 0.28 * s["liner"]) * low_line)
        # ---- the brow: its lower edge rises gently from the nose to the arch and its thickness is all above that
        # edge, fullest before the arch and thinning to nothing at the tail. (Drawn about a middle line it thinned
        # upward from below at the nose, and every face frowned.) Hairs lie along it, close-set through its body
        thick, lift, rise, drop, peak, blunt = s["brow"]
        bx0, bx1 = -0.0215, 0.0240
        t = (ex0 - bx0) / (bx1 - bx0)
        y_low = lift + rise * sstep(0.0, peak, t) - drop * sstep(peak, 1.0, t)
        tb = thick * (0.80 + 0.20 * sstep(0.0, 0.35, t)) * (1.0 - 0.66 * sstep(peak + 0.10, 1.0, t) ** 1.3)
        dy_ = ey0 - (y_low + 0.5 * tb)
        soft = 0.0021 if man else 0.0007
        body = sstep(0.5 * tb + soft, 0.5 * tb - soft, np.abs(dy_)) * sstep(-0.05 + 0.03 * blunt, 0.03 + 0.07 * (1 - blunt), t) * sstep(1.0, 0.92, t)
        # hairs: fine streaks along the brow's own way (rising at its start, lying over towards its tail)
        lean = 1.05 - 1.25 * sstep(0.0, 0.7, t)
        ca, sa = np.cos(lean), np.sin(lean)
        along, across = ex0 * ca + dy_ * sa, -ex0 * sa + dy_ * ca
        hairs = noise(across * 6500.0, along * 950.0, seed + 4) * 0.6 + noise(across * 3600.0 + 7.0, along * 520.0, seed + 14) * 0.4
        a = np.clip(body * (0.80 + 0.42 * sstep(0.25, 0.7, hairs)), 0.0, 1.0) * (z > 0.05)
        # (a brow is hair over skin: a deep warm brown, not a black bar)
        over(col, alpha, (hair * (0.55 if man else 0.8) + np.array([0.012, 0.0015, 0.0]) * (1 - age) * (1.0 if man else 0.3)) * (0.8 + 0.6 * hairs[..., None]), a * (0.95 - 0.25 * age) * (0.6 if child else 1.0), 0.1)
        relief += 0.00022 * a * hairs
        matt = matt * (1 - a) + 1.05 * a
    # ---- what the years draw
    if age > 0:
        for k_ in range(3):
            yy = BY + 0.018 + 0.011 * k_
            wob = 0.0012 * (noise(x * 70.0, k_ * 3.0, seed + 6) - 0.5)
            ln = np.exp(-(((y - yy - wob) / 0.0007) ** 2)) * sstep(0.045, 0.02, ax) * front
            col *= (1.0 - 0.12 * age * ln)[..., None]
            relief -= 0.00025 * age * ln
        fold = np.exp(-((np.abs(ax - (nwx + 0.55 * (nwy - y))) / 0.0012) ** 2)) * sstep(nwy + 0.002, nwy - 0.006, y) * sstep(MY - 0.008, MY, y) * front
        col *= (1.0 - 0.22 * age * fold)[..., None]
        relief -= 0.0004 * age * fold
        crow = np.exp(-(((ax - EX - w - 0.004) / 0.004) ** 2)) * (0.5 + 0.5 * np.sin((y - EY) * 1500.0)) * gauss(y - EY, 0.006) * (z > 0.03)
        col *= (1.0 - 0.10 * age * crow)[..., None]
    if s["mole"] is not None:                          # (x, and its height from the eye's line)
        over(col, alpha, (0.03, 0.014, 0.01), 0.85 * sstep(0.0012, 0.0006, np.hypot(x - s["mole"][0], y - EY - s["mole"][1])) * (z > 0.05))
    return {"col": col, "alpha": alpha, "relief": relief, "matt": np.clip(matt, 0.15, GLOSS_MAX)}


def _down(a: np.ndarray) -> np.ndarray:
    return a.reshape(PX, SS, PX, SS, *a.shape[2:]).mean((1, 3))


def face(F: dict, spec: dict, female: bool, child: bool = False) -> tuple[np.ndarray, np.ndarray]:
    """one face's two cells at the sheet's resolution: (linear colour, skin share) and (surface direction, matt)"""
    p = paint(F, spec, female, child)
    # the surface with its fine relief on it, and the way it faces: across two texels of the painting
    Q = F["P"] + F["n"] * p["relief"][..., None]
    gu = np.gradient(Q, axis=1)
    gv = np.gradient(Q, axis=0)
    n = np.cross(gv, gu)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)
    n = np.where((n * F["n"]).sum(-1, keepdims=True) < 0, -n, n)
    n = np.where(F["hit"][..., None], n, F["n"])
    # towards the sheet's edges the paint runs out into plain skin, so the head beyond it joins without a line
    u = (np.arange(PX * SS) + 0.5) / (PX * SS)
    edge = sstep(0.0, 0.07, np.minimum(np.minimum(u, 1 - u)[None, :], np.minimum(u, 1 - u)[:, None]))
    col = REF + (p["col"] - REF) * edge[..., None]
    alpha = 1.0 + (p["alpha"] - 1.0) * edge
    matt = 1.0 + (p["matt"] - 1.0) * edge
    nd = _down(n)
    nd /= np.maximum(np.linalg.norm(nd, axis=-1, keepdims=True), 1e-12)
    return np.concatenate([_down(col), _down(alpha)[..., None]], -1), np.concatenate([nd, _down(matt)[..., None] / GLOSS_MAX], -1)


#: (specs, a woman's head, a child's): the cells in the sheet's order
KINDS = ((MEN, False, False), (WOMEN, True, False), (BOYS, False, True), (GIRLS, True, True))


def sheet(cache: Path | None = None, only: list[int] | None = None) -> tuple[np.ndarray, np.ndarray, dict]:
    """every face: men's cells, women's, boys', girls', four across. The colour sheet (linear RGB, skin share), the
    form sheet (surface direction in the rest pose as -1 .. 1, matt as a fraction of GLOSS_MAX), and what the game
    needs to know of them. `only`: just these cells are painted (for a look at one)."""
    n = sum(len(k[0]) for k in KINDS)
    cols = 4
    rows = -(-n // cols)
    colour = np.zeros((rows * PX, cols * PX, 4))
    colour[..., :3] = REF
    colour[..., 3] = 1.0
    form = np.zeros((rows * PX, cols * PX, 4))
    form[..., 2] = 1.0
    form[..., 3] = 1.0 / GLOSS_MAX
    k = 0
    for specs, female, child in KINDS:
        F = None
        for sp in specs:
            if only is None or k in only:
                F = F if F is not None else forms(female, child, cache)
                a, b = face(F, sp, female, child)
                r, c = (k // cols) * PX, (k % cols) * PX
                colour[r:r + PX, c:c + PX], form[r:r + PX, c:c + PX] = a, b
            k += 1
    info = {"cols": cols, "rows": rows, "px": PX, "men": len(MEN), "women": len(WOMEN), "boys": len(BOYS), "girls": len(GIRLS), "ref": [round(float(v), 4) for v in REF],
            "thMax": float(TH_MAX), "warp": KW, "yTop": Y_TOP, "yBot": Y_BOT, "gloss": GLOSS_MAX,
            "old": [k for k, sp in enumerate(MEN + WOMEN) if sp.get("age", 0) > 0.5]}
    return colour, form, info


def sample(sheet_: np.ndarray, info: dict, face_, th, y):
    """a sheet at an angle and a height on the head (as the shader reads it): its four numbers, and whether the place
    is on the sheet at all"""
    u, v = u_of(th), v_of(y)
    on = (u > 0.0) & (u < 1.0) & (v > 0.0) & (v < 1.0) & (np.abs(th) < TH_MAX)
    px = info["px"]
    fx = np.clip(u * px - 0.5, 0, px - 1.001)
    fy = np.clip(v * px - 0.5, 0, px - 1.001)
    x0, y0 = fx.astype(np.int64), fy.astype(np.int64)
    tx, ty = (fx - x0)[..., None], (fy - y0)[..., None]
    ox, oy = (np.asarray(face_) % info["cols"]) * px, (np.asarray(face_) // info["cols"]) * px
    g = lambda dx, dy: sheet_[oy + y0 + dy, ox + x0 + dx]
    c = (g(0, 0) * (1 - tx) + g(1, 0) * tx) * (1 - ty) + (g(0, 1) * (1 - tx) + g(1, 1) * tx) * ty
    return c, on


def edge_weight(th, y):
    """how far the form sheet replaces the mesh's own direction: all of it but for a margin at the sheet's edge"""
    u, v = u_of(th), v_of(y)
    return sstep(0.0, 0.07, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)))
