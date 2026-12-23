"""A sign painter's box of tools, for the beach bars' painted things (barart.py; Kobina, 22 Dec 2026: the bars "all look
alike and lack character"). Nothing here fills a shape with a flat colour: a coat of paint has a brush's direction, thin and
thick places, an edge that wanders and stands up a little; under it is what was painted before; over it come the sun, scratches,
chips down to rusty tin or grey wood, rain runs and the grime of the bar. The wear is taken from real scans (ambientCG
PaintedMetal004, Metal041B, PaintedWood007A, Concrete034, Planks023A, all CC0, already in the cache).

A picture is a Pic: painted `ss` times larger than it is kept, in fractions of its own final pixels."""
from __future__ import annotations

import math
import zlib
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import fft as sfft
from scipy import ndimage as nd

from .fetch import CACHE

FONTS = CACHE / "fonts"
ACG = CACHE / "textures" / "ambientcg"
F32 = np.float32
FACES = {"slab": "AlfaSlabOne-Regular.ttf", "anton": "Anton-Regular.ttf", "archivo": "ArchivoBlack-Regular.ttf", "bangers": "Bangers-Regular.ttf",
         "bebas": "BebasNeue-Regular.ttf", "caveat": "CaveatBrush-Regular.ttf", "kalam": "Kalam-Bold.ttf", "marker": "PermanentMarker-Regular.ttf",
         "script": ("NotoSerifDisplay-Italic-VariableFont_wdth,wght.ttf", "Black Italic"), "playfair": ("PlayfairDisplay-VariableFont_wght.ttf", "Black"),
         "jakarta": ("PlusJakartaSans-VariableFont_wght.ttf", "ExtraBold"), "grotesk": ("SpaceGrotesk-VariableFont_wght.ttf", "Bold"),
         "thin": ("PlusJakartaSans-VariableFont_wght.ttf", "Regular"), "flow": ("NotoSerifDisplay-Italic-VariableFont_wdth,wght.ttf", "Bold Italic")}


def seed_of(*k) -> int:
    return zlib.crc32(repr(k).encode())


def rgb(c) -> np.ndarray:
    if isinstance(c, str):
        c = c.lstrip("#")
        return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)], F32)
    return np.asarray(c, F32)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def noise(h: int, w: int, lo: float, hi: float, seed: int, beta: float = 1.0, aniso: float = 1.0, ang: float = 0.0) -> np.ndarray:
    """a field with waves of `lo` to `hi` px in it (mean 0, spread 1) that runs on over its own edges; `aniso` times longer
    along `ang` (degrees from the x axis, y down)"""
    f = sfft.rfft2(np.random.default_rng(seed).standard_normal((h, w), dtype=F32), workers=2)
    fy, fx = np.fft.fftfreq(h)[:, None].astype(F32), np.fft.rfftfreq(w)[None, :].astype(F32)
    c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    k = np.hypot((fx * c + fy * s) * aniso, -fx * s + fy * c) + 1e-7
    g = 1 / (1 + (k * lo) ** 4) * (1 - 1 / (1 + (k * hi) ** 4)) * k ** -beta
    g[0, 0] = 0
    n = sfft.irfft2(f * g, s=(h, w), workers=2).astype(F32)
    return (n - n.mean()) / (n.std() + 1e-9)


BANK = 1024
KINDS = {"bristle": (1.7, 12, 0.6, 30), "soft": (6, 60, 1.0, 9), "cloud": (24, 420, 1.2, 1), "rag": (3, 34, 0.9, 1), "grain": (1.4, 6, 0.3, 1), "chalk": (1.6, 9, 0.5, 1.6)}


@lru_cache(None)
def bank(kind: str, ang: int = 0) -> np.ndarray:
    lo, hi, beta, an = KINDS[kind]
    return noise(BANK, BANK, lo, hi, seed_of("bank", kind, ang), beta, an, ang)


def grab(kind: str, h: int, w: int, seed: int, ang: float = 0) -> np.ndarray:
    """a piece of a bank's field, from a place of its own"""
    t = bank(kind, int(round(ang / 15)) * 15 % 180 if KINDS[kind][3] > 1 else 0)
    r = np.random.default_rng(seed)
    ys, xs = (r.integers(BANK) + np.arange(h)) % BANK, (r.integers(BANK) + np.arange(w)) % BANK
    return t[np.ix_(ys, xs)]


