"""The faces: painted here, nobody's photograph. Each is a cell of one sheet, laid round the front of the head (the
angle about the head's upright axis across, height down), so it does not smear at the cheek as a flat projection does.

A face is paint over forms: the forms (how deep the eye sockets lie, the hollow beside the nose, the line of the mouth)
are read off the sculpted head as its shading, once for men and once for women; the paint is eyes with their lids and
lashes, brows, lips, the nostrils, a beard or its shadow, and what differs from one person to the next comes from a
list of numbers (FACES). The sheet's colour is for one reference skin; its alpha says how far a texel is skin (1) or
its own colour whatever the skin (0: the white of an eye, a lash). The shader multiplies skin by the person's own tone
(src/npc/materials.ts), so every face comes in every complexion."""
from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np

from .head import head_sdf

PX = 320                        # a face's cell (square)
TH_MAX = np.radians(105.0)      # how far round the head a cell reaches, each way
KW = 1.6                        # how much closer its columns are at the front than at the ear
Y_TOP, Y_BOT = 1.722, 1.500
#: the skin the sheet is painted in (linear)
REF = np.array([0.240, 0.125, 0.078])


def u_of(th):
    return 0.5 + 0.5 * np.arcsinh(np.asarray(th) / TH_MAX * np.sinh(KW)) / KW


def th_of(u):
    return TH_MAX * np.sinh(KW * (2.0 * np.asarray(u) - 1.0)) / np.sinh(KW)


def v_of(y):
    return (Y_TOP - np.asarray(y)) / (Y_TOP - Y_BOT)


def sstep(a, b, x):
    t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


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


def forms(female: bool, cache: Path | None = None) -> dict:
    """What the sculpted head gives every face of a sex: each texel's place on it, and how shut in that place is
    (1 open, towards 0 in a hollow), near and wide."""
    src = Path(__file__).with_name("head.py").read_bytes() + Path(__file__).read_bytes()[:0]
    key = hashlib.sha1(src + bytes([female, PX & 255, PX >> 8]) + repr((TH_MAX, KW, Y_TOP, Y_BOT)).encode()).hexdigest()[:12]
    f = cache / f"faceforms_{'f' if female else 'm'}_{key}.npz" if cache else None
    if f and f.exists():
        return dict(np.load(f))
    if cache and cache.exists():                                  # the head has changed: the old forms are of no use
        for old in cache.glob(f"faceforms_{'f' if female else 'm'}_*.npz"):
            old.unlink()
    sdf = lambda P: head_sdf(P, female, "all")
    u = (np.arange(PX) + 0.5) / PX
    th = th_of(u)[None, :] + np.zeros((PX, 1))
    y = (Y_TOP - u * (Y_TOP - Y_BOT))[:, None] + np.zeros((1, PX))
    dirs = np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], -1)
    org = np.stack([np.zeros_like(y), y, np.zeros_like(y)], -1)
    rho = np.arange(0.135, 0.0, -0.003)
    hit = np.zeros((PX, PX), bool)
    lo = np.zeros((PX, PX))
    hi = np.zeros((PX, PX))
    for r0 in range(0, PX, 40):
        P = org[r0:r0 + 40, :, None, :] + dirs[r0:r0 + 40, :, None, :] * rho[None, None, :, None]
        ins = sdf(P) < 0
        first = np.argmax(ins, 2)
        hit[r0:r0 + 40] = ins.any(2) & (first > 0)
        lo[r0:r0 + 40], hi[r0:r0 + 40] = rho[first], rho[np.maximum(first - 1, 0)]
    for _ in range(9):
        mid = 0.5 * (lo + hi)
        m = sdf(org + dirs * mid[..., None]) < 0
        lo, hi = np.where(m, mid, lo), np.where(m, hi, mid)
    P = org + dirs * (0.5 * (lo + hi))[..., None]
    e = 0.0006
    g = np.stack([sdf(P + np.array(d) * e) - sdf(P - np.array(d) * e) for d in ((1, 0, 0), (0, 1, 0), (0, 0, 1))], -1)
    n = g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-12)

    def occ(dists, lift=0.0):
        a = np.zeros((PX, PX))
        for d in dists:
            a += np.clip((d - sdf(P + n * d + np.array([0.0, lift * d, 0.0]))) / d, 0.0, 1.0)
        return 1.0 - a / len(dists)

    from scipy.ndimage import gaussian_filter
    out = {"P": P, "n": n, "hit": hit, "near": gaussian_filter(occ((0.0015, 0.003, 0.005)), 0.8), "wide": gaussian_filter(occ((0.008, 0.014, 0.022, 0.032)), 4.0), "th": th}
    if f:
        f.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(f, **out)
    return out


