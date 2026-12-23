"""What is on in the bars: two football matches and a highlife band, each as a photograph of the screen would have it.

A scene in three dimensions (a pitch, its stands, players built of cones with the light on them) through a television camera's
lens, then through the broadcast: a soft picture, bloom, a sharpened edge, colour at half the detail, blocks. The clubs, the
channel and the brands on the boards are the city's own. Used by barart.py (tv-match-1, tv-match-2, tv-music)."""
from __future__ import annotations

import io
import math

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

from .barpaint import F32, font, mix, noise, rgb, seed_of, step

W, H, SS = 640, 360, 3
UP = np.array([0, 0, 1], F32)


def lin(c) -> np.ndarray:
    return rgb(c) ** 2.2


def unit(v) -> np.ndarray:
    v = np.asarray(v, F32)
    return v / np.linalg.norm(v)


class Cam:
    """x to the right along the touchline, y away from the main stand, z up; `wide`: degrees across"""
    def __init__(s, pos, at, wide):
        s.p, s.w, s.h = np.array(pos, F32), W * SS, H * SS
        s.z = unit(np.array(at, F32) - s.p)
        s.x = unit(np.cross(s.z, UP))
        s.y = np.cross(s.x, s.z)
        s.f = s.w / 2 / math.tan(math.radians(wide) / 2)

    def __call__(s, P):
        q = np.asarray(P, F32) - s.p
        d = q @ s.z
        return np.stack([s.w / 2 + s.f * (q @ s.x) / d, s.h / 2 - s.f * (q @ s.y) / d, d], -1)

    def rays(s):
        X, Y = np.meshgrid(np.arange(s.w, dtype=F32) + 0.5 - s.w / 2, s.h / 2 - np.arange(s.h, dtype=F32) - 0.5)
        return s.z + (X[..., None] * s.x + Y[..., None] * s.y) / s.f


class Light:
    def __init__(s, sky, ground, lamps):
        s.sky, s.ground = np.array(sky, F32), np.array(ground, F32)
        s.lamps = [(unit(d), np.array(c, F32)) for d, c in lamps]


# ---------------------------------------------------------------------- people
# how far forward each thigh swings, how far the knee bends, how far out; the same for the arms (upper arm, elbow, out)
POSE = {
    "run1": dict(lean=14, r=(52, 78, 3), l=(-26, 34, 2), ra=(-48, 86, 12), la=(34, 92, 10), rise=0.03),
    "run2": dict(lean=13, r=(22, 22, 3), l=(-8, 98, 3), ra=(-14, 80, 14), la=(8, 88, 12)),
    "sprint": dict(lean=20, r=(70, 96, 2), l=(-34, 18, 3), ra=(-62, 80, 16), la=(52, 96, 10), rise=0.05),
    "jog": dict(lean=8, r=(30, 44, 3), l=(-16, 30, 3), ra=(-26, 70, 14), la=(18, 74, 12)),
    "walk": dict(lean=3, r=(20, 8, 3), l=(-18, 14, 3), ra=(-16, 18, 10), la=(16, 22, 10)),
    "stand": dict(lean=3, r=(4, 6, 8), l=(-3, 4, 8), ra=(4, 16, 13), la=(-4, 14, 13)),
    "ready": dict(lean=24, r=(34, 52, 14), l=(26, 50, 14), ra=(18, 50, 28), la=(16, 54, 28)),
    "strike": dict(lean=-6, r=(-44, 78, 10), l=(18, 22, 4), ra=(-50, 40, 34), la=(40, 30, 58), twist=-24),
    "kicked": dict(lean=-10, r=(66, 12, -6), l=(4, 14, 4), ra=(-52, 30, 40), la=(38, 40, 46), twist=22, rise=0.03),
    "turn": dict(lean=16, r=(38, 60, 16), l=(-20, 30, 14), ra=(-20, 60, 40), la=(26, 70, 36), twist=18),
    "jump": dict(lean=4, r=(24, 76, 6), l=(-18, 58, 6), ra=(64, 60, 58), la=(48, 74, 60), rise=0.62),
    "head": dict(lean=22, r=(-20, 66, 8), l=(-6, 78, 8), ra=(-28, 70, 58), la=(-24, 72, 60), rise=0.68),
    "catch": dict(lean=-2, r=(34, 74, 6), l=(-10, 18, 6), ra=(158, 14, 12), la=(160, 12, 12), rise=0.40),
    "call": dict(lean=2, r=(6, 6, 9), l=(-6, 5, 9), ra=(150, 14, 20), la=(6, 20, 14)),
    "point": dict(lean=6, r=(22, 26, 4), l=(-16, 26, 4), ra=(86, 6, 14), la=(-14, 50, 12)),
}
SKIN = ("#5a3a28", "#6b4631", "#4a2f21", "#7a523a", "#523322")
HAIR = ("#100c0a", "#15100c", "#0d0b0a", "#c9a54a", "#1a1310")


def swing(F, S, a, out=0.0):
    a = math.radians(a)
    return unit(F * math.sin(a) - UP * math.cos(a) + S * math.tan(math.radians(out)))


def man(x, y, face, pose, kit, skin=0, hair=0, tall=1.79, gloves=None, z=0.0, number=None, long=False, fingers=False) -> list:
    """a player as cones: (a, b, radius at a, at b, colour, what it is); `kit`: shirt, shorts, socks, boots; `face`: degrees"""
    q = POSE[pose] if isinstance(pose, str) else pose
    k, h = tall / 1.79, math.radians(face)
    F, S = np.array([math.cos(h), math.sin(h), 0], F32), np.array([-math.sin(h), math.cos(h), 0], F32)
    sk, hr = lin(SKIN[skin % len(SKIN)]), lin(HAIR[hair % len(HAIR)])
    shirt, shorts, sock, boot = (lin(c) for c in kit)
    parts, feet = [], []
    for side, (a, b, o) in ((-1, q["r"]), (1, q["l"])):
        hip = S * side * 0.095 * k
        v, u = swing(F, S * side, a, o), swing(F, S * side, a - b, o * 0.4)
        knee = hip + v * 0.44 * k
        ank = knee + u * 0.42 * k
        t = math.radians((a - b) * 0.75)
        toe = ank + unit(F * math.cos(t) + UP * (math.sin(t) - 0.30)) * 0.17 * k
        if long:                                                                       # (trousers)
            parts += [(hip + v * 0.02, knee, 0.112, 0.084, shorts, "cloth"), (knee, ank + u * 0.02, 0.082, 0.078, shorts, "cloth"), (ank - UP * 0.02, toe, 0.052, 0.040, boot, "boot")]
            feet.append(min(ank[2] - 0.05 * k, toe[2] - 0.036 * k))
            continue
        parts += [(hip + v * 0.02, hip + v * 0.27 * k, 0.108, 0.118, shorts, "cloth"), (hip + v * 0.24 * k, knee, 0.082, 0.058, sk, "skin"),
                  (knee, knee + u * 0.10 * k, 0.057, 0.057, sk, "skin"), (knee + u * 0.10 * k, knee + u * 0.22 * k, 0.060, 0.060, sock, "cloth"),
                  (knee + u * 0.22 * k, ank, 0.060, 0.042, sock, "cloth"), (ank - UP * 0.02, toe, 0.048, 0.036, boot, "boot")]
        feet.append(min(ank[2] - 0.05 * k, toe[2] - 0.036 * k))
    le, tw = math.radians(q["lean"]), math.radians(q.get("twist", 0))
    spine = unit(F * math.sin(le) + UP * math.cos(le))
    neck, S2 = spine * 0.53 * k, unit(S * math.cos(tw) + F * math.sin(tw))
    for side in (-1, 1):
        parts.append((S * side * 0.055 * k - spine * 0.03, neck + S2 * side * 0.085 * k - spine * 0.10 * k, 0.128, 0.118, shirt, "cloth"))
    parts.append((S * 0.05 * k, S * -0.05 * k, 0.122, 0.122, shorts, "cloth"))
    parts.append((neck - S2 * 0.13 * k - spine * 0.055 * k, neck + S2 * 0.13 * k - spine * 0.055 * k, 0.072, 0.072, shirt, "cloth"))
    for side, (a, b, o), hold in ((-1, q["ra"], q.get("rh")), (1, q["la"], q.get("lh"))):
        sh = neck + S2 * side * 0.185 * k - spine * 0.065 * k
        v, u = swing(F, S * side, a, o), swing(F, S * side, a + b, o * 0.35 - (14 if b > 50 else 0))
        if hold:
            t = (F * hold[0] + S * hold[1] + UP * hold[2]) * k - sh
            L = min(float(np.linalg.norm(t)), 0.535 * k)
            t, ca = unit(t), (0.29 ** 2 + (L / k) ** 2 - 0.25 ** 2) / (2 * 0.29 * L / k)
            w = UP * -0.8 + S * side * 0.6 - F * 0.25
            v = unit(t * ca + unit(w - t * (w @ t)) * math.sqrt(max(0.0, 1 - ca * ca)))
            u = unit(t * L - v * 0.29 * k)
        el = sh + v * 0.29 * k
        wr = el + u * 0.25 * k
        parts += [(sh, sh + v * 0.19 * k, 0.066, 0.074, shirt, "cloth"), (sh + v * 0.17 * k, el, 0.046, 0.040, sk, "skin"), (el, wr, 0.040, 0.029, sk, "skin"),
                  (wr, wr + u * 0.08 * k, 0.040, 0.034, lin(gloves) if gloves else sk, "skin")]
        if fingers:                                                                    # an open hand
            e = unit(S - u * (S @ u))
            for i in range(4):
                g = unit(u + e * (i - 1.5) * 0.20)
                parts.append((wr + u * 0.085 * k + e * (i - 1.5) * 0.021 * k, wr + u * 0.085 * k + e * (i - 1.5) * 0.021 * k + g * (0.085 - 0.008 * abs(i - 1.3)) * k, 0.0115, 0.009, sk, "skin"))
            parts.append((wr + u * 0.03 * k - e * side * 0.03, wr + unit(u - e * side * 1.1) * 0.10 * k, 0.014, 0.010, sk, "skin"))
    up = unit(spine + UP * 1.6)
    hd = neck + up * 0.175 * k
    parts += [(neck - spine * 0.03, hd, 0.052, 0.050, sk, "skin"), (hd - up * 0.035 * k + F * 0.018, hd + up * 0.035 * k, 0.082, 0.092, sk, "skin"),
              (hd + up * 0.045 * k - F * 0.012, hd + up * 0.052 * k - F * 0.022, 0.092, 0.092, hr, "hair")]
    base = np.array([x, y, z + q.get("rise", 0.0) * k - min(feet)], F32)
    out = [(a + base, b + base, ra * k, rb * k, c, what) for a, b, ra, rb, c, what in parts]
    if number:
        c = neck - spine * 0.25 * k - F * 0.115 * k + base
        out.append((c, c, 0.0, 0.0, (number, S2, spine, -F, k, shirt), "number"))
    return out


