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

from .head import head_sdf

PX = 320                        # a face's cell (square)
SS = 2                          # painted at this many times that
TH_MAX = np.radians(105.0)      # how far round the head a cell reaches, each way
KW = 1.6                        # how much closer its columns are at the front than at the ear
Y_TOP, Y_BOT = 1.722, 1.500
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


# ---- what makes one face another. Lengths in metres.
# `eye`: half-width, opening above and below its line, tilt of the outer corner (radians)
# `brow`: thickness, arch, drop of the tail, lift above the eye, and how square its inner end is (0 soft .. 1 blunt)
# `lash`: the upper line's thickness; `wing`: its flick past the corner; `lashes`: how long the lashes stand (0 none);
# `liner`: how heavily the lids are lined
# `lip`: natural, or a colour worn; `lipk`: how fully it covers; `full`: how full the lips are painted (1 = the form's)
# `beard`: none, shadow, light (a moustache and a chin's shadow), goatee, full, tache, circle; `beardk`: how dense
# `age` 0 .. 1 greys the brow and beard and draws the lines of a face that has laughed and frowned a while
BASE = {"eye": (0.0170, 0.0056, 0.0044, 0.07), "iris": (0.046, 0.024, 0.012), "brow": (0.0074, 0.0024, 0.0016, 0.0148, 0.6), "lash": 0.0013, "wing": 0.0, "lashes": 0.0,
        "lip": "natural", "lipk": 1.0, "full": 1.0, "beard": "none", "beardk": 0.0, "age": 0.0, "shadow": None, "blush": 0.0, "mole": None, "seed": 1, "gaze": 0.0, "liner": 0.0}