# ---- what makes one face another. Lengths in metres; `eye` (half-width, opening above and below its line, tilt of
# the outer corner in radians); `brow` (thickness, arch, drop of the tail, lift above the eye); `lash` the upper line's
# thickness, `wing` its flick past the corner; `lip`: natural, or a colour worn; `beard`: none, shadow, goatee, full,
# tache, circle; `age` 0 .. 1 greys the brow and beard and draws the lines of a face that has laughed and frowned a while
BASE = {"eye": (0.0163, 0.0056, 0.0049, 0.06), "iris": (0.034, 0.017, 0.009), "brow": (0.0066, 0.0026, 0.0018, 0.0150), "lash": 0.0013, "wing": 0.0,
        "lip": "natural", "lipk": 1.0, "beard": "none", "beardk": 0.0, "age": 0.0, "shadow": None, "blush": 0.0, "mole": None, "seed": 1, "gaze": 0.0}
MEN = [
    {"brow": (0.0068, 0.0024, 0.0016, 0.0148), "beard": "shadow", "beardk": 0.5, "seed": 11},
    {"eye": (0.0159, 0.0051, 0.0047, 0.03), "brow": (0.0074, 0.0018, 0.0012, 0.0142), "beard": "circle", "beardk": 0.92, "seed": 12},
    {"eye": (0.0167, 0.0058, 0.0052, 0.08), "brow": (0.0060, 0.0030, 0.0020, 0.0156), "beard": "none", "seed": 13},
    {"eye": (0.0161, 0.0048, 0.0049, 0.02), "brow": (0.0072, 0.0022, 0.0014, 0.0144), "beard": "full", "beardk": 0.95, "seed": 14},
    {"eye": (0.0165, 0.0055, 0.0047, 0.05), "brow": (0.0064, 0.0026, 0.0018, 0.0150), "beard": "tache", "beardk": 0.9, "seed": 15},
    {"eye": (0.0157, 0.0047, 0.0052, 0.00), "brow": (0.0066, 0.0016, 0.0022, 0.0146), "beard": "shadow", "beardk": 0.4, "age": 0.75, "seed": 16},
    {"eye": (0.0163, 0.0052, 0.0049, 0.04), "brow": (0.0070, 0.0024, 0.0014, 0.0146), "beard": "goatee", "beardk": 0.92, "seed": 17},
    {"eye": (0.0159, 0.0047, 0.0054, 0.00), "brow": (0.0064, 0.0014, 0.0024, 0.0144), "beard": "full", "beardk": 0.85, "age": 1.0, "seed": 18},
]
WOMEN = [
    {"eye": (0.0169, 0.0064, 0.0052, 0.10), "brow": (0.0046, 0.0040, 0.0016, 0.0172), "lash": 0.0020, "wing": 0.0038, "lip": "plum", "seed": 21},
    {"eye": (0.0165, 0.0060, 0.0049, 0.07), "brow": (0.0050, 0.0034, 0.0018, 0.0164), "lash": 0.0017, "lip": "natural", "seed": 22},
    {"eye": (0.0171, 0.0066, 0.0054, 0.12), "brow": (0.0044, 0.0044, 0.0014, 0.0176), "lash": 0.0021, "wing": 0.0048, "lip": "red", "shadow": (0.10, 0.045, 0.02), "blush": 0.5, "seed": 23},
    {"eye": (0.0163, 0.0056, 0.0049, 0.05), "brow": (0.0052, 0.0030, 0.0020, 0.0160), "lash": 0.0016, "lip": "brown", "mole": (0.024, 1.572), "seed": 24},
    {"eye": (0.0167, 0.0062, 0.0049, 0.09), "brow": (0.0042, 0.0042, 0.0014, 0.0172), "lash": 0.0020, "wing": 0.0032, "lip": "nude", "blush": 0.3, "seed": 25},
    {"eye": (0.0161, 0.0052, 0.0052, 0.03), "brow": (0.0048, 0.0026, 0.0022, 0.0158), "lash": 0.0015, "lip": "natural", "age": 0.8, "seed": 26},
    {"eye": (0.0169, 0.0062, 0.0052, 0.10), "brow": (0.0046, 0.0038, 0.0016, 0.0168), "lash": 0.0019, "wing": 0.0028, "lip": "berry", "shadow": (0.05, 0.03, 0.06), "seed": 27},
    {"eye": (0.0165, 0.0058, 0.0049, 0.06), "brow": (0.0054, 0.0032, 0.0018, 0.0162), "lash": 0.0016, "lip": "plum", "lipk": 0.6, "seed": 28},
]
# what is worn on the lips: the upper, the lower, and how far it covers the lip's own colour
LIPS = {"plum": ((0.065, 0.014, 0.028), (0.10, 0.024, 0.04)), "red": ((0.17, 0.010, 0.014), (0.25, 0.016, 0.02)), "brown": ((0.07, 0.028, 0.018), (0.11, 0.044, 0.028)),
        "nude": ((0.15, 0.064, 0.05), (0.22, 0.10, 0.08)), "berry": ((0.11, 0.010, 0.042), (0.17, 0.016, 0.06))}