def ball(x, y, z, r=0.13) -> list:
    c = np.array([x, y, z + r], F32)
    return [(c, c, r, r, lin("#f4f3ee"), "ball")]


_FOLD: list = []


def folds():
    if not _FOLD:
        _FOLD.append(noise(512, 512, 3, 26, seed_of("folds"), 0.9, 1.7, 65))
    return _FOLD[0]


def print_number(cam, img, far, at, spec):
    """the number on his back, if it is towards us"""
    text, S2, spine, back, k, under = spec
    if (cam.p - at) @ back < 0.25 * np.linalg.norm(cam.p - at):
        return
    q = np.array([cam(at + S2 * i * 0.135 * k + spine * j * 0.15 * k)[:2] for i in (-1, 1) for j in (-1, 1)])
    x0, y0, x1, y1 = int(q[:, 0].min()) - 1, int(q[:, 1].min()) - 1, int(q[:, 0].max()) + 2, int(q[:, 1].max()) + 2
    if x0 < 0 or y0 < 0 or x1 >= cam.w or y1 >= cam.h or x1 - x0 < 6:
        return
    im = Image.new("L", (72, 64), 0)
    ImageDraw.Draw(im).text((36, 32), text, font=font("archivo", 60), fill=255, anchor="mm")
    m = np.asarray(im.resize((x1 - x0, y1 - y0), Image.BILINEAR), F32) / 255 * (np.abs(far[y0:y1, x0:x1] - cam(at)[2]) < 0.30)
    c = lin("#b01c1c") * 0.7 if under[2] < 0.2 else lin("#1a2f80") * 0.7
    img[y0:y1, x0:x1] = mix(img[y0:y1, x0:x1], c, (m * 0.88)[..., None])


def draw(cam: Cam, parts, light: Light, img, far, shade=None):
    """the cones into the picture, the nearest wins; `shade(x, y)`: how much of the lamps reaches a place on the pitch"""
    N = folds()
    for j, (a, b, ra, rb, c, what) in enumerate(parts):
        if what == "number":
            print_number(cam, img, far, a, c)
            continue
        pa, pb = cam(a), cam(b)
        A, B = ra * cam.f / pa[2], rb * cam.f / pb[2]
        x0, x1 = int(max(0, min(pa[0] - A, pb[0] - B) - 1)), int(min(cam.w, max(pa[0] + A, pb[0] + B) + 2))
        y0, y1 = int(max(0, min(pa[1] - A, pb[1] - B) - 1)), int(min(cam.h, max(pa[1] + A, pb[1] + B) + 2))
        if x1 <= x0 or y1 <= y0:
            continue
        xs, ys = np.arange(x0, x1, dtype=F32)[None, :] + 0.5, np.arange(y0, y1, dtype=F32)[:, None] + 0.5
        dx, dy = pb[0] - pa[0], pb[1] - pa[1]
        t = np.clip(((xs - pa[0]) * dx + (ys - pa[1]) * dy) / (dx * dx + dy * dy + 1e-3), 0, 1)
        r = A + (B - A) * t
        ex, ey = (xs - pa[0] - t * dx) / r, (ys - pa[1] - t * dy) / r
        q = ex * ex + ey * ey
        nz = np.sqrt(np.clip(1 - q, 0, 1))
        d = pa[2] + (pb[2] - pa[2]) * t - nz * (ra + (rb - ra) * t)
        box = far[y0:y1, x0:x1]
        m = (q < 1) & (d < box)
        if not m.any():
            continue
        n = ex[..., None] * cam.x - ey[..., None] * cam.y - nz[..., None] * cam.z
        on = float(shade(a[0], a[1])) if shade else 1.0
        E = mix(light.ground, light.sky, (0.5 + 0.5 * n[..., 2])[..., None]) * (0.62 + 0.38 * nz[..., None])
        for L, k in light.lamps:
            E = E + np.clip((n @ L + 0.12) / 1.12, 0, 1)[..., None] * k * on
            if what in ("skin", "hair"):                                              # the shine of sweat
                E = E + (np.clip(n @ unit(L - cam.z), 0, 1) ** 22)[..., None] * k * on * (0.32 if what == "skin" else 0.1)
        col = np.asarray(c, F32) * E
        if what == "cloth":
            col = col * (1 + 0.13 * N[(np.arange(y0, y1) + 37 * j) % 512][:, (np.arange(x0, x1) + 91 * j) % 512])[..., None]
        if what == "ball":
            col = col * (1 - 0.55 * (np.sin(ex * 7 + 1) * np.sin(ey * 7) > 0.55))[..., None]
        img[y0:y1, x0:x1][m] = col[m]
        box[m] = d[m]