MEN = [
    {"brow": (0.0077, 0.0022, 0.0014, 0.0146, 0.7), "beard": "light", "beardk": 0.55, "seed": 11},
    {"eye": (0.0165, 0.0051, 0.0042, 0.04), "brow": (0.0084, 0.0016, 0.0010, 0.0140, 0.8), "beard": "circle", "beardk": 0.9, "seed": 12},
    {"eye": (0.0174, 0.0059, 0.0046, 0.09), "brow": (0.0067, 0.0028, 0.0018, 0.0154, 0.5), "beard": "none", "seed": 13},
    {"eye": (0.0167, 0.0051, 0.0044, 0.03), "brow": (0.0081, 0.0020, 0.0012, 0.0142, 0.8), "beard": "full", "beardk": 0.92, "seed": 14},
    {"eye": (0.0172, 0.0058, 0.0044, 0.06), "brow": (0.0072, 0.0024, 0.0016, 0.0148, 0.6), "beard": "tache", "beardk": 0.85, "seed": 15},
    {"eye": (0.0163, 0.0047, 0.0046, 0.01), "brow": (0.0074, 0.0014, 0.0020, 0.0144, 0.5), "beard": "shadow", "beardk": 0.4, "age": 0.75, "seed": 16},
    {"eye": (0.0170, 0.0056, 0.0044, 0.05), "brow": (0.0079, 0.0022, 0.0012, 0.0144, 0.7), "beard": "goatee", "beardk": 0.9, "seed": 17},
    {"eye": (0.0165, 0.0047, 0.0047, 0.00), "brow": (0.0072, 0.0012, 0.0022, 0.0142, 0.5), "beard": "full", "beardk": 0.82, "age": 1.0, "seed": 18},
]
WOMEN = [
    {"eye": (0.0180, 0.0062, 0.0047, 0.08), "brow": (0.0052, 0.0032, 0.0014, 0.0160, 0.3), "lash": 0.0019, "wing": 0.0034, "lashes": 0.0030, "lip": "mauve", "liner": 0.6, "seed": 21},
    {"eye": (0.0176, 0.0059, 0.0046, 0.06), "brow": (0.0056, 0.0027, 0.0016, 0.0154, 0.3), "lash": 0.0016, "lashes": 0.0024, "lip": "natural", "full": 1.05, "seed": 22},
    {"eye": (0.0182, 0.0064, 0.0049, 0.10), "brow": (0.0049, 0.0035, 0.0012, 0.0164, 0.2), "lash": 0.0021, "wing": 0.0044, "lashes": 0.0034, "lip": "red", "shadow": (0.10, 0.045, 0.02), "blush": 0.5,
     "liner": 0.8, "seed": 23},
    {"eye": (0.0174, 0.0054, 0.0046, 0.05), "brow": (0.0058, 0.0024, 0.0018, 0.0150, 0.4), "lash": 0.0016, "lashes": 0.0022, "lip": "brown", "mole": (0.024, 1.572), "seed": 24},
    {"eye": (0.0178, 0.0061, 0.0046, 0.08), "brow": (0.0047, 0.0034, 0.0012, 0.0160, 0.2), "lash": 0.0019, "wing": 0.0030, "lashes": 0.0030, "lip": "nude", "blush": 0.3, "liner": 0.5, "seed": 25},
    {"eye": (0.0172, 0.0052, 0.0047, 0.03), "brow": (0.0054, 0.0021, 0.0020, 0.0148, 0.3), "lash": 0.0012, "lip": "natural", "age": 0.8, "seed": 26},
    {"eye": (0.0180, 0.0061, 0.0047, 0.08), "brow": (0.0052, 0.0030, 0.0014, 0.0156, 0.3), "lash": 0.0019, "wing": 0.0026, "lashes": 0.0028, "lip": "berry", "shadow": (0.05, 0.03, 0.06), "liner": 0.6, "seed": 27},
    {"eye": (0.0176, 0.0056, 0.0046, 0.06), "brow": (0.0058, 0.0026, 0.0016, 0.0152, 0.4), "lash": 0.0016, "lashes": 0.0024, "lip": "plum", "lipk": 0.7, "seed": 28},
]
# children: wide eyes, soft brows, small plain lips
BOYS = [
    {"eye": (0.0172, 0.0066, 0.0047, 0.05), "brow": (0.0052, 0.0016, 0.0014, 0.0150, 0.2), "full": 0.9, "seed": 31},
    {"eye": (0.0167, 0.0061, 0.0047, 0.03), "brow": (0.0056, 0.0013, 0.0012, 0.0146, 0.3), "full": 0.92, "seed": 32},
]
GIRLS = [
    {"eye": (0.0176, 0.0070, 0.0049, 0.08), "brow": (0.0045, 0.0022, 0.0012, 0.0158, 0.2), "lash": 0.0013, "lashes": 0.0012, "full": 0.92, "seed": 33},
    {"eye": (0.0172, 0.0066, 0.0047, 0.06), "brow": (0.0047, 0.0019, 0.0014, 0.0154, 0.2), "lash": 0.0012, "lashes": 0.0010, "full": 0.9, "seed": 34},
]
# what is worn on the lips: the upper, the lower
LIPS = {"mauve": ((0.115, 0.036, 0.044), (0.165, 0.055, 0.064)), "plum": ((0.065, 0.014, 0.028), (0.10, 0.024, 0.04)), "red": ((0.17, 0.010, 0.014), (0.25, 0.016, 0.02)),
        "brown": ((0.07, 0.028, 0.018), (0.11, 0.044, 0.028)), "nude": ((0.15, 0.064, 0.05), (0.22, 0.10, 0.08)), "berry": ((0.11, 0.010, 0.042), (0.17, 0.016, 0.06))}
EYE_X, EYE_Y, MOUTH_Y = 0.0335, 1.6262, 1.5567
HAIRC = np.array([0.012, 0.010, 0.009])


def over(col, alpha, c, a, skin: float = 0.0):
    """lay colour c with coverage a over the sheet; `skin`: how far the laid colour follows the person's skin"""
    a = np.clip(a, 0.0, 1.0)[..., None]
    col[:] = col * (1 - a) + np.asarray(c) * a
    alpha[:] = alpha * (1 - a[..., 0]) + skin * a[..., 0]