EYE_X, EYE_Y, MOUTH_Y = 0.0325, 1.6262, 1.5567
HAIRC = np.array([0.012, 0.010, 0.009])


def over(col, alpha, c, a, skin: float = 0.0):
    """lay colour c with coverage a over the sheet; `skin`: how far the laid colour follows the person's skin"""
    a = np.clip(a, 0.0, 1.0)[..., None]
    col[:] = col * (1 - a) + np.asarray(c) * a
    alpha[:] = alpha * (1 - a[..., 0]) + skin * a[..., 0]


def paint(F: dict, spec: dict, female: bool) -> np.ndarray:
    """one face: (PX, PX, 4), linear colour and the skin share"""
    s = BASE | spec
    x, y, z = F["P"][..., 0], F["P"][..., 1], F["P"][..., 2]
    th = F["th"]
    seed = s["seed"]
    age = s["age"]
    col = np.zeros((PX, PX, 3)) + REF
    alpha = np.ones((PX, PX))
    hair = HAIRC * (1 - age) + np.array([0.33, 0.32, 0.31]) * age
    # ---- the skin itself: not one flat colour. Warmer on the cheeks, a little lighter down the middle of the face,
    # deeper round the eyes and the mouth, and never quite even
    mott = noise(th * 14.0, y * 55.0, seed) - 0.5
    fine = noise(th * 260.0, y * 900.0, seed + 3) - 0.5
    col *= (1.0 + 0.07 * mott + 0.035 * fine)[..., None]
    cheek = np.exp(-(((np.abs(x) - 0.043) / 0.017) ** 2 + ((y - 1.597) / 0.014) ** 2))
    col *= 1.0 + cheek[..., None] * (np.array([0.10, -0.01, -0.03]) + s["blush"] * np.array([0.25, -0.03, 0.0]))
    mid = np.exp(-((x / 0.02) ** 2)) * sstep(1.58, 1.62, y) * sstep(1.715, 1.66, y)
    col *= (1.0 + 0.07 * mid)[..., None]
    orbit = np.exp(-(((np.abs(x) - EYE_X) / 0.021) ** 2 + ((y - 1.624) / 0.013) ** 2))
    col *= (1.0 - 0.16 * orbit)[..., None] * (1.0 - 0.05 * orbit[..., None] * np.array([0.0, 0.3, 1.0]))
    mouth_dark = np.exp(-((x / 0.034) ** 2 + ((y - 1.556) / 0.016) ** 2))
    col *= (1.0 - 0.08 * mouth_dark)[..., None]
    # ---- the forms: shade from the sculpture
    col *= (0.56 + 0.44 * F["near"])[..., None] * (0.80 + 0.20 * F["wide"])[..., None]
    # ---- the nose: the nostrils' dark, the crease of the wing, the light along the ridge
    for sx in (1.0, -1.0):
        dx, dy = (x * sx - 0.0078), (y - 1.5768)
        rx, ry = dx * 0.94 + dy * 0.34, -dx * 0.34 + dy * 0.94
        over(col, alpha, (0.018, 0.008, 0.006), 0.9 * sstep(1.25, 0.6, np.hypot(rx / 0.0046, ry / 0.0025)) * (z > 0.08))
        rr = np.hypot(x * sx - 0.0128, y - 1.5842)
        ang = np.arctan2(y - 1.5842, x * sx - 0.0128)
        col *= (1.0 - 0.22 * np.exp(-((rr - 0.0108) / 0.0013) ** 2) * sstep(-0.6, 0.3, ang) * sstep(2.6, 1.6, ang) * (z > 0.07))[..., None]
    ridge = np.exp(-((x / 0.0048) ** 2)) * sstep(1.640, 1.618, y) * sstep(1.590, 1.606, y) + 1.3 * np.exp(-((x / 0.0055) ** 2 + ((y - 1.5905) / 0.005) ** 2))
    col *= (1.0 + 0.07 * ridge * (z > 0.08))[..., None]
    # ---- lips
    WU, WL = 0.0252, 0.0232
    kx = np.clip(1.0 - (x / WU) ** 2, 0.0, 1.0)
    bow = 1.0 - 0.17 * np.exp(-((x / 0.0042) ** 2))
    top = MOUTH_Y + (0.0098 if female else 0.0090) * kx ** 0.55 * bow
    bot = MOUTH_Y - (0.0126 if female else 0.0118) * np.clip(1.0 - (x / WL) ** 2, 0.0, 1.0) ** 0.62
    front = z > 0.07
    up_m = sstep(-0.0005, 0.0006, top - y) * sstep(-0.0002, 0.0004, y - MOUTH_Y) * (np.abs(x) < WU) * front
    lo_m = sstep(-0.0005, 0.0006, y - bot) * sstep(-0.0002, 0.0004, MOUTH_Y - y) * (np.abs(x) < WL) * front
    crease = 0.92 + 0.16 * noise(x * 2600.0, y * 120.0, seed + 5)
    skin_now = col.copy()
    # the upper lip is the deeper of the two; the lower takes the light, pinker towards its middle; each rounds away
    # into shade at its edge
    round_up = 0.78 + 0.22 * np.sin(np.pi * np.clip((y - MOUTH_Y) / np.maximum(top - MOUTH_Y, 1e-5), 0.0, 1.0))
    round_lo = 0.70 + 0.30 * np.sin(np.pi * np.clip((MOUTH_Y - y) / np.maximum(MOUTH_Y - bot, 1e-5), 0.0, 1.0) ** 0.8)
    up_c = skin_now * np.array([0.52, 0.37, 0.38]) * (crease * round_up)[..., None]
    lo_c = skin_now * (np.array([0.74, 0.47, 0.47]) + np.exp(-((x / 0.011) ** 2 + ((y - 1.5495) / 0.0042) ** 2))[..., None] * np.array([0.30, 0.07, 0.09])) * (crease * round_lo)[..., None]
    if s["lip"] != "natural":
        wu, wl = LIPS[s["lip"]]
        sh = (0.55 + 0.45 * F["near"])[..., None] * crease[..., None]
        up_c = up_c * (1 - s["lipk"]) + np.asarray(wu) * sh * round_up[..., None] * s["lipk"]
        lo_c = lo_c * (1 - s["lipk"]) + np.asarray(wl) * sh * round_lo[..., None] * s["lipk"]
    worn = 0.0 if s["lip"] == "natural" else s["lipk"]
    a_up, a_lo = up_m[..., None], lo_m[..., None]
    col[:] = col * (1 - a_up) + up_c * a_up
    col[:] = col * (1 - a_lo) + lo_c * a_lo
    alpha[:] = alpha * (1 - np.maximum(up_m, lo_m) * worn)
    gloss = np.exp(-((x / 0.0075) ** 2 + ((y - 1.5508) / 0.0017) ** 2)) * lo_m
    col *= (1.0 + (0.22 + 0.4 * worn) * gloss)[..., None]
    line = np.exp(-(((y - MOUTH_Y - 0.0007 * (np.abs(x) / 0.024) ** 2) / 0.0008) ** 2)) * sstep(0.0272, 0.022, np.abs(x)) * front
    over(col, alpha, (0.02, 0.008, 0.008), 0.9 * line)
    corner = np.exp(-(((np.abs(x) - 0.0262) / 0.003) ** 2 + ((y - MOUTH_Y) / 0.003) ** 2)) * front
    col *= (1.0 - 0.32 * corner)[..., None]
    # the lip's edge: a faint light rim above the upper lip, shade below the lower
    col *= (1.0 + 0.10 * np.exp(-(((y - top - 0.0012) / 0.0009) ** 2)) * (np.abs(x) < 0.02) * front)[..., None]
    col *= (1.0 - 0.16 * np.exp(-(((y - bot + 0.0022) / 0.0022) ** 2)) * (np.abs(x) < 0.018) * front)[..., None]
    # ---- a beard, or its shadow: hair where it grows, each kind by its own outline
    b = s["beard"]
    if b != "none":
        ath = np.abs(th)
        ragged = 0.0025 * (noise(th * 40.0, y * 150.0, seed + 9) - 0.5)
        # where the cheek's hair stops: from in front of the ear down round to the corner of the mouth
        cheek_line = 1.553 + 0.062 * sstep(np.radians(22), np.radians(88), ath) ** 1.3 + ragged
        jaw = sstep(-0.002, 0.004, cheek_line - y) * sstep(np.radians(106), np.radians(90), ath) * sstep(1.500, 1.516, y)
        # a moustache: thickest under the nose, thinning out and turning down past the corners of the mouth
        mt = np.clip(1.0 - (x / 0.0325) ** 2, 0.0, 1.0)
        lip_top = np.where(np.abs(x) < WU, top, MOUTH_Y - 0.004 * np.clip((np.abs(x) - WU) / 0.007, 0.0, 1.0))
        tache = sstep(-0.0004, 0.0012, y - lip_top) * sstep(0.0015, -0.0012, y - lip_top - 0.0078 * mt ** 0.6 + ragged) * (mt > 0) * (z > 0.06)
        chin = sstep(1.25, 0.72, np.hypot(x / 0.0235, (y - 1.5225) / 0.0205) + 8.0 * ragged) * sstep(0.0, 0.0025, bot - 0.0015 - y) * (z > 0.02)
        patch = sstep(1.2, 0.6, np.hypot(x / 0.0055, (y - (1.5405)) / 0.0058)) * sstep(0.0, 0.001, bot - 0.0006 - y) * (z > 0.06)
        link = sstep(1.3, 0.6, np.abs(np.abs(x) - 0.0285) / 0.0042) * sstep(1.528, 1.538, y) * sstep(MOUTH_Y + 0.004, MOUTH_Y - 0.002, y) * (z > 0.05)
        m = {"shadow": np.maximum(np.maximum(jaw, tache), chin), "full": np.maximum(np.maximum(jaw, tache), np.maximum(chin, patch)), "tache": tache,
             "goatee": np.maximum(chin, patch), "circle": np.maximum(np.maximum(chin, tache), np.maximum(patch, link))}[b]
        m = m * (1.0 - np.maximum(up_m, lo_m))
        if b == "shadow":
            dots = sstep(0.40, 0.74, noise(th * 520.0, y * 1500.0, seed + 7))
            over(col, alpha, hair, m * s["beardk"] * (0.30 + 0.45 * dots))
        else:
            tex = 0.70 + 0.30 * noise(th * 420.0, y * 1100.0, seed + 7) + 0.25 * (noise(th * 90.0, y * 260.0, seed + 8) - 0.5)
            over(col, alpha, hair * (0.8 + 0.6 * tex[..., None]) * (0.6 + 0.4 * F["near"])[..., None], np.clip(m * 1.15, 0, 1) * s["beardk"] * np.clip(tex + 0.1, 0.0, 1.0))
    # ---- eyes and brows
    w, hu, hl, tilt = s["eye"]
    for sx in (1.0, -1.0):
        ex0, ey0 = (x * sx - EYE_X), (y - EYE_Y)
        ex, ey = ex0 * np.cos(tilt) + ey0 * np.sin(tilt), -ex0 * np.sin(tilt) + ey0 * np.cos(tilt)
        k = np.clip(1.0 - (ex / w) ** 2, 0.0, 1.0)
        up = hu * k ** 0.8 * (1.0 - 0.16 * ex / w)
        lo = -hl * k ** 0.62 * (1.0 + 0.22 * ex / w)
        near_eye = (np.abs(ex) < w * 1.6) & (np.abs(ey) < 0.02) & (z > 0.05)
        inside = np.minimum(up - ey, ey - lo)
        m = sstep(-0.00035, 0.00045, inside) * (np.abs(ex) < w) * near_eye
        # the lid above: a little deeper in tone, a fold where it tucks under the brow, and what is worn on it
        crease_y = up + 0.0030 + 0.0024 * k
        lid = sstep(-0.0005, 0.0006, ey - up) * sstep(0.0008, -0.0004, ey - crease_y) * (np.abs(ex) < w * 1.12) * near_eye
        col *= (1.0 - 0.16 * lid)[..., None]
        if s["shadow"] is not None:
            over(col, alpha, s["shadow"], 0.55 * lid * sstep(-w, w * 0.4, ex), 0.3)
        col *= (1.0 - 0.34 * np.exp(-(((ey - crease_y) / 0.0008) ** 2)) * sstep(w * 1.1, w * 0.5, np.abs(ex)) * near_eye)[..., None]
        under = np.exp(-(((ey - lo + 0.0038) / 0.0034) ** 2)) * sstep(w * 1.15, w * 0.4, np.abs(ex)) * near_eye
        col *= (1.0 - (0.10 + 0.16 * age) * under)[..., None]
        # the eye: its white (never white: it sits in the lid's shade), the iris, the pupil, the light in it
        shade = (0.42 + 0.58 * sstep(0.0, 0.0042, up - ey)) * (1.0 - 0.38 * (ex / w) ** 4)
        white = np.array([0.27, 0.245, 0.225]) * (1 - 0.25 * age) * shade[..., None]
        over(col, alpha, white, m, 0.5)
        over(col, alpha, (0.34, 0.12, 0.10), 0.6 * np.exp(-(((ex + w - 0.0014) / 0.0014) ** 2 + ((ey + 0.0006) / 0.0012) ** 2)) * m)
        ir = np.hypot(ex - s["gaze"] * sx, ey - 0.0005)
        R = 0.0064
        fibre = 0.85 + 0.3 * noise(np.arctan2(ey, ex - s["gaze"] * sx) * 9.0, ir * 900.0, seed + 2)
        iris = np.asarray(s["iris"]) * (0.45 + 1.2 * sstep(0.0018, R * 0.8, ir) - 0.9 * sstep(R * 0.72, R, ir))[..., None] * fibre[..., None] * shade[..., None]
        over(col, alpha, iris, m * sstep(R + 0.0004, R - 0.0003, ir))
        over(col, alpha, (0.004, 0.003, 0.003), m * sstep(0.0030, 0.0023, ir))
        gx, gy = ex - s["gaze"] * sx + 0.0019 * sx, ey - 0.0020            # the light: from the same side of the world in both eyes
        over(col, alpha, (0.6, 0.6, 0.6), m * sstep(0.0014, 0.0007, np.hypot(gx, gy)), 0.3)
        over(col, alpha, (0.5, 0.5, 0.5), 0.35 * m * sstep(0.0011, 0.0003, np.hypot(gx - 0.0034 * sx, gy + 0.0036)))
        # lashes: a dark line on the upper lid, heavier towards the outer corner; a finer one below
        t_up = s["lash"] * (0.5 + 0.5 * sstep(-w, w * 0.5, ex))
        over(col, alpha, (0.008, 0.007, 0.007), sstep(-0.0003, 0.0002, ey - up) * sstep(t_up + 0.0003, t_up - 0.0002, ey - up) * (np.abs(ex) < w * 1.03) * near_eye)
        if s["wing"] > 0:
            wx = ex - w
            wy = ey - (0.9 * wx + 0.0002)
            over(col, alpha, (0.008, 0.007, 0.007), sstep(0.0, 0.0006, wx + 0.001) * sstep(s["wing"], s["wing"] * 0.4, wx) * sstep(0.0011, 0.0003, np.abs(wy) + 0.25 * np.maximum(wx, 0)) * near_eye)
        over(col, alpha, (0.02, 0.012, 0.01), 0.55 * sstep(0.0002, -0.0002, ey - lo) * sstep(-0.0009, -0.0004, ey - lo) * sstep(-w * 0.5, w * 0.2, ex) * (np.abs(ex) < w) * near_eye)
        # the brow: from a blunt start by the nose over its arch to a thin tail, drawn hair by hair
        thick, arch, drop, lift = s["brow"]
        t = (ex0 + 0.0195) / 0.0445
        yb = lift + arch * sstep(0.0, 0.64, t) - (arch * 0.55 + drop) * sstep(0.6, 1.0, t)
        tb = thick * (1.0 - 0.72 * sstep(0.45, 1.0, t)) * sstep(-0.01, 0.07, t)
        d = np.abs(ey0 - yb) - tb * 0.5
        strand = noise((ex0 * 0.55 + ey0 * 0.83) * 5200.0, (ex0 * 0.83 - ey0 * 0.55) * 800.0, seed + 4)
        a = sstep(0.0006, -0.0005, d) * (0.80 + 0.20 * strand) * sstep(1.0, 0.94, t) * (t > -0.02) * (z > 0.05)
        over(col, alpha, hair, np.clip(a * 1.1, 0, 1) * (0.97 - 0.25 * age))
    # ---- what the years draw
    if age > 0:
        for k, yy in enumerate((1.668, 1.679, 1.690)):
            wob = 0.0012 * (noise(x * 70.0, k * 3.0, seed + 6) - 0.5)
            col *= (1.0 - 0.16 * age * np.exp(-(((y - yy - wob) / 0.0007) ** 2)) * sstep(0.045, 0.02, np.abs(x)) * (z > 0.07))[..., None]
        fold = np.abs(np.abs(x) - (0.016 + 0.55 * (1.584 - y))) / 0.0012
        col *= (1.0 - 0.26 * age * np.exp(-(fold ** 2)) * sstep(1.586, 1.578, y) * sstep(1.548, 1.556, y) * (z > 0.07))[..., None]
    if s["mole"] is not None:
        over(col, alpha, (0.03, 0.014, 0.01), 0.85 * sstep(0.0012, 0.0006, np.hypot(x - s["mole"][0], y - s["mole"][1])) * (z > 0.05))
    # ---- towards the sheet's edges it runs out into plain skin, so the head beyond it joins without a line
    edge = sstep(0.0, 0.07, np.minimum(np.minimum(v_of(y), 1.0 - v_of(y)), np.minimum(u_of(th), 1.0 - u_of(th))))
    edge = edge[..., None]
    col[:] = REF + (col - REF) * edge
    alpha[:] = 1.0 + (alpha - 1.0) * edge[..., 0]
    return np.concatenate([col, alpha[..., None]], -1)