def cast(cam: Cam, X, Y, men, L, soft=0.03):
    """how much of a lamp the players keep from each place on the pitch: every cone, seen from the lamp"""
    e1 = unit(np.cross(L, UP))
    e2, go = np.cross(L, e1), -L[:2] / L[2]
    out = np.zeros(X.shape, F32)
    for parts in men:
        cones = [p for p in parts if p[5] != "number"]
        P = np.array([p[0] for p in cones] + [p[1] for p in cones])
        G = P[:, :2] + go * P[:, 2:3]
        lo, hi = np.minimum(G.min(0), P[:, :2].min(0)) - 0.35, np.maximum(G.max(0), P[:, :2].max(0)) + 0.35
        c = cam(np.array([(u, v, 0) for u in (lo[0], hi[0]) for v in (lo[1], hi[1])], F32))
        x0, x1 = int(max(0, c[:, 0].min())), int(min(cam.w, c[:, 0].max() + 1))
        y0, y1 = int(max(0, c[:, 1].min())), int(min(cam.h, c[:, 1].max() + 1))
        if x1 <= x0 or y1 <= y0:
            continue
        gx, gy = X[y0:y1, x0:x1], Y[y0:y1, x0:x1]
        u, v = gx * e1[0] + gy * e1[1], gx * e2[0] + gy * e2[1]
        best = np.zeros(gx.shape, F32)
        for a, b, ra, rb, _, what in cones:
            au, av, bu, bv = a @ e1, a @ e2, b @ e1, b @ e2
            t = np.clip(((u - au) * (bu - au) + (v - av) * (bv - av)) / ((bu - au) ** 2 + (bv - av) ** 2 + 1e-6), 0, 1)
            d = np.hypot(u - au - t * (bu - au), v - av - t * (bv - av))
            s = soft * (0.6 + 1.6 * max(a[2], b[2]))
            best = np.maximum(best, np.clip((ra + (rb - ra) * t - d) / s + 0.5, 0, 1))
        out[y0:y1, x0:x1] = np.maximum(out[y0:y1, x0:x1], best)
    return out


# ---------------------------------------------------------------------- the ground
def tiled(n, x, y):
    """a noise picture laid on the ground: its value at x, y (in its own px)"""
    return n[np.floor(y).astype(np.int64) % n.shape[0], np.floor(x).astype(np.int64) % n.shape[1]]


def marks(X, Y):
    """how far each place is from the middle of the nearest white line, metres"""
    ax, ay = np.abs(X), np.abs(Y)
    seg = lambda u, u0, u1, v, v0: np.hypot(np.maximum(np.maximum(u0 - u, u - u1), 0), v - v0)
    d = np.minimum(seg(ax, 0, 52.5, ay, 34), seg(ay, 0, 34, ax, 52.5))
    d = np.minimum(d, seg(ay, 0, 34, ax, 0))
    d = np.minimum(d, np.abs(np.hypot(X, Y) - 9.15))
    for deep, half in ((16.5, 20.16), (5.5, 9.16)):
        d = np.minimum(d, np.minimum(seg(ay, 0, half, ax, 52.5 - deep), seg(ax, 52.5 - deep, 52.5, ay, half)))
    r = np.hypot(ax - 41.5, Y)
    d = np.minimum(d, np.where(ax < 36, np.abs(r - 9.15), 9))
    d = np.minimum(d, np.maximum(r - 0.06, 0))
    return np.minimum(d, np.where((ax < 52.5) & (ay < 34), np.abs(np.hypot(ax - 52.5, ay - 34) - 1), 9))


def turf(X, Y, D, night, seed, check=False):
    """mown in bands, played on: light and dark blades, thin places, the mouths of the goals worn to the soil"""
    fine, mid, big = noise(1024, 1024, 1.5, 9, seed + 1, 0.5), noise(1024, 1024, 4, 90, seed + 2, 1.0), noise(1024, 1024, 30, 700, seed + 3, 1.2)
    f, m, b = tiled(fine, X / 0.05, Y / 0.05), tiled(mid, X / 0.09, Y / 0.09), tiled(big, X / 0.12, Y / 0.12)
    s = step(-0.05, 0.05, np.sin(math.pi * X / 5.25)) * 2 - 1
    if check:
        s = 0.75 * s + 0.75 * (step(-0.05, 0.05, np.sin(math.pi * Y / 5.67)) * 2 - 1)
    c = mix(lin("#4c6b2f"), lin("#5e7f39"), (0.5 + 0.42 * s)[..., None])
    if check:
        m, b = m * 0.55, b * 0.45
    c = c * (1 + 0.10 * f + 0.09 * m + 0.08 * b)[..., None]
    c = mix(c, lin("#7f8248"), np.clip(0.12 + 0.18 * b + 0.10 * m, 0, 0.5)[..., None])
    ax = np.abs(X)
    worn = 1.1 * np.exp(-((ax - 50.6) / 1.9) ** 2 - (Y / 3.6) ** 2) + 0.55 * np.exp(-((ax - 41.5) / 1.0) ** 2 - (Y / 1.0) ** 2) + 0.35 * np.exp(-((np.abs(Y) - 33.6) / 0.8) ** 2)
    c = mix(c, lin("#8c7850"), np.clip(worn * (0.8 + 0.35 * m + 0.2 * f) - 0.12, 0, 0.8)[..., None])
    out = step(34.6, 35.0, np.abs(Y)) + step(53.6, 54.0, ax)
    c = mix(c, lin("#3d5a30") * (1 + 0.05 * m)[..., None], np.clip(out, 0, 1)[..., None] * 0.8)
    d = marks(X, Y)
    g = np.hypot(np.gradient(d, axis=0), np.gradient(d, axis=1)) + 1e-4
    line = np.clip((0.065 - d) / np.minimum(g, 0.2) + 0.5, 0, 1) * (0.86 + 0.10 * np.clip(f + m, -1.5, 1))
    return mix(c, lin("#eef0e6"), line[..., None])


# ---------------------------------------------------------------------- the stands and their boards
BRANDS = [("HAPPYBROTHER", "anton", "#0d0b08", "#f2b52a"), ("CHALE", "slab", "#b3181f", "#fbeecb"), ("CHALE TEL", "jakarta", "#0b3fae", "#ffffff"),
          ("BoilMax", "archivo", "#d8261c", "#ffd21f"), ("BigMart", "archivo", "#f4f5f0", "#0e7a45"), ("Belvik", "flow", "#1a63c4", "#ffffff")]
CROWD = ["#e8b820", "#d8241f", "#f0efe8", "#1f4fae", "#1a1a1e", "#e07a1c", "#6fa8d8", "#2f7d46", "#c9c4b8", "#7a2a58", "#5a5d66", "#e9d9a0"]


def strip(order, high=96, long=7.0, tall=1.15):
    """the boards, end to end: a picture `high` px tall"""
    w = int(high * long / tall)
    im = Image.new("RGB", (w * len(order), high))
    d = ImageDraw.Draw(im)
    for i, k in enumerate(order):
        text, face, back, ink = BRANDS[k]
        d.rectangle([i * w, 0, (i + 1) * w - 3, high], fill=back)
        f = font(face, int(high * (0.92 if face != "anton" else 0.80)))
        b = f.getbbox(text)
        d.text((i * w + (w - b[2] - b[0]) / 2, (high - b[3] - b[1]) / 2), text, font=f, fill=ink)
        if text in ("CHALE TEL", "BoilMax"):
            d.polygon([((i + 1) * w - 60, 0), ((i + 1) * w - 20, 0), ((i + 1) * w - 52, high), ((i + 1) * w - 92, high)], fill="#f5b81e")
    return np.asarray(im, F32) / 255