@lru_cache(None)
def scan(name: str, kind: str = "Color") -> np.ndarray:
    a = np.asarray(Image.open(ACG / name / f"{name}_1K-JPG_{kind}.jpg").convert("RGB" if kind == "Color" else "L")).astype(F32) / 255
    return a


def lay(a: np.ndarray, h: int, w: int, scale: float, seed: int, turn: int = 0) -> np.ndarray:
    """a scan laid over h x w px, `scale` px of the picture a px of the scan, from a random corner"""
    a = np.rot90(a, turn)
    r = np.random.default_rng(seed)
    y, x = (r.random() * a.shape[0] + np.arange(h) / scale), (r.random() * a.shape[1] + np.arange(w) / scale)
    y0, x0 = np.floor(y).astype(int), np.floor(x).astype(int)
    fy, fx = (y - y0).astype(F32)[:, None], (x - x0).astype(F32)[None, :]
    if a.ndim == 3:
        fy, fx = fy[..., None], fx[..., None]
    g = lambda dy, dx: a[np.ix_((y0 + dy) % a.shape[0], (x0 + dx) % a.shape[1])]
    return mix(mix(g(0, 0), g(0, 1), fx), mix(g(1, 0), g(1, 1), fx), fy)


@lru_cache(256)
def font(name: str, px: int) -> ImageFont.FreeTypeFont:
    f = FACES[name]
    t = ImageFont.truetype(str(FONTS / (f if isinstance(f, str) else f[0])), max(4, px))
    if not isinstance(f, str):
        t.set_variation_by_name(f[1])
    return t