def paint(F: dict, spec: dict, female: bool, child: bool = False) -> dict:
    """one face at the painting's resolution: linear colour, the share of skin, the fine relief (m) and how matt"""
    s = BASE | spec
    W = PX * SS
    x, y, z = F["P"][..., 0], F["P"][..., 1], F["P"][..., 2]
    th = F["th"]
    ax = np.abs(x)
    seed = s["seed"]
    age = s["age"]
    col = np.zeros((W, W, 3)) + REF
    alpha = np.ones((W, W))
    relief = np.zeros((W, W))
    matt = np.ones((W, W))
    hair = HAIRC * (1 - 0.85 * age) + np.array([0.21, 0.205, 0.20]) * 0.85 * age
    front = z > 0.07
    # ---- the skin itself: not one flat colour. A little lighter down the middle of the face, where it also shines;
    # warmer on the cheeks; deeper round the eyes and the mouth and towards the sides
    pores = noise(th * 300.0, y * 1000.0, seed + 3) - 0.5
    col *= (1.0 + 0.022 * pores + 0.02 * (noise(th * 9.0, y * 40.0, seed) - 0.5))[..., None]
    tzone = gauss(x, 0.019) * sstep(1.575, 1.61, y) * sstep(1.715, 1.655, y) + 0.7 * gauss(x, 0.012) * gauss(y - 1.533, 0.012)
    col *= (1.0 + 0.06 * tzone)[..., None]
    matt *= 1.0 - 0.09 * tzone
    cheek = np.exp(-(((ax - 0.043) / 0.018) ** 2 + ((y - 1.598) / 0.015) ** 2))
    col *= 1.0 + cheek[..., None] * (np.array([0.075, 0.0, -0.02]) + s["blush"] * np.array([0.22, -0.03, 0.0]))
    matt *= 1.0 - 0.08 * cheek
    orbit = np.exp(-(((ax - EYE_X) / 0.022) ** 2 + ((y - 1.6245) / 0.0135) ** 2))
    col *= (1.0 - (0.07 + 0.07 * age) * orbit)[..., None] * (1.0 - 0.04 * orbit[..., None] * np.array([0.0, 0.3, 1.0]))
    col *= (1.0 - 0.06 * np.exp(-((x / 0.034) ** 2 + ((y - 1.556) / 0.017) ** 2)))[..., None]
    col *= (1.0 - 0.07 * sstep(np.radians(52), np.radians(88), np.abs(th)))[..., None]
    # ---- the forms: a little shade from the sculpture's hollows (the sun does the rest, by the second sheet)
    col *= (0.74 + 0.26 * F["near"])[..., None] * (0.90 + 0.10 * F["wide"])[..., None]
    # ---- the nose: the nostrils' dark, the crease round the wing, a little light on the tip
    nose_z = z > 0.075
    for sx in (1.0, -1.0):
        dx, dy = (x * sx - 0.0080), (y - 1.5770)
        rx, ry = dx * 0.94 + dy * 0.34, -dx * 0.34 + dy * 0.94
        hole = sstep(1.2, 0.55, np.hypot(rx / 0.0044, ry / 0.0023)) * nose_z
        over(col, alpha, (0.020, 0.009, 0.007), 0.85 * hole)
        relief -= 0.0010 * hole
        rr = np.hypot(x * sx - 0.0124, y - 1.5842)
        ang = np.arctan2(y - 1.5842, x * sx - 0.0124)
        crease = np.exp(-((rr - 0.0104) / 0.0016) ** 2) * sstep(-0.5, 0.4, ang) * sstep(2.5, 1.5, ang) * nose_z
        col *= (1.0 - 0.15 * crease)[..., None]
        relief -= 0.00025 * crease
    tip = np.exp(-((x / 0.0058) ** 2 + ((y - 1.5905) / 0.0052) ** 2)) + 0.6 * gauss(x, 0.0042) * sstep(1.642, 1.62, y) * sstep(1.592, 1.606, y)
    col *= (1.0 + 0.05 * tip * nose_z)[..., None]
    matt *= 1.0 - 0.12 * np.clip(tip, 0, 1) * nose_z
    # ---- lips: the upper with its bow, the deeper of the two; the lower fuller, lighter and rosier towards its middle
    kf = s["full"]
    WU, WL = (0.0222, 0.0200) if child else (0.0256, 0.0232)
    kx = np.clip(1.0 - (x / WU) ** 2, 0.0, 1.0)
    bow = 1.0 - 0.20 * gauss(x, 0.0040) + 0.06 * gauss(ax - 0.0062, 0.004)
    hu_, hl_ = (0.0080, 0.0102) if child else (0.0100, 0.0128) if female else (0.0092, 0.0120)
    top = MOUTH_Y + hu_ * kf * kx ** 0.5 * bow
    bot = MOUTH_Y - hl_ * kf * np.clip(1.0 - (x / WL) ** 2, 0.0, 1.0) ** 0.46
    up_m = sstep(-0.0005, 0.0005, top - y) * sstep(-0.0003, 0.0004, y - MOUTH_Y) * (ax < WU) * front
    lo_m = sstep(-0.0005, 0.0005, y - bot) * sstep(-0.0003, 0.0004, MOUTH_Y - y) * (ax < WL) * front
    lip_m = np.maximum(up_m, lo_m)
    crease = 0.94 + 0.12 * noise(x * 2400.0, y * 110.0, seed + 5)
    skin_now = col.copy()
    tu = np.clip((y - MOUTH_Y) / np.maximum(top - MOUTH_Y, 1e-5), 0.0, 1.0)
    tl = np.clip((MOUTH_Y - y) / np.maximum(MOUTH_Y - bot, 1e-5), 0.0, 1.0)
    round_up = 0.80 + 0.20 * np.sin(np.pi * tu ** 0.8)
    round_lo = 0.74 + 0.26 * np.sin(np.pi * tl ** 0.75)
    up_c = skin_now * np.array([0.56, 0.38, 0.39]) * (crease * round_up)[..., None]
    rosy = np.exp(-((x / 0.012) ** 2 + ((y - (MOUTH_Y - 0.0058 * kf)) / 0.0048) ** 2))[..., None]
    lo_c = skin_now * (np.array([0.76, 0.50, 0.48]) + rosy * (np.array([0.30, 0.09, 0.11]) if female or child else np.array([0.17, 0.05, 0.06]))) * (crease * round_lo)[..., None]
    if child:
        up_c, lo_c = up_c * 1.12, lo_c * 1.06
    worn = 0.0
    if s["lip"] != "natural":
        wu, wl = LIPS[s["lip"]]
        worn = s["lipk"]
        sh = (0.6 + 0.4 * F["near"])[..., None] * crease[..., None]
        up_c = up_c * (1 - worn) + np.asarray(wu) * sh * round_up[..., None] * worn
        lo_c = lo_c * (1 - worn) + np.asarray(wl) * sh * round_lo[..., None] * worn
    col[:] = col * (1 - up_m[..., None]) + up_c * up_m[..., None]
    col[:] = col * (1 - lo_m[..., None]) + lo_c * lo_m[..., None]
    alpha[:] = alpha * (1 - lip_m * worn)
    shine = np.exp(-((x / 0.0085) ** 2 + ((y - (MOUTH_Y - 0.0050 * kf)) / 0.0020) ** 2)) * lo_m
    col *= (1.0 + (0.12 + 0.14 * worn) * shine)[..., None]
    matt *= 1.0 - lip_m * (0.03 + 0.07 * worn)         # (lips shine a little; more, and the sky lies along the lower one as a white line)
    relief += 0.00022 * (np.sin(np.pi * tu) * up_m + np.sin(np.pi * tl) * lo_m) + 0.00004 * (crease - 1.0) / 0.06 * lip_m
    line = np.exp(-(((y - MOUTH_Y - 0.0008 * (ax / 0.026) ** 2) / 0.0007) ** 2)) * sstep(WU + 0.0016, WU - 0.004, ax) * front
    over(col, alpha, (0.022, 0.009, 0.009), 0.9 * line)
    relief -= 0.00022 * line
    corner = np.exp(-(((ax - WU - 0.0004) / 0.0028) ** 2 + ((y - MOUTH_Y) / 0.0028) ** 2)) * front
    col *= (1.0 - 0.28 * corner)[..., None]
    # the lip's edge: a faint light rim above the upper lip, shade below the lower
    col *= (1.0 + 0.07 * np.exp(-(((y - top - 0.0011) / 0.0009) ** 2)) * (ax < 0.021) * front)[..., None]
    col *= (1.0 - 0.13 * np.exp(-(((y - bot + 0.0022) / 0.0022) ** 2)) * (ax < 0.019) * front)[..., None]
    # ---- a beard, or its shadow: hair where it grows, each kind by its own outline
    b = s["beard"]
    if b != "none":
        ath = np.abs(th)
        ragged = 0.0025 * (noise(th * 40.0, y * 150.0, seed + 9) - 0.5)
        # where the cheek's hair stops: from in front of the ear down round to the corner of the mouth
        cheek_line = 1.553 + 0.062 * sstep(np.radians(22), np.radians(88), ath) ** 1.3 + ragged
        # and where it stops below: under the jaw's edge, which rises from the chin towards the ear
        under = 1.509 + 0.036 * sstep(np.radians(18), np.radians(86), ath) ** 1.4 + ragged
        jaw = sstep(-0.002, 0.004, cheek_line - y) * sstep(np.radians(106), np.radians(90), ath) * sstep(-0.004, 0.006, y - under)
        # a moustache: thickest under the nose, thinning out and turning down past the corners of the mouth
        mt = np.clip(1.0 - (x / 0.034) ** 2, 0.0, 1.0)
        lip_top = np.where(ax < WU, top, MOUTH_Y - 0.004 * np.clip((ax - WU) / 0.007, 0.0, 1.0))
        tache = sstep(-0.0004, 0.0014, y - lip_top) * sstep(0.0018, -0.0014, y - lip_top - 0.0074 * mt ** 0.6 + ragged) * (mt > 0) * (z > 0.06)
        tache *= 1.0 - 0.55 * gauss(x, 0.0022) * sstep(0.004, 0.0, y - lip_top - 0.004)                 # thinner in the groove
        chin = sstep(1.3, 0.7, np.hypot(x / 0.0235, (y - 1.5245) / 0.0190) + 8.0 * ragged) * sstep(0.0, 0.003, bot - 0.0018 - y) * sstep(-0.004, 0.006, y - 1.509) * (z > 0.02)
        patch = sstep(1.2, 0.6, np.hypot(x / 0.0055, (y - 1.5405) / 0.0058)) * sstep(0.0, 0.001, bot - 0.0006 - y) * (z > 0.06)
        # from the moustache's ends down round the mouth to the chin's beard, coming in as it goes
        link_x = 0.0215 + 0.0085 * sstep(1.528, MOUTH_Y + 0.002, y)
        link = sstep(1.25, 0.5, np.abs(ax - link_x) / 0.0036) * sstep(1.522, 1.534, y) * sstep(MOUTH_Y + 0.006, MOUTH_Y - 0.001, y) * (z > 0.05)
        m = {"shadow": np.maximum(np.maximum(jaw, tache), chin), "light": np.maximum(np.maximum(tache, 0.85 * chin), 0.7 * link), "full": np.maximum(np.maximum(jaw, tache), np.maximum(chin, patch)),
             "tache": tache, "goatee": np.maximum(chin, patch), "circle": np.maximum(np.maximum(chin, tache), np.maximum(patch, link))}[b]
        m = m * (1.0 - lip_m)
        if b in ("shadow", "light"):
            dots = sstep(0.38, 0.72, noise(th * 620.0, y * 1800.0, seed + 7))
            over(col, alpha, hair, m * s["beardk"] * (0.30 + 0.5 * dots))
            relief += 0.00012 * dots * m
        else:
            tex = 0.70 + 0.30 * noise(th * 480.0, y * 1250.0, seed + 7) + 0.25 * (noise(th * 90.0, y * 260.0, seed + 8) - 0.5)
            over(col, alpha, hair * (0.8 + 0.6 * tex[..., None]) * (0.6 + 0.4 * F["near"])[..., None], np.clip(m * 1.15, 0, 1) * s["beardk"] * np.clip(tex + 0.1, 0.0, 1.0))
            relief += 0.00035 * (tex - 0.7) * m
            matt = matt * (1 - m) + 1.1 * m
    # ---- eyes and brows
    w, hu, hl, tilt = s["eye"]
    for sx in (1.0, -1.0):
        ex0, ey0 = (x * sx - EYE_X), (y - EYE_Y)
        ex, ey = ex0 * np.cos(tilt) + ey0 * np.sin(tilt), -ex0 * np.sin(tilt) + ey0 * np.cos(tilt)
        near_eye = (np.abs(ex) < w * 1.7) & (np.abs(ey) < 0.022) & (z > 0.05)
        k = np.clip(1.0 - (ex / w) ** 2, 0.0, 1.0)
        # the upper lid peaks a little towards the nose, the lower sags a little towards the temple
        up = hu * k ** 0.72 * (1.0 - 0.20 * ex / w)
        lo = -hl * k ** 0.60 * (1.0 + 0.24 * ex / w)
        inside = np.minimum(up - ey, ey - lo)
        m = sstep(-0.00030, 0.00035, inside) * (np.abs(ex) < w) * near_eye
        # ---- the lid above: its fold, the deeper tone of the lid itself, what is worn on it, the light under the brow
        fold_y = up + 0.0026 + 0.0030 * k ** 0.8
        lid = sstep(-0.0004, 0.0005, ey - up) * sstep(0.0008, -0.0003, ey - fold_y) * (np.abs(ex) < w * 1.12) * near_eye
        col *= (1.0 - 0.08 * lid)[..., None]
        matt *= 1.0 - 0.18 * lid
        if s["shadow"] is not None:
            over(col, alpha, s["shadow"], 0.5 * lid * sstep(-w, w * 0.4, ex), 0.3)
        fold = np.exp(-(((ey - fold_y) / 0.00075) ** 2)) * sstep(w * 1.12, w * 0.45, np.abs(ex)) * near_eye
        col *= (1.0 - 0.30 * fold)[..., None]
        relief -= 0.00040 * fold
        under_brow = np.exp(-(((ey - fold_y - 0.0042) / 0.003) ** 2)) * sstep(w * 1.2, w * 0.3, np.abs(ex - 0.2 * w)) * near_eye
        col *= (1.0 + 0.05 * under_brow)[..., None]
        # ---- under the eye: the lower lid's roll, then a faint hollow
        roll = np.exp(-(((ey - lo + 0.0016) / 0.0012) ** 2)) * sstep(w * 1.05, w * 0.4, np.abs(ex)) * near_eye
        col *= (1.0 + 0.045 * roll)[..., None]
        hollow = np.exp(-(((ey - lo + 0.0056) / 0.0032) ** 2)) * sstep(w * 1.1, w * 0.2, np.abs(ex + 0.25 * w)) * near_eye
        col *= (1.0 - (0.035 + 0.16 * age) * hollow)[..., None]
        # ---- the eye: its white (never white: it sits in the lid's shade), the iris, the pupil, the light in it
        shade = (0.62 + 0.38 * sstep(0.0, 0.0034, up - ey)) * (1.0 - 0.26 * np.abs(ex / w) ** 3)
        white = np.array([0.42, 0.39, 0.36]) * (1 - 0.25 * age) * shade[..., None]
        over(col, alpha, white, m, 0.45)
        over(col, alpha, (0.30, 0.11, 0.09), 0.55 * np.exp(-(((ex + w - 0.0016) / 0.0015) ** 2 + ((ey + 0.0004) / 0.0012) ** 2)) * m, 0.5)   # the corner by the nose
        gz = s["gaze"] * sx
        ir = np.hypot(ex - gz, ey - 0.0009)
        R = 0.0068
        ang = np.arctan2(ey - 0.0009, ex - gz)
        fibre = 0.86 + 0.28 * noise(ang * 11.0, ir * 700.0, seed + 2)
        lower = 0.75 + 0.5 * sstep(0.003, -0.004, ey - 0.0009)                               # light comes through from above: the lower iris glows
        iris = np.asarray(s["iris"]) * (0.5 + 1.0 * sstep(0.0022, R * 0.78, ir) - 1.05 * sstep(R * 0.74, R, ir))[..., None] * (fibre * lower * shade)[..., None]
        over(col, alpha, np.maximum(iris, 0.004), m * sstep(R + 0.00035, R - 0.0003, ir))
        over(col, alpha, (0.004, 0.003, 0.003), m * sstep(0.0029, 0.0023, ir))
        gx, gy = ex - gz + 0.0019 * sx, ey - 0.0024                                           # the light: from the same side of the world in both eyes
        over(col, alpha, (0.80, 0.80, 0.80), m * sstep(0.0014, 0.0007, np.hypot(gx, gy * 1.15)), 0.25)
        over(col, alpha, (0.42, 0.42, 0.42), 0.35 * m * sstep(0.0011, 0.0003, np.hypot(gx - 0.0036 * sx, gy + 0.0040)), 0.25)
        relief += 0.00055 * np.clip(1.0 - (ir / (R * 1.15)) ** 2, 0.0, 1.0) * m             # the dome over the iris
        matt = matt * (1 - m) + 0.50 * m                                                     # an eye is wet
        # ---- lashes: a dark line on the upper lid, heavier towards the outer corner; a finer one below; lashes
        # standing off it and a line drawn out past the corner where they are worn
        t_up = s["lash"] * (0.45 + 0.55 * sstep(-w, w * 0.5, ex)) * (1.0 + s["liner"] * 0.6)
        lash = sstep(-0.0003, 0.0002, ey - up) * sstep(t_up + 0.0003, t_up - 0.0002, ey - up) * (np.abs(ex) < w * 1.03) * near_eye
        over(col, alpha, (0.007, 0.006, 0.006), lash)
        relief += 0.00030 * lash
        if s["lashes"] > 0:
            comb = 0.5 + 0.5 * np.sin((ex / w) * 46.0 + 3.0 * noise(ex * 900.0, 3.0, seed + 12))
            reach = s["lashes"] * (0.35 + 0.65 * sstep(-w * 0.6, w * 0.9, ex))
            st = sstep(0.0, 0.0002, ey - up - t_up) * sstep(reach, reach * 0.2, ey - up - t_up) * sstep(0.35, 0.75, comb) * (np.abs(ex) < w * 1.06) * near_eye
            over(col, alpha, (0.007, 0.006, 0.006), 0.8 * st)
        if s["wing"] > 0:
            wx = ex - w
            wy = ey - (0.85 * wx + 0.0002)
            over(col, alpha, (0.007, 0.006, 0.006), sstep(0.0, 0.0006, wx + 0.001) * sstep(s["wing"], s["wing"] * 0.4, wx) * sstep(0.0011, 0.0003, np.abs(wy) + 0.25 * np.maximum(wx, 0)) * near_eye)
        low_line = sstep(0.00025, -0.0002, ey - lo) * sstep(-0.0010, -0.0004, ey - lo) * sstep(-w * 0.55, w * 0.25, ex) * (np.abs(ex) < w) * near_eye
        over(col, alpha, (0.018, 0.011, 0.009), (0.5 + 0.3 * s["liner"]) * low_line)
        # ---- the brow: hairs lying along it, close-set through its body, thinning at its edges and its tail
        thick, arch, drop, lift, blunt = s["brow"]
        bx0, bx1 = -0.0200, 0.0262
        t = (ex0 - bx0) / (bx1 - bx0)
        yb = lift + arch * sstep(0.0, 0.62, t) - (arch * 0.6 + drop) * sstep(0.58, 1.0, t)
        tb = thick * (0.62 + 0.38 * sstep(0.0, 0.25, t)) * (1.0 - 0.74 * sstep(0.48, 1.0, t))
        dy_ = ey0 - yb
        body = sstep(0.60, 0.42, np.abs(dy_) / np.maximum(tb, 1e-5)) * sstep(-0.045 + 0.03 * blunt, 0.03 + 0.05 * (1 - blunt), t) * sstep(1.0, 0.9, t)
        # hairs: fine streaks along the brow's own way (rising at its start, lying over towards its tail)
        lean = 1.05 - 1.25 * sstep(0.0, 0.7, t)
        ca, sa = np.cos(lean), np.sin(lean)
        along, across = ex0 * ca + dy_ * sa, -ex0 * sa + dy_ * ca
        hairs = noise(across * 6500.0, along * 950.0, seed + 4) * 0.6 + noise(across * 3600.0 + 7.0, along * 520.0, seed + 14) * 0.4
        a = np.clip(body * (0.74 + 0.60 * sstep(0.25, 0.7, hairs)), 0.0, 1.0) * (z > 0.05)
        over(col, alpha, hair * (0.9 + 0.5 * hairs[..., None]), a * (0.96 - 0.25 * age) * (0.72 if child else 1.0))
        relief += 0.00022 * a * hairs
        matt = matt * (1 - a) + 1.05 * a
    # ---- what the years draw
    if age > 0:
        for k_, yy in enumerate((1.668, 1.679, 1.690)):
            wob = 0.0012 * (noise(x * 70.0, k_ * 3.0, seed + 6) - 0.5)
            ln = np.exp(-(((y - yy - wob) / 0.0007) ** 2)) * sstep(0.045, 0.02, ax) * front
            col *= (1.0 - 0.12 * age * ln)[..., None]
            relief -= 0.00025 * age * ln
        fold = np.exp(-((np.abs(ax - (0.016 + 0.55 * (1.584 - y))) / 0.0012) ** 2)) * sstep(1.586, 1.578, y) * sstep(1.548, 1.556, y) * front
        col *= (1.0 - 0.22 * age * fold)[..., None]
        relief -= 0.0004 * age * fold
        crow = np.exp(-(((ax - EYE_X - w - 0.004) / 0.004) ** 2)) * (0.5 + 0.5 * np.sin((y - EYE_Y) * 1500.0)) * gauss(y - EYE_Y, 0.006) * (z > 0.03)
        col *= (1.0 - 0.10 * age * crow)[..., None]
    if s["mole"] is not None:
        over(col, alpha, (0.03, 0.014, 0.01), 0.85 * sstep(0.0012, 0.0006, np.hypot(x - s["mole"][0], y - s["mole"][1])) * (z > 0.05))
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