def people(u, z, seed, home=0.0):
    """a full stand: `u` metres along it, `z` metres up from the first row; `home`: + yellow and red, - white and blue"""
    R = np.random.default_rng(seed).random((64, 640, 8)).astype(F32)
    high, wide = 0.47, 0.50
    out = np.zeros(u.shape + (3,), F32)
    out[:] = lin("#1d2026")
    pal = np.stack([mix(lin(c), np.full(3, lin(c).mean(), F32), 0.30) for c in CROWD]) * 0.62
    big = noise(64, 640, 2, 60, seed + 5, 1.1)
    for back in (1, 0):                                                              # (the row behind first: its shoulders over the next one's heads)
        j = np.floor(z / high).astype(int) + back
        b = z - j * high
        i = np.floor(u / wide + 0.5 * (j % 2)).astype(int)
        q = R[j % 64, i % 640]
        a = u - (i + 0.5 - 0.5 * (j % 2)) * wide - (q[..., 0] - 0.5) * 0.18
        up = 0.30 + (q[..., 1] - 0.5) * 0.16 + 0.14 * (q[..., 2] > 0.80)
        there = q[..., 3] > 0.04
        side = home + 1.4 * big[j % 64, i % 640] * 0.5
        pick = (q[..., 4] * 12).astype(int) % 12
        pick = np.where(q[..., 5] < np.clip(0.30 + 0.4 * side, 0, 0.75), (q[..., 6] * 2).astype(int), pick)
        pick = np.where(q[..., 5] > 1 - np.clip(0.30 - 0.4 * side, 0, 0.75), 2 + (q[..., 6] * 2).astype(int), pick)
        lum = (0.45 + 0.95 * q[..., 7])[..., None]
        body = (np.abs(a / 0.225) ** 2.6 + np.abs((b - up + 0.36) / 0.27) ** 2.6 < 1) & there
        arm = (np.abs(np.abs(a) - 0.17) < 0.035) & (b > up - 0.2) & (b < up + 0.24) & (q[..., 2] > 0.80) & there
        head = ((a / 0.092) ** 2 + ((b - up) / 0.125) ** 2 < 1) & there
        out = np.where(body[..., None], pal[pick] * lum * (0.75 + 0.6 * np.clip((b - up + 0.55) / 0.5, 0, 1))[..., None], out)
        out = np.where((head | arm)[..., None], lin("#4a3022") * lum * (0.7 + 0.9 * np.clip((b - up + 0.1) / 0.2, 0, 1))[..., None], out)
    way = np.abs((u % 13.0) - 6.5) < 0.55
    return np.where(way[..., None], lin("#8d8a84") * (0.7 + 0.5 * ((z / high * 2) % 1 > 0.5))[..., None], out)


def ground(cam: Cam, light: Light, men, seed, order, night=False, check=False, shade=None, glow=1.0, home=0.0):
    """everything but the players: light, far (how far each place is), and the places on the pitch"""
    D = cam.rays()
    inf = np.float32(1e6)
    with np.errstate(divide="ignore", invalid="ignore"):
        hit = lambda t, ok: np.where(ok & (t > 0), t, inf)
        at = lambda t: cam.p + t[..., None] * D
        t0 = -cam.p[2] / D[..., 2]
        p0 = at(t0)
        T = [hit(t0, (D[..., 2] < 0) & (p0[..., 1] < 41) & (np.abs(p0[..., 0]) < 61.5))]
        t = (38.6 - cam.p[1]) / D[..., 1]
        z = cam.p[2] + t * D[..., 2]
        T.append(hit(t, (z > 0) & (z < 1.15) & (np.abs(cam.p[0] + t * D[..., 0]) < 57.5)))
        t = (np.sign(D[..., 0]) * 58 - cam.p[0]) / D[..., 0]
        z = cam.p[2] + t * D[..., 2]
        T.append(hit(t, (z > 0) & (z < 1.15) & (np.abs(cam.p[1] + t * D[..., 1]) < 36.5)))
        k = 0.58
        t = (1.5 - cam.p[2] + k * (cam.p[1] - 41)) / (D[..., 2] - k * D[..., 1])
        T.append(hit(t, (cam.p[1] + t * D[..., 1] > 41)))
        sg = np.sign(D[..., 0])
        t = (1.5 - cam.p[2] + k * (cam.p[0] * sg - 61.5)) / (D[..., 2] - k * D[..., 0] * sg)
        T.append(hit(t, (cam.p[0] + t * D[..., 0]) * sg > 61.5))
        t = (41 - cam.p[1]) / D[..., 1]
        T.append(hit(t, (cam.p[2] + t * D[..., 2] < 1.5)))
        t = (sg * 61.5 - cam.p[0]) / D[..., 0]
        T.append(hit(t, (cam.p[2] + t * D[..., 2] < 1.5)))
    T = np.stack(T)
    who, t = T.argmin(0), T.min(0)
    P = at(np.minimum(t, 400))
    X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
    img = np.zeros(D.shape, F32)
    # the pitch
    m = who == 0
    on = shade(X, Y) if shade else np.ones_like(X)
    a = turf(X, Y, D, night, seed, check)
    E = np.zeros(D.shape, F32) + mix(light.ground, light.sky, 0.9)
    for L, c in light.lamps:
        E += (np.clip(L[2], 0, 1) * (1 - cast(cam, X, Y, men, L)) * on)[..., None] * c
    for q in men:                                                                    # and the dark right under his boots
        for p in (p for p in q if p[5] == "boot"):
            x, y, z = (p[0] + p[1]) / 2
            c = cam(np.array([(x + i, y + j, 0) for i in (-0.7, 0.7) for j in (-0.7, 0.7)], F32))
            box = slice(max(0, int(c[:, 1].min())), max(0, int(c[:, 1].max()))), slice(max(0, int(c[:, 0].min())), max(0, int(c[:, 0].max())))
            E[box] *= (1 - 0.55 * math.exp(-max(0.0, z - 0.06) / 0.22) * np.exp(-((X[box] - x) ** 2 + (Y[box] - y) ** 2) / 0.055))[..., None]
    img = np.where(m[..., None], a * E, img)
    # the boards
    S = strip(order)
    long = 7.0
    for w, u in ((1, X + 57.5), (2, np.where(X > 0, 36.5 - Y, Y + 36.5))):
        m = who == w
        px = np.clip((1.15 - Z) / 1.15 * S.shape[0], 0, S.shape[0] - 1).astype(int), (u / long * S.shape[1] / len(order)).astype(int) % S.shape[1]
        img = np.where(m[..., None], S[px] ** 2.2 * glow, img)
    # the people
    lit = light.sky * 0.8 + sum(c for _, c in light.lamps) * (0.17 if night else 0.42)
    for w, u, d in ((3, X, Y), (4, Y, np.abs(X) - 20.5)):
        m = who == w
        c = people(u + 200, np.maximum(Z - 1.5, 0), seed + w, home if w == 3 else home + 0.4)
        img = np.where(m[..., None], c * lit * (1 + 0.12 * np.sin(u / 9 + w))[..., None], img)
    for w in (5, 6):
        img = np.where((who == w)[..., None], lin("#6b6e74") * (0.5 + 0.35 * Z / 1.5)[..., None] * light.sky, img)
    stand = np.isin(who, (3, 4, 5, 6)).astype(F32)
    return img, np.where(who == 0, t + 0.0, t), X, Y, stand


# ---------------------------------------------------------------------- the broadcast
def blur(a, s, sx=None):
    sx = s if sx is None else sx
    return nd.gaussian_filter(a, (s, sx, 0) if a.ndim == 3 else (s, sx))


def air(img, over=None, expo=1.0, bloom=0.10, soft=0.62, sat=1.12, q=44, lift=0.012) -> np.ndarray:
    """light -> what the set shows: 640 x 360, 0..1; `over`: the graphics laid on it (rgb, how much), full size"""
    img = img * expo
    img = blur(img, soft * SS)
    hot = np.clip(img - 0.75, 0, 4)
    img = img + bloom * (blur(hot, 4 * SS) + 0.6 * blur(hot, 14 * SS)) + 0.03 * blur(img, 20 * SS)
    img = img.reshape(H, SS, W, SS, 3).mean((1, 3))
    v = img / (1 + 0.32 * img) * 1.32                                                  # (the shoulder of a television camera)
    v = np.clip(v, 0, 1) ** (1 / 2.2)
    l = (v @ np.array([0.30, 0.59, 0.11], F32))[..., None]
    v = l + (v - l) * sat
    v = v + 0.55 * (v - blur(v, 1.15))                                                 # the edge it is given on the way out
    v = mix(v, v * v * (3 - 2 * v), 0.35)
    r = np.random.default_rng(5)
    v = v + r.normal(0, 0.008, (H, W, 1)) + lift
    if over is not None:
        c, k = (o.reshape(H, SS, W, SS, -1).mean((1, 3)) for o in over)
        v = v * (1 - k) + c
    im = Image.fromarray((np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8))
    b = io.BytesIO()
    im.save(b, "JPEG", quality=q, subsampling=2)
    v = np.asarray(Image.open(b).convert("RGB"), F32) / 255
    v = blur(v, 0.38)                                                                  # and the photograph of the screen
    y, x = np.mgrid[0:H, 0:W].astype(F32)
    return np.clip(v * (1.02 - 0.10 * ((x / W - 0.5) ** 2 + (y / H - 0.5) ** 2) * 2)[..., None], 0, 1)