def sheet(cache: Path | None = None) -> tuple[np.ndarray, dict]:
    """every face: men's cells first, then women's, four across. Linear RGBA, and what the game needs to know of it."""
    cells = []
    for female, specs in ((False, MEN), (True, WOMEN)):
        F = forms(female, cache)
        cells += [paint(F, sp, female) for sp in specs]
    cols = 4
    rows = -(-len(cells) // cols)
    out = np.zeros((rows * PX, cols * PX, 4))
    out[..., :3] = REF
    out[..., 3] = 1.0
    for k, c in enumerate(cells):
        out[(k // cols) * PX:(k // cols + 1) * PX, (k % cols) * PX:(k % cols + 1) * PX] = c
    info = {"cols": cols, "rows": rows, "px": PX, "men": len(MEN), "women": len(WOMEN), "ref": [round(float(v), 4) for v in REF],
            "thMax": float(TH_MAX), "warp": KW, "yTop": Y_TOP, "yBot": Y_BOT,
            "old": [k for k, sp in enumerate(MEN + WOMEN) if sp.get("age", 0) > 0.5]}
    return out, info


def sample(sheet_: np.ndarray, info: dict, face, th, y):
    """the sheet at an angle and a height on the head (as the shader reads it): colour, skin share, and whether the
    place is on the sheet at all"""
    u, v = u_of(th), v_of(y)
    on = (u > 0.0) & (u < 1.0) & (v > 0.0) & (v < 1.0) & (np.abs(th) < TH_MAX)
    px = info["px"]
    fx = np.clip(u * px - 0.5, 0, px - 1.001)
    fy = np.clip(v * px - 0.5, 0, px - 1.001)
    x0, y0 = fx.astype(np.int64), fy.astype(np.int64)
    tx, ty = (fx - x0)[..., None], (fy - y0)[..., None]
    ox, oy = (np.asarray(face) % info["cols"]) * px, (np.asarray(face) // info["cols"]) * px
    g = lambda dx, dy: sheet_[oy + y0 + dy, ox + x0 + dx]
    c = (g(0, 0) * (1 - tx) + g(1, 0) * tx) * (1 - ty) + (g(0, 1) * (1 - tx) + g(1, 1) * tx) * ty
    return c[..., :3], c[..., 3], on