class Pic:
    def __init__(s, name: str, w: int, h: int, ground="#ffffff", ss: int = 3):
        s.name, s.w, s.h, s.ss, s.W, s.H = name, w, h, ss, w * ss, h * ss
        s.rgb = np.empty((s.H, s.W, 3), F32)
        s.rgb[:] = rgb(ground)
        s.t = np.zeros((s.H, s.W), F32)            # how thick the paint lies
        s.a = np.ones((s.H, s.W), F32)             # what there is of it
        s.k = 0
        s.r = np.random.default_rng(seed_of(name))

    def seed(s) -> int:
        s.k += 1
        return seed_of(s.name, s.k)

    # ------------------------------------------------------------------ places
    def yx(s):
        return np.ogrid[0:s.H, 0:s.W]

    @property
    def Y(s):
        return ((np.arange(s.H, dtype=F32) + 0.5) / s.ss)[:, None]

    @property
    def X(s):
        return ((np.arange(s.W, dtype=F32) + 0.5) / s.ss)[None, :]

    def noise(s, lo, hi, beta=1.0, aniso=1.0, ang=0.0):
        return noise(s.H, s.W, lo * s.ss, hi * s.ss, s.seed(), beta, aniso, ang)

    # ------------------------------------------------------------------ shapes, as masks
    def _im(s):
        im = Image.new("L", (s.W, s.H), 0)
        return im, ImageDraw.Draw(im)

    def _m(s, im) -> np.ndarray:
        return np.asarray(im, F32) / 255

    def poly(s, pts):
        im, d = s._im()
        d.polygon([(x * s.ss, y * s.ss) for x, y in pts], fill=255)
        return s._m(im)

    def rect(s, x0, y0, x1, y1, r=0.0):
        im, d = s._im()
        d.rounded_rectangle([x0 * s.ss, y0 * s.ss, x1 * s.ss - 1, y1 * s.ss - 1], r * s.ss, fill=255)
        return s._m(im)

    def oval(s, x, y, rx, ry=None):
        ry = rx if ry is None else ry
        return np.clip((1 - np.hypot((s.X - x) / rx, (s.Y - y) / ry)) * min(rx, ry) * s.ss + 0.5, 0, 1)

    def ring(s, x, y, r, t):
        return np.clip((t / 2 - np.abs(np.hypot(s.X - x, s.Y - y) - r)) * s.ss + 0.5, 0, 1)

    def lines(s, runs, width=1.0):
        """strokes of a loaded brush: each a list of (x, y) or (x, y, width)"""
        im, d = s._im()
        for pts in runs:
            q = [(p[0] * s.ss, p[1] * s.ss, (p[2] if len(p) > 2 else width) * s.ss / 2) for p in pts]
            for a, b in zip(q, q[1:]):
                dx, dy = b[0] - a[0], b[1] - a[1]
                L = math.hypot(dx, dy) or 1
                nx, ny = -dy / L, dx / L
                d.polygon([(a[0] + nx * a[2], a[1] + ny * a[2]), (b[0] + nx * b[2], b[1] + ny * b[2]), (b[0] - nx * b[2], b[1] - ny * b[2]), (a[0] - nx * a[2], a[1] - ny * a[2])], fill=255)
            for x, y, r in q:
                d.ellipse([x - r, y - r, x + r, y + r], fill=255)
        return s._m(im)

    def star(s, x, y, r, n=5, inner=0.42, turn=-90.0):
        a = np.radians(turn) + np.arange(2 * n) * math.pi / n
        R = np.where(np.arange(2 * n) % 2 == 0, r, r * inner)
        return s.poly(list(zip(x + R * np.cos(a), y + R * np.sin(a))))

    # ------------------------------------------------------------------ letters
    def words(s, text, face, size, x, y, anchor="m", track=0.0, squeeze=1.0, skew=0.0, turn=0.0, stroke=0.0, extrude=None, loose=0.0):
        """a line of letters: `x`, `y` the middle (anchor m), the left (l) or the right (r) of it, at half the height of its
        capitals; `loose`: each letter a little up or down, larger or smaller, as a hand sets them"""
        ss, f = s.ss, font(face, round(size * s.ss))
        t = text.replace("₵", "C") if face not in ("slab", "anton", "bangers", "script") else text
        adv, X = [], 0.0
        for i, c in enumerate(t):
            adv.append(X)
            X += (f.getlength(t[i:i + 2]) - f.getlength(t[i + 1:i + 2]) if i + 1 < len(t) else f.getlength(c)) + track * ss
        X -= track * ss
        cap = f.getbbox("H")
        pad = int(size * ss * 0.6 + (stroke + 2) * ss)
        ex = extrude or (0, 0)
        W, H = int(X * squeeze + 2 * pad + abs(ex[0]) * ss), int(f.getmetrics()[0] + f.getmetrics()[1] + 2 * pad + abs(ex[1]) * ss)
        im = Image.new("L", (int(X + 2 * pad), H), 0)
        d = ImageDraw.Draw(im)
        for i, c in enumerate(t):
            dy = s.r.normal() * loose * ss if loose else 0
            d.text((pad + adv[i], pad + dy), c, font=f, fill=255, stroke_width=round(stroke * ss))
            if text[i] == "₵" and c == "C":
                w = f.getlength("C")
                d.line([(pad + adv[i] + w * 0.56, pad + dy + cap[1] - size * ss * 0.12), (pad + adv[i] + w * 0.44, pad + dy + cap[3] + size * ss * 0.12)], fill=255, width=max(2, round(size * ss * 0.075)))
        if squeeze != 1:
            im = im.resize((max(1, round(im.width * squeeze)), im.height), Image.LANCZOS)
        if skew:
            im = im.transform((im.width + int(abs(skew) * im.height), im.height), Image.AFFINE, (1, skew, -max(0, skew) * im.height * 0 - (skew * (pad + cap[3])), 0, 1, 0), Image.BICUBIC)
        cy = pad + (cap[1] + cap[3]) / 2
        cx = {"m": (pad + X / 2) * squeeze, "l": pad * squeeze, "r": (pad + X) * squeeze}[anchor]
        if turn:
            w0, h0 = im.size
            im = im.rotate(turn, Image.BICUBIC, expand=True)
            a = math.radians(turn)
            rx, ry = cx - w0 / 2, cy - h0 / 2
            cx, cy = im.width / 2 + rx * math.cos(a) + ry * math.sin(a), im.height / 2 - rx * math.sin(a) + ry * math.cos(a)
        g = np.asarray(im, F32) / 255
        out = np.zeros((s.H, s.W), F32)
        n = max(1, int(max(abs(ex[0]), abs(ex[1])) * ss)) if extrude else 1
        for k in range(n + 1 if extrude else 1):
            ox, oy = round(x * ss - cx + ex[0] * ss * k / n), round(y * ss - cy + ex[1] * ss * k / n)
            y0, y1, x0, x1 = max(0, oy), min(s.H, oy + g.shape[0]), max(0, ox), min(s.W, ox + g.shape[1])
            if y1 > y0 and x1 > x0:
                np.maximum(out[y0:y1, x0:x1], g[y0 - oy:y1 - oy, x0 - ox:x1 - ox], out=out[y0:y1, x0:x1])
        return out

    def fit(s, text, face, wide, tall, track=0.0):
        """the size at which a line is `wide` px across, or `tall` px high in its capitals if that comes first"""
        f = font(face, 200)
        w = f.getlength(text.replace("₵", "C")) / 200
        c = f.getbbox("H")
        return min((wide - track * (len(text) - 1)) / w, tall / ((c[3] - c[1]) / 200))

    # ------------------------------------------------------------------ paint
    def box(s, m, pad=8):
        ys, xs = np.flatnonzero(m.max(1) > 0.004), np.flatnonzero(m.max(0) > 0.004)
        if not len(ys):
            return None
        p = pad * s.ss
        return slice(max(0, ys[0] - p), min(s.H, ys[-1] + p + 1)), slice(max(0, xs[0] - p), min(s.W, xs[-1] + p + 1))

    def colour(s, c, b, h, w):
        if isinstance(c, np.ndarray) and c.ndim == 3:
            return c[b] if c.shape[:2] == (s.H, s.W) else c
        if isinstance(c, list):                       # (down the mark: [(0..1, colour), ...])
            t, k = np.linspace(0, 1, h), np.stack([rgb(q[1]) for q in c])
            return np.stack([np.interp(t, [q[0] for q in c], k[:, i]) for i in range(3)], -1).astype(F32)[:, None, :]
        return rgb(c)

    def paint(s, m, c, ang=0.0, load=0.94, rag=1.0, thick=1.0, vary=0.05, dry=0.0, rim=0.5, hair=1.0):
        """a coat of enamel through a mask, brushed along `ang`: `load` how much is on the brush (less: what is under shows
        through its hairs), `rag` how far its edge wanders, `dry` its ends broken up by the bristles, `hair` how much of the
        brush is left in it (0: fired enamel, a print)"""
        b = s.box(m)
        if b is None:
            return
        m = m[b]
        h, w = m.shape
        sd = s.seed()
        br, so, cl, ra = (grab(k, h, w, sd + i, ang) for i, k in enumerate(("bristle", "soft", "cloud", "rag")))
        br, so = br * hair, so * hair
        if rag:
            g = nd.gaussian_filter(m, 0.62 * s.ss * rag)
            m = step(0.34, 0.66, g + 0.07 * ra * min(1, rag) + (0.05 + 0.2 * dry) * br * min(1, rag)) * (g > 0.02)
        o = np.clip(load + (0.10 + 0.5 * dry) * br + 0.09 * so + 0.05 * cl - 0.4 * dry, 0, 1) * m
        k = s.colour(c, b, h, w) * (1 + vary * (0.55 * br + 0.6 * so + 0.7 * cl))[..., None]
        k = k * (1 + (vary * 0.30 * cl)[..., None] * np.array([1, 0.15, -1], F32))
        o3 = o[..., None]
        s.rgb[b] = s.rgb[b] * (1 - o3) + k * o3
        if thick:
            edge = m * (1 - nd.gaussian_filter(m, 0.9 * s.ss))
            s.t[b] += thick * (o * (0.6 + 0.16 * br) + rim * edge)

    def glaze(s, m, c, k=1.0):
        """a thin wash: multiplied"""
        o = (np.asarray(m, F32) * k)[..., None]
        s.rgb *= 1 - o + rgb(c) * o

    def lay_over(s, m, c, k=1.0):
        o = (np.asarray(m, F32) * k)[..., None]
        s.rgb = s.rgb * (1 - o) + (c if isinstance(c, np.ndarray) and c.ndim == 3 else rgb(c)) * o

    def lettering(s, text, face, size, x, y, fill, shade=None, line=None, hi=None, ang=0.0, load=0.96, rag=0.55, stroke=0.0, **k):
        """a sign writer's word: its dropped shade first, an outline, the letter, a light stroke along its upper left.
        `stroke`: px the letter itself is thickened by"""
        if shade:
            dx, dy, c = shade
            s.paint(s.words(text, face, size, x, y, extrude=(dx, dy), stroke=stroke + (line[0] if line else 0), **k), c, ang, 0.97, rag)
        if line:
            s.paint(s.words(text, face, size, x, y, stroke=stroke + line[0], **k), line[1], ang, 0.97, rag)
        m = s.words(text, face, size, x, y, stroke=stroke, **k)
        s.paint(m, fill, ang, load, rag)
        if hi:
            d = max(1, round(size * 0.045 * s.ss))
            e = np.clip(m - np.roll(m, (d, d), (0, 1)), 0, 1) * nd.minimum_filter(m, max(1, round(0.5 * s.ss)))
            s.paint(nd.gaussian_filter(e, 0.25 * s.ss), hi, ang, 0.8, 0.3, thick=0.5)
        return m

    def relief(s, k=0.5, soft=0.35, cap=0.28):
        """light on the paint's thickness, from the upper left"""
        t = nd.gaussian_filter(s.t, soft * s.ss) if soft else s.t
        gy, gx = np.gradient(t)
        s.rgb *= (1 + np.clip((gx * 0.6 + gy * 0.8) * k, -cap, cap))[..., None]
        s.t[:] = 0

    # ------------------------------------------------------------------ what the years do
    def fade(s, k=0.3, top=True):
        """the sun: reds and dark tones go first, more at the top"""
        c = np.clip(k * (1 + 0.35 * s.noise(60, 900)) * ((1.25 - 0.5 * s.Y / s.h) if top else 1), 0, 1)[..., None]
        l = (s.rgb @ np.array([0.3, 0.59, 0.11], F32))[..., None]
        s.rgb = mix(s.rgb, l * 0.75 + 0.2, c * 0.55) * (1 + 0.04 * c)

    def grime(s, foot=0.35, all_=0.10, c="#4a3a28"):
        """dirt: thrown up from the foot, settled over all of it in patches, run down by the rain"""
        n, r = s.noise(3, 160), s.noise(2.5, 40, 0.8, 26, 90)
        up = np.clip(1 - (s.h - s.Y) / (0.34 * s.h), 0, 1) ** 1.7
        m = np.clip(foot * up * (0.75 + 0.4 * n) + all_ * np.clip(0.5 + 0.7 * n, 0, 2) + 0.5 * all_ * np.clip(r - 0.6, 0, 2), 0, 0.85)
        s.glaze(m, c)

    def scratch(s, n=14, k=0.5, light="#e9e4d6", long=0.25):
        runs = []
        for _ in range(n):
            x, y, a, L = s.r.random() * s.w, s.r.random() * s.h, s.r.random() * 6.283, s.r.random() ** 2 * long * s.w + 4
            b = s.r.normal() * 0.3
            runs.append([(x + L * t * math.cos(a + b * t), y + L * t * math.sin(a + b * t), 0.25 + 0.5 * s.r.random() * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)])
        m = s.lines(runs) * np.clip(0.6 + 0.6 * grab("grain", s.H, s.W, s.seed()), 0, 1)
        s.lay_over(m, light, k)

    def rough_edge(s, m, amp=1.0, lo=4, hi=60):
        """how far inside a mask each place is (final px, minus outside), its line made uneven"""
        d = (nd.distance_transform_edt(m > 0.5) - nd.distance_transform_edt(m <= 0.5)).astype(F32) / s.ss
        return d + amp * s.noise(lo, hi, 0.9)

    def rust(s, scale=1.0):
        """rusted sheet, from a scan: its brown parts"""
        a = lay(scan("PaintedMetal006"), s.H, s.W, s.ss * 0.55 * scale, s.seed())
        n = s.noise(1.5, 30, 0.7)
        base = mix(rgb("#4a2413"), rgb("#8a4720"), step(-1.2, 1.4, n)[..., None])
        brown = (a[..., 0] > a[..., 1] * 1.25)[..., None]
        return np.where(brown, a * 1.05, base * (0.8 + 0.4 * a[..., 1:2] / 0.5)).astype(F32)

    def chip(s, chips, under, lip="#f3efe4", bleed=0.0, dark=0.35):
        """paint gone where `chips` is 1: `under` shows, the coat's broken edge caught by the light, rust run down from it"""
        c = np.clip(chips, 0, 1)
        near = nd.gaussian_filter(c, 0.55 * s.ss)
        ring = np.clip(near * 2.2, 0, 1) * (1 - c)
        s.lay_over(ring, lip, 0.55)
        if bleed:
            keep = 1 - 1 / (22.0 * s.ss)
            run, acc = np.empty_like(c), np.zeros(s.W, F32)
            big = step(0.42, 0.85, nd.gaussian_filter(c, 1.1 * s.ss))
            for y in range(s.H):
                acc = np.maximum(acc * keep, big[y])
                run[y] = acc
            st = np.clip(0.55 + 0.6 * s.noise(1.2, 16, 0.6, 30, 90), 0, 1.5)
            m = np.clip(nd.gaussian_filter1d(run, 0.8 * s.ss, axis=1) * st * bleed, 0, 0.85) * (1 - c)
            s.glaze(m, "#a8622a")
            s.lay_over(m, "#7c4119", 0.32)
        s.lay_over(c, under if isinstance(under, np.ndarray) else rgb(under))
        # (its upper left edge throws a shadow into the hole)
        sh = np.clip(np.roll(1 - c, (max(1, s.ss // 2), max(1, s.ss // 2)), (0, 1)) * c, 0, 1)
        s.lay_over(sh, "#140c07", dark)

    def screw(s, x, y, r=3.0):
        """a screw through the sheet: its head, its slot, its rust"""
        s.glaze(np.clip(1.6 - np.hypot(s.X - x, s.Y - y) / (r * 1.6), 0, 1), "#7a5030", 0.7)
        m = s.oval(x, y, r)
        d = np.clip(((s.X - x) * -0.5 + (s.Y - y) * -0.75) / r, -1, 1)
        head = rgb("#8c8378") * (0.75 + 0.45 * d)[..., None] * (0.9 + 0.12 * grab("rag", s.H, s.W, s.seed()))[..., None]
        s.lay_over(m, mix(head, rgb("#7b4522"), np.clip(0.35 + 0.35 * grab("rag", s.H, s.W, s.seed()), 0, 1)[..., None]))
        a = s.r.random() * 3.1
        s.lay_over(s.lines([[(x - math.cos(a) * r * 0.8, y - math.sin(a) * r * 0.8), (x + math.cos(a) * r * 0.8, y + math.sin(a) * r * 0.8)]], 0.8), "#1d130c", 0.85)
        s.lay_over(np.clip(m - np.roll(m, (-s.ss, -s.ss), (0, 1)), 0, 1), "#17100a", 0.6)

    # ------------------------------------------------------------------ painted from life: strokes laid one by one
    def strokes(s, ref, ang, passes, jit=0.03, where=None):
        """`ref` (the scene as light and colour) painted over with a brush: passes of (width, length, apart, coat 0..1,
        only where it is off by), each stroke one colour taken from the scene, turned along `ang` (degrees, a field)"""
        for wide, long, apart, coat, off in passes:
            st = apart * s.ss
            gy, gx = np.meshgrid(np.arange(st / 2, s.H, st), np.arange(st / 2, s.W, st), indexing="ij")
            q = np.stack([gy.ravel(), gx.ravel()], 1) + s.r.uniform(-0.55, 0.55, (gy.size, 2)) * st
            q = q[s.r.permutation(len(q))]
            iy, ix = np.clip(q[:, 0], 0, s.H - 1).astype(int), np.clip(q[:, 1], 0, s.W - 1).astype(int)
            keep = np.ones(len(q), bool)
            soft = nd.gaussian_filter(ref, (wide * s.ss * 0.22, wide * s.ss * 0.22, 0))
            if off:
                keep = np.abs(s.rgb - soft).max(-1)[iy, ix] > off
            if where is not None:
                keep &= where[iy, ix] > s.r.random(len(q))
            iy, ix = iy[keep], ix[keep]
            n = len(iy)
            cols = np.clip(soft[iy, ix] * (1 + s.r.normal(0, jit, (n, 1))) + s.r.normal(0, jit * 0.35, (n, 3)), 0, 1).astype(F32)
            an = ang[iy, ix] + s.r.normal(0, 7, n)
            L, kind, wd = long * s.ss * s.r.uniform(0.7, 1.35, n), s.r.integers(0, 10, n), wide * s.ss * s.r.uniform(0.75, 1.2, n)
            for j in range(n):
                a, t = stamp(int(kind[j]), int(L[j] / 5) * 5 + 5, int(wd[j] / 2) * 2 + 2, int(round(an[j] / 10)) * 10 % 360)
                h, w = a.shape
                y0, x0 = iy[j] - h // 2, ix[j] - w // 2
                ya, xa, yb, xb = max(0, y0), max(0, x0), min(s.H, y0 + h), min(s.W, x0 + w)
                if yb <= ya or xb <= xa:
                    continue
                k = a[ya - y0:yb - y0, xa - x0:xb - x0] * coat
                r = s.rgb[ya:yb, xa:xb]
                r += (cols[j] - r) * k[..., None]
                v = s.t[ya:yb, xa:xb]
                v += (t[ya - y0:yb - y0, xa - x0:xb - x0] - v) * k

    # ------------------------------------------------------------------ and done
    def cut(s, m):
        s.a = np.minimum(s.a, m)

    def done(s) -> np.ndarray:
        """its own size, eight bits, cut hard: what is cut away carries the colour beside it"""
        q = lambda a: a.reshape(s.h, s.ss, s.w, s.ss, -1).mean((1, 3))
        a = q(s.a[..., None])[..., 0] >= 0.5
        w = s.a[..., None]
        c = q(np.clip(s.rgb, 0, 1) * w) / np.maximum(q(w), 1e-4)
        if not a.all():
            i = nd.distance_transform_edt(~a, return_distances=False, return_indices=True)
            c = c[i[0], i[1]]
        return np.dstack([np.clip(c * 255 + 0.5, 0, 255).astype(np.uint8), a.astype(np.uint8) * 255])


@lru_cache(None)
def _stroke(kind: int) -> tuple[Image.Image, Image.Image]:
    """one stroke of a flat brush, 160 x 40: how much paint it leaves, how thick"""
    r = np.random.default_rng(100 + kind)
    h, w = 40, 160
    b = nd.gaussian_filter(r.standard_normal((h, w)), (0.8, 26))
    b = b / b.std()
    x, v = np.linspace(0, 1, w)[None, :], np.linspace(-1, 1, h)[:, None]
    e = nd.gaussian_filter1d(r.standard_normal(h), 1.6)[:, None]
    e = e / np.abs(e).max()
    a = step(0, 0.10, x + 0.03 * e) * (1 - step(0.70 + 0.16 * e, 0.98 + 0.02 * e, x)) * (1 - step(0.72, 1.0, np.abs(v) + 0.10 * b))
    a = a * np.clip(0.92 - 0.35 * x + 0.24 * b, 0, 1)
    t = 0.55 + 0.35 * b + 0.5 * step(0.55, 0.85, np.abs(v)) * (1 - step(0.85, 1.0, np.abs(v)))
    f = lambda q: Image.fromarray((np.clip(q, 0, 1) * 255).astype(np.uint8))
    return f(a), f(t * 0.6)


@lru_cache(20000)
def stamp(kind: int, L: int, W: int, ang: int) -> tuple[np.ndarray, np.ndarray]:
    a, t = _stroke(kind)
    g = lambda q: np.asarray(q.resize((max(3, L), max(2, W)), Image.BILINEAR).rotate(-ang, Image.BILINEAR, expand=True), F32) / 255
    return g(a), g(t)