def net(cam: Cam, img, side, k=0.42):
    """the goal at x = side * 52.5: its frame as cones, its net as cord"""
    x0, h, w = side * 52.5, 2.44, 3.66
    back, top = side * 54.6, side * 53.5
    n = lambda a, b, t: a + (b - a) * t
    runs = []
    for i in range(int(2 * w / 0.21) + 1):                                             # up the back, over the top
        y = -w + i * 0.21
        runs.append([(back, y, 0), (n(back, top, 0.5) + side * 0.12, y, h * 0.5), (top, y, h - 0.05), (x0, y, h)])
    for j in range(12):
        z = j * 0.21
        xb = n(back, top, z / h) + side * 0.12 * math.sin(math.pi * z / h)
        runs.append([(x0, -w, z), (xb, -w, z), (xb, w, z), (x0, w, z)])
    for i in range(1, 9):
        for y in (-w, w):
            t = i / 9
            runs.append([(n(x0, back, t), y, 0), (n(x0, top, min(1, t * 1.3)), y, h if t < 0.77 else h * (1 - (t - 0.77) * 3.0))])
    im = Image.new("L", (cam.w, cam.h), 0)
    d = ImageDraw.Draw(im)
    for r in runs:
        d.line([tuple(p[:2]) for p in cam(np.array(r, F32))], fill=255, width=1)
    m = np.asarray(im, F32) / 255 * k
    img[:] = mix(img, np.array([0.80, 0.84, 0.88], F32) * 1.1, m[..., None])
    white, bar = lin("#f6f6f2"), lambda a, b, r=0.065: (np.array(a, F32), np.array(b, F32), r, r, white, "post")
    return [bar((x0, -w, 0), (x0, -w, h)), bar((x0, w, 0), (x0, w, h)), bar((x0, -w, h), (x0, w, h)), bar((x0, -w, h), (top, -w, h), 0.03), bar((x0, w, h), (top, w, h), 0.03),
            bar((top, -w, h), (back, -w, 0), 0.025), bar((top, w, h), (back, w, 0), 0.025)]


def corner(x, y, c="#e8c21c"):
    p = lambda *v: np.array(v, F32)
    out = [(p(x, y, 0), p(x, y, 1.55), 0.022, 0.022, lin("#e8e8e0"), "post")]
    for k in range(4):
        out.append((p(x + 0.05 + 0.10 * k, y, 1.40 - 0.02 * k), p(x + 0.12 + 0.10 * k, y, 1.37 - 0.02 * k), 0.13 - 0.026 * k, 0.11 - 0.026 * k, lin(c), "cloth"))
    return out


# ---------------------------------------------------------------------- the graphics
class Laid:
    """what the channel lays over the picture: letters and plates, full size"""
    def __init__(s):
        s.im = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))

    def plate(s, x0, y0, x1, y1, c, a=1.0, r=0.0, slant=0.0):
        t = Image.new("RGBA", s.im.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(t)
        q = tuple(int(v * 255) for v in rgb(c)) + (int(a * 255),)
        if slant:
            d.polygon([((x0 + slant) * SS, y0 * SS), ((x1 + slant) * SS, y0 * SS), (x1 * SS, y1 * SS), (x0 * SS, y1 * SS)], fill=q)
        else:
            d.rounded_rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], r * SS, fill=q)
        s.im = Image.alpha_composite(s.im, t)

    def text(s, x, y, text, face, size, c, anchor="mm", a=1.0):
        t = Image.new("RGBA", s.im.size, (0, 0, 0, 0))
        ImageDraw.Draw(t).text((x * SS, y * SS), text, font=font(face, int(size * SS)), fill=tuple(int(v * 255) for v in rgb(c)) + (int(a * 255),), anchor=anchor)
        s.im = Image.alpha_composite(s.im, t)

    def done(s):
        a = np.asarray(s.im, F32) / 255
        return a[..., :3] * a[..., 3:], a[..., 3:]


def channel(g: Laid):
    g.text(588, 27, "CHALE", "jakarta", 19, "#ffffff", "rm", 0.92)
    g.plate(592, 16.5, 622, 37.5, "#e0311f", 0.95, 3)
    g.text(607, 27, "TV", "jakarta", 17, "#ffffff", "mm")


def score(g: Laid, a, b, s, time, ca, cb):
    y0, y1, m = 16, 38, 27
    g.plate(17, y0, 238, y1, "#0d1420", 0.90, 2)
    g.plate(17, y0, 22, y1, ca[0]); g.plate(22, y0, 25, y1, ca[1])
    g.text(48, m, a, "jakarta", 15.5, "#ffffff")
    g.plate(71, y0, 121, y1, "#f4f5f7")
    g.text(96, m, s, "jakarta", 16, "#0d1420")
    g.text(144, m, b, "jakarta", 15.5, "#ffffff")
    g.plate(167, y0, 170, y1, cb[0]); g.plate(170, y0, 175, y1, cb[1])
    g.text(207, m, time, "jakarta", 15, "#ffd83a")


# ---------------------------------------------------------------------- the matches
ONE = ("#f0bd1a", "#c41c1c", "#f0bd1a", "#1a1a1a")
TWO = ("#f1f1ee", "#1c4aa8", "#f1f1ee", "#d8d8d8")
KEEP1, KEEP2 = ("#ea3f8f", "#2a2230", "#ea3f8f", "#e8e8e8"), ("#19b0a0", "#0f2a2c", "#19b0a0", "#e8e8e8")
REF = ("#17181b", "#131316", "#17181b", "#101010")
VEST = ("#ef6a1a", "#2a2d33", "#2a2d33", "#101010")


def film(cam, light, men, props, seed, order, bug, side, night, home, expo, shade=None, check=False, glow=1.0, flashes=0, **kw):
    img, far, X, Y, stand = ground(cam, light, men, seed, order, night, check, shade, glow, home)
    r = np.random.default_rng(seed)
    if flashes:                                                                      # telephones held up in the stand
        ys, xs = np.nonzero(stand > 0.5)
        for i in r.integers(0, len(ys), flashes):
            img[ys[i] - 1:ys[i] + 2, xs[i] - 1:xs[i] + 2] = np.array([2.2, 2.4, 2.8], F32) * r.uniform(0.5, 1.6)
    k = blur(stand, 1.0 * SS)[..., None]
    img = mix(img, blur(img, 1.15 * SS, 1.6 * SS), np.clip(k * 1.3 - 0.15, 0, 1))
    draw(cam, net(cam, img, side), light, img, far, shade)
    for m in men + props:
        draw(cam, m, light, img, far, shade)
    g = Laid()
    score(g, *bug)
    channel(g)
    return air(img, g.done(), expo, **kw)


def crew(seed, x0, x1, side):
    """stewards along the boards with their backs to the game, photographers behind the goal line"""
    r = np.random.default_rng(seed)
    out = [man(x + r.uniform(-1, 1), 39.9, 90 + r.uniform(-25, 25), "stand", VEST, i, 0, r.uniform(1.7, 1.85)) for i, x in enumerate(np.arange(x0, x1, 7.3))]
    out += [man(side * 57.0, y, 90 + side * 90 + r.uniform(-12, 12), "ready", ("#5c6068", "#23252b", "#23252b", "#101010"), i, 4, 1.25) for i, y in enumerate((-12.5, -9.8, 7.4, 9.0, 13.6))]
    return out


def match_1() -> np.ndarray:
    """yellow and red going at the goal on the left, a late sun behind the main stand"""
    cam = Cam((-20, -60, 15.5), (-41.6, 1.3, 0.6), 23)
    light = Light((0.40, 0.50, 0.66), (0.10, 0.15, 0.06), [((-0.52, -0.50, 0.62), (2.3, 2.05, 1.62))])
    shade = lambda x, y: step(-15.6, -15.2, y - 0.03 * x)
    men = [man(-39.4, 0.6, 186, "run1", ONE, 0, 0, number="9"), man(-42.7, 3.3, 330, "turn", TWO, 1, 1, number="4"), man(-41.9, -3.2, 35, "run2", TWO, 2, 0, 1.84, number="5"),
           man(-40.3, 11.6, 205, "run2", TWO, 4, 2, number="2"), man(-37.9, 13.4, 196, "sprint", ONE, 3, 3, 1.74, number="11"), man(-39.2, -8.6, 140, "run1", TWO, 0, 1, 1.76, number="3"),
           man(-35.4, -10.6, 168, "jog", ONE, 1, 4, 1.75, number="7"), man(-33.4, 5.2, 188, "run2", ONE, 2, 0, number="10"), man(-36.3, 1.9, 190, "sprint", TWO, 3, 0, number="6"),
           man(-32.0, 9.6, 200, "run1", TWO, 0, 2, number="8"), man(-29.6, -1.6, 178, "jog", ONE, 4, 1, 1.82, number="8"), man(-36.6, 23.5, 205, "jog", ONE, 1, 0, number="3"),
           man(-34.0, 21.6, 188, "run2", TWO, 2, 1, number="7"), man(-32.2, -8.4, 172, "run1", TWO, 4, 3, number="10"), man(-49.2, 0.9, 2, "ready", KEEP1, 0, 0, 1.88, gloves="#f2f2ee"),
           man(-32.4, -4.6, 176, "run2", REF, 1, 1), man(-40.2, 34.9, 200, "jog", REF, 2, 0)]
    ex = lambda *v: np.array(v, F32)
    props = [ball(-41.0, 0.35, 0.05), corner(-52.5, 34), corner(-52.5, -34)] + crew(3, -54, -8, -1)
    men[0] += []
    flag = men[-1][-6][1]
    props.append([(flag, flag + ex(-0.1, 0, -0.45), 0.012, 0.012, lin("#d8d8d0"), "post"), (flag + ex(-0.1, 0, -0.28), flag + ex(-0.34, 0, -0.42), 0.09, 0.10, lin("#f07a1a"), "cloth")])
    men.append(ball(-41.0, 0.35, 0.05))
    return film(cam, light, men, props, 11, [0, 1, 2, 3, 4, 5], ("ACC", "KSI", "1 - 0", "67:12", ONE, TWO[:2]), -1, False, 0.25, 0.88, shade, sat=1.05)


def match_2() -> np.ndarray:
    """a corner from the far side, under the lights"""
    cam = Cam((21, -60, 15.5), (44.6, 6.6, 1.2), 20)
    light = Light((0.10, 0.12, 0.17), (0.03, 0.05, 0.03), [((sx * 0.66, sy * 0.52, 0.55), (0.80, 0.86, 0.92)) for sx in (-1, 1) for sy in (-1, 1)])
    men = [man(47.4, 3.4, 62, "head", ONE, 0, 0, 1.86, number="9"), man(48.4, 2.3, 74, "jump", TWO, 1, 1, 1.86, number="4"), man(46.4, 1.0, 58, "jump", ONE, 2, 0, 1.84, number="5"),
           man(47.2, -0.3, 60, "head", TWO, 3, 2, number="5"), man(49.0, -2.6, 48, "run2", ONE, 4, 3, number="4"), man(43.4, 5.8, 30, "run1", ONE, 1, 1, number="6"),
           man(44.8, 4.9, 38, "run2", TWO, 0, 0, number="2"), man(43.6, -2.4, 55, "turn", TWO, 2, 4, number="8"), man(41.8, -3.8, 40, "run1", ONE, 3, 0, number="10"),
           man(51.7, 4.1, 100, "stand", TWO, 4, 1, 1.77, number="3"), man(40.2, 3.0, 60, "ready", TWO, 1, 0, 1.75, number="11"), man(38.2, 8.2, 52, "jog", ONE, 0, 2, number="8"),
           man(46.6, 14.6, 78, "run2", TWO, 3, 0, number="7"), man(45.0, 25.4, 60, "walk", ONE, 2, 3, 1.73, number="7"), man(50.9, 1.4, 96, "catch", KEEP2, 0, 0, 1.90, gloves="#f2f2ee"),
           man(51.0, 33.0, 252, "kicked", ONE, 1, 0, 1.75, number="11"), man(40.6, -8.0, 62, "call", REF, 1, 1), man(54.2, 30.2, 232, "stand", REF, 2, 0)]
    a, b = np.array([47.95, 4.35, 3.02], F32), np.array([48.05, 4.75, 3.12], F32)
    props = [[(a, b, 0.13, 0.12, lin("#f4f3ee"), "post")], corner(52.5, 34), corner(52.5, -34)] + crew(8, 8, 54, 1)
    return film(cam, light, men, props, 29, [4, 5, 0, 1, 3, 2], ("CHA", "TEM", "2 - 2", "81:40", ONE, TWO[:2]), 1, True, -0.1, 0.80, check=True, glow=1.5, flashes=26, sat=1.05, bloom=0.16)


# ---------------------------------------------------------------------- the band
def solid(cam: Cam, pts, c, img, far, rim=None):
    """a hard thing's outline (a drum, a box): the hull of its points, one colour, its lit edge along the top; several lots of points: one thing"""
    lots = [cam(np.array(q, F32)) for q in (pts if isinstance(pts[0], list) else [pts])]
    p = np.concatenate(lots)
    x0, y0, x1, y1 = int(max(0, p[:, 0].min() - 2)), int(max(0, p[:, 1].min() - 2)), int(min(cam.w, p[:, 0].max() + 3)), int(min(cam.h, p[:, 1].max() + 3))
    if x1 <= x0 or y1 <= y0:
        return
    im = Image.new("L", (x1 - x0, y1 - y0), 0)
    for q in lots:
        q = sorted(map(tuple, q[:, :2].tolist()))
        ImageDraw.Draw(im).polygon([(x - x0, y - y0) for x, y in _chain(q)[:-1] + _chain(q[::-1])[:-1]], fill=1)
    whole = np.asarray(im) > 0
    d = float(p[:, 2].mean())
    m = whole & (far[y0:y1, x0:x1] > d)
    v = np.zeros(m.shape + (3,), F32) + np.asarray(c, F32)
    if rim is not None:
        e = nd.distance_transform_edt(np.pad(whole, 1))[1:-1, 1:-1]
        g = np.linspace(1, 0.15, m.shape[0], dtype=F32)[:, None]
        v += (np.exp(-e / (0.8 * SS)) * g)[..., None] * np.asarray(rim, F32)
    img[y0:y1, x0:x1][m] = v[m]
    far[y0:y1, x0:x1][m] = d


def _chain(q):
    out = []
    for p in q:
        while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
            out.pop()
        out.append(p)
    return out


def drum(a, b, r, n=20):
    a, b = np.array(a, F32), np.array(b, F32)
    w = unit(b - a)
    e = unit(np.cross(w, (0.3, 0.2, 1) if abs(w[2]) < 0.9 else (1, 0, 0)))
    g = np.cross(w, e)
    return [o + r * (math.cos(t) * e + math.sin(t) * g) for o in (a, b) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]


def crate(x0, x1, y0, y1, z0, z1):
    return [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]


def guitar(x, y, face, z, bass=False):
    """slung in front of him, its neck out to his left: the neck and strap as cones, the flat body as outlines"""
    h = math.radians(face)
    F, S = np.array([math.cos(h), math.sin(h), 0], F32), np.array([-math.sin(h), math.cos(h), 0], F32)
    o = np.array([x, y, z], F32) + F * 0.21 + UP * 1.03 - S * 0.10
    ax = unit(S + UP * (0.34 if bass else 0.26) + F * 0.12)
    out = unit(F - ax * (F @ ax))
    n, L = lin("#1c0d08"), 0.80 if bass else 0.66
    c = lambda a, b, r, t: (o + ax * a + out * 0.03, o + ax * b + out * 0.03, r, t, n, "wood")
    disc = lambda a, r: drum(o + ax * a - out * 0.035, o + ax * a + out * 0.035, r, 28)
    side = np.cross(out, ax)
    waist = [o + ax * a + side * q + out * k for a in (-0.02, 0.10) for q in (-0.098, 0.098) for k in (-0.035, 0.035)]
    return ([c(0.1, L, 0.021, 0.017), c(L, L + 0.13, 0.034, 0.028), (o + ax * -0.05 + UP * 0.10, o + ax * 0.02 + UP * 0.52 - F * 0.12, 0.013, 0.013, n, "wood")],
            [list(disc(-0.10, 0.172)), list(waist), list(disc(0.115, 0.128))])


def rays(a, at, n=6, reach=0.62):
    """a picture drawn out away from a point: what the haze does with a light that something stands in"""
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(F32)
    out = a
    for i in range(n):
        s = 1 - reach / 2 ** (i + 1)
        yy, xx = at[1] + (y - at[1]) * s, at[0] + (x - at[0]) * s
        out = 0.5 * out + 0.5 * np.stack([nd.map_coordinates(out[..., k], (yy, xx), order=1, mode="nearest") for k in range(3)], -1)
    return out


BACK = [(-6.0, 6.8, 6.3, "#ff7a1e", 26, 1.0), (-3.6, 6.8, 6.4, "#ff2f8e", 12, 1.1), (-1.2, 6.8, 6.45, "#ff9a30", -7, 1.2), (1.3, 6.8, 6.45, "#ff2f8e", 6, 1.1), (3.7, 6.8, 6.4, "#ff7a1e", -12, 1.1), (7.0, 6.6, 4.9, "#9a4dff", -52, 0.9),
        (-5.2, 6.4, 1.95, "#ff2f8e", 158, 0.8), (-2.4, 6.4, 1.95, "#ff8a26", 172, 1.0), (2.75, 6.4, 1.95, "#ff8a26", 187, 1.0), (5.6, 6.4, 1.95, "#ff2f8e", 201, 0.8)]


def music() -> np.ndarray:
    """a highlife band at night with the lamps behind it, haze in the air, the front rows' hands up"""
    cam = Cam((0.2, -10.5, 2.35), (0.2, 2.0, 2.78), 46)
    r = np.random.default_rng(17)
    h, w = cam.h // 2, cam.w // 2
    y, x = np.mgrid[0:h, 0:w].astype(F32)
    cloud = noise(h, w, 20, 420, 171, 1.3, 1.6, 8)
    # the glow of the back cloth, magenta below going to orange and violet
    lo, hi = cam((0, 7.5, 1.2))[1] / 2, cam((0, 7.5, 6.6))[1] / 2
    t = np.clip((lo - y) / (lo - hi), -0.3, 1.3)
    side = x / w - 0.5
    bg = lin("#ff5a1c") * (0.42 * np.exp(-((t - 0.10) / 0.34) ** 2) * np.exp(-((side + 0.10) / 0.34) ** 2))[..., None]
    bg = bg + lin("#ff2486") * (0.40 * np.exp(-((t - 0.22) / 0.42) ** 2) * (np.exp(-((side - 0.33) / 0.22) ** 2) + 0.8 * np.exp(-((side + 0.46) / 0.16) ** 2)))[..., None]
    bg = bg + lin("#5a2bd0") * (0.09 + 0.10 * np.clip(t, 0, 1))[..., None]
    bg = bg * np.clip(1 + 0.30 * cloud, 0.2, 2)[..., None]
    at = []
    for lx, ly, lz, c, turn, k in BACK:
        px, py = cam((lx, ly, lz))[:2] / 2
        at.append((px, py))
        dx, dy = x - px, y - py
        d = np.hypot(dx, dy) + 1
        a = np.degrees(np.arctan2(dx, dy))
        off = np.abs((a - turn + 180) % 360 - 180)
        wide = 5.0 if turn < 90 else 8.5
        beam = np.exp(-(off / wide) ** 2) * np.exp(-d / 330) * (0.9 + 0.35 * cloud) * (1 + 0.08 * np.sin(a * 1.7 + lx * 3))
        flare = 0.16 * np.exp(-np.abs(dy) / 1.6) * np.exp(-np.abs(dx) / 70) + 0.10 * np.exp(-np.abs(dx) / 1.4) * np.exp(-np.abs(dy) / 30)
        bg = bg + lin(c) * k * (np.clip(beam, 0, None) * 0.72 + 0.55 * np.exp(-d / 13) + 0.22 * np.exp(-d / 42) + 0.05 * np.exp(-d / 150) + flare)[..., None]
        bg = bg + (mix(lin(c), np.ones(3, F32), 0.75) * 6.5 * k)[None, None] * np.exp(-(d / (4.2 if turn < 90 else 3.8)) ** 4)[..., None]
    for x0, x1, z0, sag, n in ((-7.5, 0.5, 5.6, 0.9, 26), (-0.5, 7.5, 5.5, 1.0, 26), (-7.5, 7.5, 4.6, 1.2, 40)):    # strings of bulbs across the back
        for q in np.linspace(0, 1, n):
            px, py = cam((x0 + (x1 - x0) * q, 7.3, z0 - sag * 4 * q * (1 - q)))[:2] / 2
            box = slice(max(0, int(py) - 12), max(0, int(py) + 13)), slice(max(0, int(px) - 12), max(0, int(px) + 13))
            d = np.hypot(x[box] - px, y[box] - py)
            bg[box] += lin("#ffc070") * (2.6 * np.exp(-(d / 1.5) ** 2) + 0.14 * np.exp(-d / 4))[..., None] * r.uniform(0.6, 1.2)
    up2 = lambda a: np.repeat(np.repeat(a, 2, 0), 2, 1)
    img = blur(up2(bg), 1.2)
    far = np.full((cam.h, cam.w), 1e6, F32)
    # the boards of the stage: the glow lying in them
    D = cam.rays()
    f = (1.2 - cam.p[2]) / np.minimum(D[..., 2], -1e-4)
    fy = cam.p[1] + f * D[..., 1]
    floor = (D[..., 2] < 0) & (fy < 7.4) & (fy > 0)
    pit = (D[..., 2] < 0) & (fy <= 0)
    col = blur(img[int(lo * 2) - 90:int(lo * 2) - 20].mean(0, keepdims=True), 0, 26)
    img = np.where(floor[..., None], col * (0.34 + 0.03 * np.sin(fy * 9))[..., None], img)
    img = np.where(pit[..., None], np.array([0.012, 0.006, 0.014], F32), img)
    far[floor] = f[floor]
    far[pit] = 11.0
    dark = np.array([0.006, 0.005, 0.009], F32)
    warm, pink = lin("#ff8a2c"), lin("#ff3a96")
    light = Light((0.020, 0.012, 0.030), (0.012, 0.008, 0.012), [((-0.62, 0.72, 0.42), warm * 2.6), ((0.66, 0.70, 0.40), pink * 2.4), ((0.05, 0.62, 0.95), warm * 1.5), ((0.1, -0.85, 0.5), np.array([0.030, 0.022, 0.024], F32))])
    box = lambda *b, c=dark, rim=warm * 0.5: solid(cam, crate(*b), c, img, far, rim)
    box(-6.4, -5.4, 5.2, 5.8, 1.2, 2.35); box(4.75, 5.5, 5.2, 5.8, 1.2, 2.2, rim=pink * 0.5)
    box(-0.7, 2.7, 4.5, 6.4, 1.2, 1.72)
    # the drums on their step
    z, dx0 = 1.72, 1.0
    kit = lambda a, b, q, c=dark * 2.2, rim=warm * 0.9: solid(cam, drum(a, b, q), c, img, far, rim)
    seat = dict(lean=8, r=(76, 84, 14), l=(78, 80, 16), ra=(20, 60, 20), la=(20, 60, 20), rh=(0.40, -0.34, 0.92), lh=(0.42, 0.22, 0.42))
    drummer = man(dx0, 5.75, -90, seat, ("#2a1a14", "#15131a", "#15131a", "#101010"), 1, 1, z=z + 0.12, long=True)
    draw(cam, drummer, light, img, far)
    for q, e in ((-0.40, 0.95), (0.42, 0.45)):
        a = np.array([dx0 + (0.34 if q > 0 else -0.22) * -1, 5.33, z + (1.42 if q < 0 else 0.90)], F32)
        draw(cam, [(a, a + np.array([0.12 * np.sign(q), -0.24, 0.20 if q < 0 else -0.04], F32), 0.010, 0.008, lin("#b08a50"), "wood")], light, img, far)
    kit((dx0 - 0.02, 4.75, z + 0.30), (dx0 - 0.02, 5.2, z + 0.30), 0.30)
    kit((dx0 - 0.23, 4.95, z + 0.72), (dx0 - 0.23, 5.05, z + 0.92), 0.165); kit((dx0 + 0.20, 4.95, z + 0.72), (dx0 + 0.20, 5.05, z + 0.92), 0.180)
    kit((dx0 - 0.74, 5.15, z + 0.16), (dx0 - 0.74, 5.15, z + 0.58), 0.215); kit((dx0 + 0.66, 5.15, z + 0.50), (dx0 + 0.66, 5.15, z + 0.64), 0.180)
    legs = [(dx0 - 0.74 + q, dx0 - 0.74 + q * 1.1, 0.3) for q in (-0.21, 0.02, 0.21)] + [(dx0 + 0.66, dx0 + 0.66 + q, 0.5) for q in (-0.2, 0.0, 0.2)]
    draw(cam, [(np.array([a, 5.0, z + t], F32), np.array([b, 5.0, z], F32), 0.012, 0.012, lin("#777777"), "wood") for a, b, t in legs], light, img, far)
    for cx, cy, cz, q, tilt in ((-0.62, 4.95, 1.36, 0.25, 0.10), (0.62, 4.95, 1.30, 0.23, -0.12), (0.98, 5.05, 1.00, 0.18, 0.0), (-1.02, 5.15, 1.12, 0.26, 0.14)):
        o = np.array([dx0 + cx, cy, z + cz], F32)
        nrm = unit((tilt, -0.22, 1))
        solid(cam, drum(o, o + nrm * 0.012, q), lin("#c98a30") * 0.35, img, far, warm * 1.6)
        draw(cam, [(o, np.array([dx0 + cx * 1.02, cy, z], F32), 0.011, 0.013, lin("#777777"), "wood")], light, img, far)
    M0 = far < 60
    # those in front
    P = []
    play = lambda lean, deg, up: dict(lean=lean, r=(8, 10, 9), l=(-4, 14, 9), ra=(0, 0, 0), la=(0, 0, 0), rh=(0.25, -0.13, 0.07), lh=(0.30, deg, up))
    P.append(man(-3.35, 2.0, -74, play(5, 0.44, 0.24), ("#3a1a12", "#17151c", "#17151c", "#101010"), 2, 1, 1.80, z=1.2, long=True) + guitar(-3.35, 2.0, -74, 1.2)[0])
    P.append(man(2.95, 2.5, -104, play(3, 0.52, 0.30), ("#20263a", "#121116", "#121116", "#101010"), 0, 0, 1.86, z=1.2, long=True) + guitar(2.95, 2.5, -104, 1.2, True)[0])
    sing = dict(lean=-5, r=(16, 14, 8), l=(-12, 10, 8), ra=(0, 0, 0), la=(0, 0, 0), rh=(0.19, -0.05, 0.60), lh=(0.16, 0.60, 0.92))
    a = np.array([-0.75, 1.3, 1.2], F32)
    P.append(man(a[0], a[1], -98, sing, ("#2c1712", "#1b1310", "#1b1310", "#120d0a"), 1, 2, 1.78, z=1.2, long=True))
    mouth = a + np.array([-0.02, -0.17, 1.56], F32)
    P[-1].append((mouth + np.array([-0.05, -0.05, -0.10], F32), mouth, 0.016, 0.030, lin("#55555a"), "wood"))
    P[-1] += [(a + np.array([-0.45, -0.25, 0], F32), a + np.array([-0.45, -0.25, 1.42], F32), 0.012, 0.012, lin("#66666a"), "wood")]
    h_ = math.radians(-158)
    F, S = np.array([math.cos(h_), math.sin(h_), 0], F32), np.array([-math.sin(h_), math.cos(h_), 0], F32)
    blow = dict(lean=-7, r=(8, 8, 8), l=(-6, 8, 8), ra=(0, 0, 0), la=(0, 0, 0), rh=(0.31, -0.05, 0.70), lh=(0.27, 0.05, 0.66))
    b = np.array([4.75, 1.9, 1.2], F32)
    lip = b + F * 0.075 + UP * 1.60
    ax = unit(F + UP * 0.26)
    brass, down = lin("#d79a35"), -UP * 0.075
    c = lambda s0, s1, q0, q1, o=0.0: (lip + ax * s0 + down * o, lip + ax * s1 + down * o, q0, q1, brass, "wood")
    P.append(man(b[0], b[1], -158, blow, ("#7a2a18", "#15131a", "#15131a", "#101010"), 3, 0, 1.80, z=1.2, long=True)
             + [c(0, 0.44, 0.010, 0.013), c(0.44, 0.53, 0.018, 0.052), c(0.53, 0.56, 0.056, 0.066), c(0.13, 0.42, 0.011, 0.011, 1.0), c(0.13, 0.135, 0.030, 0.030, 0.5), c(0.42, 0.425, 0.030, 0.030, 0.5), c(0.24, 0.31, 0.030, 0.030, 0.4)])
    for m in P:
        draw(cam, m, light, img, far)
    for a, tint in ((guitar(-3.35, 2.0, -74, 1.2)[1], warm), (guitar(2.95, 2.5, -104, 1.2, True)[1], pink)):
        solid(cam, a, lin("#4a1608") * 0.35, img, far, tint * 0.9)
    for x0, y0 in ((-3.7, 1.55), (3.1, 1.9)):                                          # their microphones
        o = np.array([x0, y0 - 0.25, 1.2], F32)
        draw(cam, [(o, o + UP * 1.45, 0.012, 0.012, lin("#66666a"), "wood"), (o + UP * 1.45, o + np.array([0.28, 0.10, 1.60], F32), 0.010, 0.012, lin("#66666a"), "wood"), (o + np.array([0.28, 0.10, 1.60], F32), o + np.array([0.33, 0.12, 1.62], F32), 0.026, 0.028, lin("#55555a"), "wood")], light, img, far)
    for x0 in (-3.9, -1.5, 2.2, 4.4):
        box(x0, x0 + 0.62, 0.15, 0.6, 1.2, 1.55, rim=warm * 0.35)
    # the haze: the lamps' light with the band standing in it
    M = blur((far > 60).astype(F32), 2)[::2, ::2]
    lit = np.minimum(bg, 3.0) * M[..., None]
    haze = sum(rays(lit, at[i], 5, 0.55) for i in (1, 2, 3, 4, 7, 8)) / 6
    img = img + blur(up2(haze), 3) * 0.085 + blur(up2(np.minimum(bg, 2)), 60) * 0.018
    # the front rows
    crowd = []
    for i in range(30):
        q, y0 = r.uniform(-1, 1), r.uniform(-6.9, -3.3)
        up = r.random()
        pose = dict(POSE["stand"])
        if up > 0.52:
            pose["rh"] = (r.uniform(0.1, 0.35), r.uniform(-0.45, -0.15), r.uniform(0.95, 1.12))
        if up > 0.74:
            pose["lh"] = (r.uniform(0.1, 0.35), r.uniform(0.15, 0.45), r.uniform(0.90, 1.12))
        crowd.append(man(0.2 + q * (cam.p[1] - y0) * -0.47, y0, 90 + r.uniform(-14, 14), pose, ("#1c1a22", "#111114", "#111114", "#0c0c0c"), i, i % 3, r.uniform(1.58, 1.80), long=True, fingers=True))
    near = Light((0.010, 0.006, 0.014), (0.004, 0.003, 0.006), [((-0.45, 0.85, 0.42), warm * 1.3), ((0.5, 0.82, 0.40), pink * 1.3)])
    for m in crowd:
        draw(cam, m, near, img, far)
    img = img + blur(up2(haze), 24) * 0.05
    g = Laid()
    channel(g)
    g.plate(30, 292, 36, 324, "#ffb020")
    g.plate(36, 292, 292, 324, "#b3134f", 0.94)
    g.text(164, 308.5, "HIGHLIFE CLASSICS", "archivo", 19.5, "#ffffff")
    return air(img, g.done(), 0.92, bloom=0.30, soft=0.7, sat=1.0, q=46, lift=0.018)
