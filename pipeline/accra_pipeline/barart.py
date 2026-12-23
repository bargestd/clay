"""The beach bars' art: posters, chalk menus, enamel and tin signs, wax prints, kente, cement tiles, mosaics, murals, canoe
boards, sponsors' boards, surfboards, a flag, stickers, the bars' name boards, what their televisions show (Kobina, 22 Dec 2026: the bars "all look alike and lack character").

-> cache/barkit/art0.png .. art8.png: nine sheets of 1024 x 1024, sRGB, alpha 0 or 255 (what is cut away carries the colour
   beside it, so the mips do not go dark)
-> cache/barkit/art.json: {name: {sheet, px: [x0, y0, x1, y1], w, h: metres, tiles: it repeats on itself both ways}}
-> cache/barkit/art_proof.jpg

Usage: uv run --with pillow --with scipy python -m accra_pipeline.barart [names or art0 .. art8: only these again]
The names, the emblem and the prints are the city's own (cache/ads/art, cache/trade/bottles, read only); no real brand is in it."""
from __future__ import annotations

import json
import math
import sys
import time

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree

from . import bartv
from .barpaint import F32, Pic, font, grab, lay, mix, noise, rgb, scan, seed_of, step
from .fetch import CACHE

OUT = CACHE / "barkit"
ART = CACHE / "ads" / "art"
BOTTLES = CACHE / "trade" / "bottles"
SHEET = 1024

# name: sheet, x, y, w, h, metres across, repeats
PLACE: dict[str, tuple] = {}
DRAW: dict = {}


def picture(name, sheet, x, y, w, h, metres, tiles=False):
    def keep(f):
        PLACE[name], DRAW[name] = (sheet, x, y, w, h, metres, tiles), f
        return f
    return keep


def art(name: str, box=None) -> Image.Image:
    im = Image.open(ART / name).convert("RGB")
    return im.crop([round(q) for q in box]) if box else im


def label(name: str) -> np.ndarray:
    """a bottle's label as the drinks have it now (another session's files: read, never written; read again if caught half written)"""
    for _ in range(6):
        try:
            e = json.loads((BOTTLES / "labels.json").read_text())[name]
            im = Image.open(BOTTLES / f"layer{e['layer']}_albedo.png").convert("RGBA")
            u, v, w, h = [round(q * im.width) for q in e["uv"]]
            return np.asarray(im.crop((u, v, u + w, v + h))).astype(F32) / 255
        except (OSError, ValueError, KeyError):
            time.sleep(1.5)
    raise SystemExit(f"cannot read the label {name}")


def logo(m: np.ndarray) -> np.ndarray:
    """a word cut out of a label, made four times larger with a clean edge"""
    q = nd.zoom(m, 4, order=3)
    return step(0.36, 0.64, nd.gaussian_filter(q, 1.6)).astype(F32)


def stamp_at(p: Pic, m: np.ndarray, x, y, w, turn=0.0) -> np.ndarray:
    """a mask laid on the picture, `w` px across, its middle at x, y"""
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
    W = round(w * p.ss)
    im = im.resize((W, round(m.shape[0] * W / m.shape[1])), Image.LANCZOS)
    if turn:
        im = im.rotate(turn, Image.BICUBIC, expand=True)
    out = Image.new("L", (p.W, p.H), 0)
    out.paste(im, (round(x * p.ss - im.width / 2), round(y * p.ss - im.height / 2)))
    return np.asarray(out, F32) / 255


def lay_photo(p: Pic, im: Image.Image, x0, y0, x1, y1, m=None, k=1.0):
    """a photograph printed on the picture"""
    ss = p.ss
    a = np.asarray(im.resize((round((x1 - x0) * ss), round((y1 - y0) * ss)), Image.LANCZOS), F32) / 255
    X0, Y0 = round(x0 * ss), round(y0 * ss)
    ya, xa, yb, xb = max(0, Y0), max(0, X0), min(p.H, Y0 + a.shape[0]), min(p.W, X0 + a.shape[1])
    a = a[ya - Y0:yb - Y0, xa - X0:xb - X0]
    o = k if m is None else (m[ya:yb, xa:xb] * k)[..., None]
    p.rgb[ya:yb, xa:xb] = mix(p.rgb[ya:yb, xa:xb], a, o)


# ---------------------------------------------------------------------- paper on a wall
PAPER = "#efeadc"


def sunk(p: Pic, f: float, top=0.45):
    """a print that has hung in the sun: its yellow and its red go first, its black last"""
    d = -np.log(np.clip(p.rgb, 0.018, 1))
    k = d.min(-1, keepdims=True)
    q = np.clip(f * (1 + 0.28 * p.noise(50, 700)) * (1 + top * (0.5 - p.Y / p.h)), 0, 1)[..., None]
    p.rgb = np.exp(-(k * (1 - 0.30 * q) + (d - k) * (1 - q * np.array([0.42, 0.80, 0.92], F32))))


def corner_of(p: Pic, c: str):
    return (0 if c[1] == "l" else p.w), (0 if c[0] == "t" else p.h)


def paper(p: Pic, fade=0.28, xs=(), ys=(), torn=(), tapes=(), ripple=1.0, tide=0.0, scuff=1.0, foot=0.16):
    """what a poster goes through: the sun, folds, wet paste under it, torn and rubbed corners, tape, a leak from the roof"""
    sunk(p, fade)
    n1, n2 = p.noise(3, 34, 0.9), p.noise(1.3, 7, 0.5)
    lit = np.ones((p.H, p.W), F32)
    # paste dried under it: ridges running up and across, caught by the light
    r = np.abs(p.noise(16, 190, 1.25, 2.2, 74))
    hgt = np.exp(-(r / 0.10) ** 2) * np.clip(0.5 + 0.8 * p.noise(40, 300), 0, 2) * 1.5 * p.ss + p.noise(30, 260, 1.6) * 2.4 * p.ss
    gy, gx = np.gradient(nd.gaussian_filter(hgt, 0.7 * p.ss))
    lit += np.clip((gx * 0.55 + gy * 0.8) * 0.26 * ripple, -0.13, 0.15)
    # the folds
    broke = np.zeros_like(lit)
    for q, at, ver in [(p.X, a, 1) for a in xs] + [(p.Y, a, 0) for a in ys]:
        d = q - at + 0.5 * p.noise(24, 240)
        side = 1 if p.r.random() < 0.5 else -1
        lit += side * 0.055 * np.sign(d) * np.exp(-np.abs(d) / 34) + 0.10 * np.exp(-((d + 0.9) / 0.8) ** 2) - 0.13 * np.exp(-((d - 0.7) / 0.9) ** 2)
        broke = np.maximum(broke, step(0.2, -0.5, np.abs(d) - 0.35 - 0.45 * n2 - 0.35 * n1) * step(-0.1, 1.1, p.noise(12, 130)))
    # the ink rubbed off along the edge, more at the corners
    inside = np.minimum(np.minimum(p.X, p.w - p.X), np.minimum(p.Y, p.h - p.Y))
    rub = step(0.5, -0.5, inside - 0.7 - 0.9 * n1 * (n1 > 0) - 0.5 * n2)
    for c in ("tl", "tr", "bl", "br"):
        x, y = corner_of(p, c)
        rad = scuff * p.r.uniform(5, 15)
        d = np.abs(p.X - x) + np.abs(p.Y - y) + 2.6 * n1 + 1.4 * n2
        rub = np.maximum(rub, step(rad + 1.5, rad - 1.5, d))
        lit += 0.09 * np.exp(-((d - rad * 1.9) / 1.0) ** 2) - 0.10 * np.exp(-((d - rad * 1.9 - 1.6) / 1.2) ** 2)      # (a dog's ear, pressed flat again)
    white = rgb(PAPER) * (1 + 0.025 * n2)[..., None]
    p.rgb = mix(p.rgb, white, (np.clip(broke * 0.8 + rub * 0.92, 0, 1))[..., None])
    p.rgb *= lit[..., None]
    p.scratch(9, 0.35, PAPER, 0.16)
    if tide:                                          # a leak: a brown line where the water stopped
        t = p.noise(46, 520, 1.6) + 1.3 * (0.42 - p.Y / p.h)
        p.glaze(np.clip(0.75 * np.exp(-((t - 0.9) / 0.035) ** 2) + 0.22 * step(0.86, 1.1, t), 0, 1) * tide, "#b48a50")
    p.grime(foot, 0.032, "#5d4c36")
    for c, a, b in torn:                              # a corner gone: the paper's own white along the tear
        x, y = corner_of(p, c)
        sx, sy = (1 if x == 0 else -1), (1 if y == 0 else -1)
        L = math.hypot(a, b)
        d = ((p.X - x) * sx / a + (p.Y - y) * sy / b - 1) * a * b / L + 2.4 * p.noise(8, 80, 1.2) + 0.7 * n2 + 0.8 * n1
        wide = 3.4 + 1.7 * p.noise(5, 50)
        p.lay_over(step(wide + 0.4, wide - 0.4, d), rgb("#f5f1e6") * (0.90 + 0.05 * n2 + 0.06 * step(0, 4, d))[..., None])
        p.lay_over(np.exp(-((d - wide - 0.6) / 0.7) ** 2), "#3a2f22", 0.35)
        p.cut(step(-0.35, 0.35, d))
    for x, y, turn in tapes:
        tape(p, x, y, turn)
    return p


def tape(p: Pic, x, y, turn, L=50, W=17, c="#d2b676", k=0.52):
    """a strip of old clear tape: yellowed, its ends cut by the teeth, air under it"""
    a = math.radians(turn)
    u, v = (p.X - x) * math.cos(a) + (p.Y - y) * math.sin(a), -(p.X - x) * math.sin(a) + (p.Y - y) * math.cos(a)
    teeth = 1.3 * np.abs(((v / 2.6) % 1) * 2 - 1)
    m = step(-0.3, 0.3, L / 2 - np.abs(u) - teeth) * step(-0.3, 0.3, W / 2 - np.abs(v))
    p.glaze(np.clip(nd.gaussian_filter(np.roll(m, (p.ss, p.ss), (0, 1)), 1.2 * p.ss) - m, 0, 1), "#33291c", 0.42)
    air = step(0.5, 1.3, p.noise(3, 28, 0.9))
    p.lay_over(m * (1 - 0.35 * air), c, k)
    p.lay_over(m * np.exp(-((W / 2 - np.abs(v)) / 0.7) ** 2), "#f3e6bd", 0.4)
    p.lay_over(m * np.exp(-(np.sin(u * 0.55 + 2.2 * p.noise(20, 90)) / 0.12) ** 2), "#fff6d8", 0.16)


def hand(p: Pic, text, face, size, x, y, c, turn=0.0, k=0.93, **kw):
    """felt pen on paper: even, a little transparent, darker where it stopped"""
    m = nd.gaussian_filter(p.words(text, face, size, x, y, turn=turn, loose=0.35, **kw), 0.25 * p.ss)
    p.glaze(m * np.clip(k + 0.07 * p.noise(2, 14), 0, 1), c)


def on_white(p: Pic, name, box, y0, y1, side=0, soft=16):
    """a hand painted bill on white paper: its own white runs on into the sheet's"""
    im = art(name, box)
    a = np.asarray(im, F32) / 255
    e = np.concatenate([a[:14].reshape(-1, 3), a[-14:].reshape(-1, 3)])
    p.rgb[:] = np.median(e, 0)
    m = np.clip(np.minimum(p.Y - y0, y1 - p.Y) / soft, 0, 1) * np.ones((1, p.W), F32)
    lay_photo(p, im, side, y0, p.w - side, y1, step(0, 1, m))
    p.rgb *= rgb("#f6f1e6")


PX, PY = (3, 344, 685), (3, 515)


@picture("poster-happybrother", 0, PX[0], PY[0], 335, 505, 0.6)
def _():
    p = Pic("poster-happybrother", 335, 505, PAPER)
    lay_photo(p, art("bbv_happybrother.jpeg", (16, 6, 848, 1146)), 5, 5, 330, 463)
    hand(p, "TOT  ₵10", "marker", 27, 92, 483, "#1c2350", 1.0)
    hand(p, "see Auntie Esi!", "caveat", 25, 236, 484, "#a3161c", -1.2)
    return paper(p, 0.24, xs=(168,), ys=(170, 338), tapes=((14, 13, -42), (322, 12, 44)), tide=0.5)


@picture("poster-runners", 0, PX[1], PY[0], 335, 505, 0.6)
def _():
    p = Pic("poster-runners", 335, 505, PAPER)
    on_white(p, "poster_midnightrunners.jpeg", (10, 8, 854, 1144), 24, 477, 4)
    return paper(p, 0.40, ys=(253,), torn=(("br", 74, 58),), ripple=1.25, tide=0.9, scuff=1.2)


@picture("poster-fire", 0, PX[2], PY[0], 335, 505, 0.6)
def _():
    p = Pic("poster-fire", 335, 505, PAPER)
    lay_photo(p, art("poster_midnightfire.jpeg", (0, 170, 756, 1318)), 5, 5, 330, 500)
    return paper(p, 0.34, xs=(168,), ys=(253,), ripple=1.1, scuff=1.5)


@picture("poster-rocktop", 0, PX[0], PY[1], 335, 505, 0.6)
def _():
    p = Pic("poster-rocktop", 335, 505, PAPER)
    on_white(p, "poster_rocktop.jpeg", (0, 10, 864, 1146), 26, 474, 3)
    return paper(p, 0.20, xs=(112, 223), tapes=((168, 7, 2), (322, 494, -40), (12, 492, 38)), ripple=0.8, scuff=0.8)


@picture("poster-meetme", 0, PX[1], PY[1], 335, 505, 0.6)
def _():
    p = Pic("poster-meetme", 335, 505, PAPER)
    on_white(p, "poster_meetme.jpeg", (10, 8, 825, 1072), 18, 462, 4)
    hand(p, "BAR OPEN", "marker", 20, 88, 483, "#22222a", 1.5)
    hand(p, "bring your people", "caveat", 21, 228, 484, "#22222a", 1.5)
    return paper(p, 0.30, xs=(168,), ys=(253,), ripple=1.0, scuff=1.1, tide=0.35)


@picture("poster-nights", 0, PX[2], PY[1], 335, 505, 0.6)
def _():
    p = Pic("poster-nights", 335, 505, PAPER)
    lay_photo(p, art("poster_sevennights.jpeg", (14, 0, 850, 1152)), 6, 14, 329, 490)
    return paper(p, 0.46, ys=(168, 336), torn=(("tl", 62, 88), ), ripple=1.35, tide=0.7, scuff=1.3)


# ---------------------------------------------------------------------- chalk
CHALK = {"w": "#ece9df", "y": "#efd66e", "p": "#ee9cab", "b": "#9accec", "g": "#a8dba0", "o": "#f2ab6e"}


def slate(name, w, h, board, frame=None, rail=13) -> Pic:
    """a blackboard: ply painted black by hand, wiped a hundred times, in a frame of its own"""
    p = Pic(name, w, h, "#4a3a2a")
    p.rgb[:] = lay(scan("Planks023A"), p.H, p.W, 0.9, p.seed()) * 0.8
    p.paint(p.rect(-9, -9, w + 9, h + 9), board, 4, 0.99, 0, vary=0.10)
    p.paint(p.rect(-9, -9, w + 9, h + 9), rgb(board) * 1.25, 88, 0.30, 0, vary=0.16, dry=0.12)
    p.relief(0.10)
    r = p.r
    for _ in range(15):                               # the cloth: sweeps of old chalk left in arcs
        R, cx, cy = r.uniform(60, 260), r.uniform(-0.2, 1.2) * w, r.uniform(-0.2, 1.4) * h
        wide, a0, da = r.uniform(12, 34), r.uniform(0, 6.283), r.uniform(0.5, 1.5)
        dx, dy = p.X - cx, p.Y - cy
        rr = np.hypot(dx, dy)
        th = np.abs((np.arctan2(dy, dx) - a0 + math.pi) % (2 * math.pi) - math.pi)
        lines = np.interp(((rr - R) / wide + 0.5).ravel(), np.linspace(0, 1, 64), np.clip(nd.gaussian_filter1d(r.standard_normal(64), 0.8) * 0.7 + 0.45, 0, 1.4)).reshape(rr.shape)
        band = step(0.5, 0.36, np.abs(rr - R) / wide) * step(da, da * 0.3, th)
        p.lay_over(band * lines * 0.85, "#c9c8c0", r.uniform(0.07, 0.19))
    p.lay_over(np.clip(0.055 + 0.05 * p.noise(20, 260), 0, 0.2), "#c6c5bd")
    p.frame, p.rail = frame, rail
    return p


def chalk(p: Pic, m, c="w", k=1.0, rub=0.0):
    """chalk drawn over the board's tooth: broken, dusty, never an even line"""
    b = p.box(m, 14)
    if b is None:
        return
    m = m[b]
    h, w = m.shape
    g, f, so = grab("chalk", h, w, p.seed(), 45), grab("grain", h, w, p.seed()), grab("cloud", h, w, p.seed())
    q = nd.gaussian_filter(m, 0.32 * p.ss)
    o = step(0.24, 0.92, q * (1.04 + 0.12 * so) + 0.21 * g + 0.16 * f) * (q > 0.05)
    o = np.clip(o * 0.95 * k + nd.gaussian_filter(m, 2.0 * p.ss) * 0.09, 0, 1)
    if rub:                                           # a sleeve went over it
        s = nd.uniform_filter1d(m, int(15 * p.ss), axis=1, origin=-int(6 * p.ss))
        o = np.maximum(o, s * 0.30 * rub * np.clip(0.5 + 0.8 * so, 0, 1))
    p.rgb[b] = mix(p.rgb[b], rgb(CHALK.get(c, c)), o[..., None])


def ghost(p: Pic, text, face, size, x, y, k=0.10, turn=0.0):
    """last week's line, half rubbed out"""
    m = p.words(text, face, size, x, y, turn=turn, loose=0.5)
    s = nd.uniform_filter1d(nd.gaussian_filter(m, 0.9 * p.ss), int(9 * p.ss), axis=1)
    p.lay_over(np.clip((s * 1.2 + 0.4 * m) * np.clip(0.6 + 0.7 * p.noise(14, 120), 0, 1.4), 0, 1), "#d8d6cc", k)


def underline(p: Pic, x0, x1, y, c="w", twice=False, w=2.2):
    r = p.r
    for k in range(2 if twice else 1):
        t = np.linspace(0, 1, 14)
        chalk(p, p.lines([[(x0 + (x1 - x0) * a + k * 5, y + k * 5 + 1.3 * math.sin(3 * a + r.random()) + r.normal() * 0.3, w * (0.75 + 0.5 * math.sin(math.pi * a))) for a in t]]), c)


def item(p: Pic, x0, x1, y, what, price, size, c="w", c2="y", face="kalam", rub=0.0):
    """a line of the menu: the thing, dots, its price"""
    t = p.r.normal() * 0.35
    chalk(p, p.words(what, face, size, x0, y, "l", turn=t, loose=0.45), c, rub=rub)
    f = font(face, round(size * p.ss))
    a, b = x0 + f.getlength(what) / p.ss + 7, x1 - f.getlength(price.replace("₵", "C")) / p.ss - 7
    if b > a + 4:
        chalk(p, p.lines([[(q, y + size * 0.24 + p.r.normal() * 0.4), (q + 1.0, y + size * 0.24)] for q in np.arange(a, b, 6.5)], 1.6), "w", 0.6)
    chalk(p, p.words(price, face, size * 1.04, x1, y, "r", turn=t, loose=0.45), c2)


def framed(p: Pic) -> Pic:
    """the frame round it, the chalk dust that has settled on it"""
    if p.frame:
        d = np.minimum(np.minimum(p.X, p.w - p.X), np.minimum(p.Y, p.h - p.Y)) * np.ones((p.H, p.W), F32)
        ver = np.minimum(p.X, p.w - p.X) < np.minimum(p.Y, p.h - p.Y)
        sc = scan("Planks023A")
        a, b = lay(sc, p.H, p.W, 0.8, p.seed()), lay(sc, p.H, p.W, 0.8, p.seed(), 1)
        wood = np.where(ver[..., None], b, a)
        wood = wood / wood.mean((0, 1)) * rgb(p.frame[0])
        m = step(0.3, -0.3, d - p.rail)
        p.glaze(np.exp(-np.clip(d - p.rail, 0, None) / 2.2) * (1 - m), "#000000", 0.55)
        p.lay_over(m, wood)
        if p.frame[1]:                                # painted once, rubbed since
            c = np.clip(0.80 + 0.35 * np.where(ver, p.noise(1.5, 30, 0.7, 20, 90), p.noise(1.5, 30, 0.7, 20, 0)) + 0.2 * p.noise(12, 90), 0, 1)
            p.lay_over(m * step(0.45, 0.62, c) * step(0, 2.4, d + 1.2 * p.noise(3, 30)), rgb(p.frame[1]) * (0.92 + 0.10 * c)[..., None], 0.95)
        top = (p.Y < p.rail) | (p.X < p.rail)
        p.rgb *= (1 + m * np.where(top, 0.10, -0.08) * np.exp(-((d - 1.6) / 1.5) ** 2) - 0.30 * m * np.exp(-((d - p.rail) / 0.9) ** 2))[..., None]
        mitre = np.abs(np.minimum(p.X, p.w - p.X) - np.minimum(p.Y, p.h - p.Y)) < 0.45
        p.lay_over(mitre * m, "#120b06", 0.7)
        low = m * (p.Y > p.h - p.rail) * np.clip(0.55 + 0.6 * p.noise(3, 60), 0, 1)
        p.lay_over(low, "#cfcdc4", 0.38)
        p.lay_over(m * np.clip(p.noise(2, 26, 0.7) - 0.9, 0, 1), "#d8d6cc", 0.25)
        for x, y in ((p.rail / 2, p.rail / 2), (p.w - p.rail / 2, p.rail / 2), (p.rail / 2, p.h - p.rail / 2), (p.w - p.rail / 2, p.h - p.rail / 2)):
            p.lay_over(p.oval(x, y, 1.5), "#2a211a", 0.9)
    p.grime(0.10, 0.03)
    return p


def bottle(p: Pic, x, y, h, c="w", fill=None):
    """a bottle in a few lines"""
    w = h * 0.15
    s = [(x - w, y), (x - w, y - h * 0.58), (x - w * 0.42, y - h * 0.74), (x - w * 0.40, y - h * 0.97)]
    chalk(p, p.lines([[(a + p.r.normal() * 0.4, b) for a, b in s] + [(2 * x - a + p.r.normal() * 0.4, b) for a, b in s[::-1]] + [s[0]]], 1.9), c)
    chalk(p, p.lines([[(x - w * 0.55, y - h * 1.0), (x + w * 0.55, y - h * 1.0)], [(x - w, y - h * 0.18), (x + w, y - h * 0.17)], [(x - w, y - h * 0.46), (x + w, y - h * 0.47)]], 1.6), c)
    if fill:
        chalk(p, p.lines([[(x - w * 0.8, y - h * (0.20 + 0.035 * k)), (x + w * 0.8, y - h * (0.23 + 0.035 * k))] for k in range(7)], 1.2), fill, 0.85)


def fish_line(p: Pic, x, y, L, c="w"):
    """a tilapia on its plate, in chalk"""
    t = np.linspace(0, 1, 30)
    b = 0.21 * np.sin(math.pi * np.clip(t / 0.84, 0, 1) ** 0.7) ** 0.9 + 0.03
    up, lo = [(x + L * (a - 0.5), y - L * q) for a, q in zip(t, b)], [(x + L * (a - 0.5), y + L * q * 0.9) for a, q in zip(t, b)]
    tail = [up[-1], (x + L * 0.62, y - L * 0.17), (x + L * 0.57, y), (x + L * 0.62, y + L * 0.17), lo[-1]]
    fin = [(x - L * 0.18, y - L * 0.20), (x - L * 0.05, y - L * 0.31), (x + L * 0.14, y - L * 0.27), (x + L * 0.20, y - L * 0.15)]
    chalk(p, p.lines([up, lo, tail, fin], 2.0), c)
    chalk(p, p.lines([[(x + L * (q - 0.02), y - L * 0.10), (x + L * (q + 0.05), y + L * 0.08)] for q in (-0.10, 0.0, 0.10, 0.20)], 1.8), "o")
    chalk(p, p.lines([[(x - L * 0.27, y - L * 0.13), (x - L * 0.23, y), (x - L * 0.27, y + L * 0.12)]], 1.6), c)
    chalk(p, p.oval(x - L * 0.37, y - L * 0.04, 2.6), c)


def hatch(p: Pic, m, c, gap=3.1, ang=-48, k=0.9):
    a = math.radians(ang)
    s = (p.X * math.cos(a) + p.Y * math.sin(a)) / gap + 0.18 * p.noise(6, 60)
    chalk(p, m * step(0.62, 0.36, np.abs((s % 1) - 0.5) * 2), c, k)


@picture("chalk-drinks", 1, 9, 3, 500, 372, 0.7)
def _():
    p = slate("chalk-drinks", 500, 372, "#23282b", ("#8a6a48", None))
    ghost(p, "FRESH PALM WINE", "marker", 34, 250, 214, 0.12)
    ghost(p, "₵15", "kalam", 40, 402, 306, 0.12)
    t = p.words("COLD DRINKS", "marker", 45, 250, 45, loose=0.7)
    hatch(p, t, "y", 2.6, k=1.0)
    chalk(p, np.clip(p.words("COLD DRINKS", "marker", 45, 250, 45, loose=0, stroke=0.0) * 0, 0, 1))
    chalk(p, np.clip(nd.maximum_filter(t, 2 * p.ss + 1) - nd.minimum_filter(t, p.ss), 0, 1), "w", 0.9)
    underline(p, 112, 392, 73, "p", True)
    bottle(p, 52, 80, 56, "g", "g")
    bottle(p, 77, 80, 48, "o", "o")
    bottle(p, 446, 80, 56, "b", "b")
    y0, dy, size = 118, 29.5, 21
    chalk(p, p.words("BEER & CIDER", "caveat", 25, 30, 101, "l", turn=0.8), "p")
    for k, (a, b) in enumerate((("Chale lager", "₵25"), ("Labadi Gold", "₵30"), ("Osu Stout", "₵30"), ("Harmattan", "₵35"))):
        item(p, 30, 236, y0 + 10 + k * dy, a, b, size, rub=0.8 if k == 2 else 0)
    chalk(p, p.words("THE STRONG ONES", "caveat", 25, 30, 257, "l", turn=-0.6), "p")
    for k, (a, b) in enumerate((("Bitters, tot", "₵10"), ("Old Brother", "₵25"))):
        item(p, 30, 236, 285 + k * dy, a, b, size)
    chalk(p, p.lines([[(249 + p.r.normal() * 0.6, y) for y in np.linspace(94, 330, 18)]], 1.7), "w", 0.7)
    chalk(p, p.words("SOFT & FRESH", "caveat", 25, 264, 101, "l", turn=-0.7), "b")
    for k, (a, b) in enumerate((("Chale Kola", "₵12"), ("Citro, orange", "₵12"), ("Asase malt", "₵18"), ("Sika energy", "₵20"), ("Sobolo", "₵10"), ("Belvik water", "₵8"), ("Coconut", "₵15"))):
        item(p, 264, 470, y0 + 10 + k * dy, a, b, size, c2="g", rub=0.7 if k == 4 else 0)
    return framed(p)


@picture("chalk-food", 1, 515, 3, 500, 372, 0.7)
def _():
    p = slate("chalk-food", 500, 372, "#1f2b27", ("#7c6a55", "#1f7f86"))
    ghost(p, "FUFU & LIGHT SOUP", "kalam", 27, 220, 300, 0.13)
    ghost(p, "FINISHED!", "marker", 40, 330, 180, 0.09, 6)
    m = p.words("FROM THE FIRE", "marker", 41, 206, 45, loose=0.8, turn=0.9)
    chalk(p, np.roll(m, (int(2.2 * p.ss), int(2.2 * p.ss)), (0, 1)) * (1 - m), "o", 0.85)
    chalk(p, m, "w")
    underline(p, 40, 366, 71, "y")
    fish_line(p, 425, 50, 88, "w")
    chalk(p, p.lines([[(396 + 14 * k + 2.2 * math.sin(a * 6 + k), 86 - 11 * a) for a in np.linspace(0, 1, 9)] for k in range(5)], 1.5), "y", 0.8)
    for k, (a, b, c) in enumerate((("Grilled tilapia & banku", "₵120", "y"), ("Khebab: beef, goat, gizzard", "₵20", "y"), ("Jollof & chicken", "₵85", "y"), ("Waakye, everything inside", "₵60", "y"), ("Kelewele & groundnuts", "₵30", "y"), ("Grilled lobster", "₵350", "p"))):
        item(p, 34, 466, 111 + k * 32.5, a, b, 25, "w", c, rub=0.9 if k == 3 else 0)
    chalk(p, p.words("Fire dey take time. Exercise patience!", "caveat", 26, 250, 326, turn=-0.8), "b")
    underline(p, 92, 410, 344, "b", w=1.8)
    return framed(p)


@picture("chalk-today", 1, 9, 381, 500, 372, 0.7)
def _():
    p = slate("chalk-today", 500, 372, "#2a2b2d", ("#8d7350", "#b8402c"))
    ghost(p, "MONDAY CLOSED", "marker", 36, 250, 205, 0.12, -3)
    sun = p.oval(74, 66, 21)
    hatch(p, sun, "y", 2.8, 30)
    chalk(p, p.ring(74, 66, 21, 2.0), "y")
    chalk(p, p.lines([[(74 + a * math.cos(k * math.pi / 6), 66 + a * math.sin(k * math.pi / 6)) for a in (28, 37 + 4 * (k % 2))] for k in range(12)], 2.2), "y")
    chalk(p, p.words("TODAY", "marker", 74, 272, 64, turn=1.5, loose=1.0), "w")
    underline(p, 142, 410, 108, "p", True, 2.8)
    chalk(p, p.words("Straight from the canoe:", "caveat", 31, 250, 137, turn=-0.6), "b")
    for k, (a, b) in enumerate((("Red snapper", "₵140"), ("Octopus khebab", "₵45"), ("Prawns & shito", "₵160"))):
        item(p, 62, 438, 173 + k * 33, a, b, 27, "w", "y", rub=0.8 if k == 1 else 0)
    chalk(p, p.lines([[(40 + 420 * a, 263 + 3.2 * math.sin(a * 44 + 0.4)) for a in np.linspace(0, 1, 120)]], 2.2), "b")
    chalk(p, p.words("LIVE HIGHLIFE 7pm", "marker", 34, 250, 295, turn=0.7, loose=0.7), "p")
    chalk(p, p.words("dance till sea says stop", "caveat", 25, 250, 332, turn=0.5), "w")
    return framed(p)


@picture("chalk-happy", 1, 515, 381, 500, 372, 0.7)
def _():
    p = slate("chalk-happy", 500, 372, "#212429", ("#6c5236", "#d8a62a"))
    ghost(p, "BINGO NIGHT", "marker", 42, 250, 240, 0.12, 3)
    m = p.words("HAPPY", "marker", 78, 176, 62, turn=3.0, loose=1.2)
    hatch(p, m, "p", 3.0, -40, 1.0)
    chalk(p, np.clip(nd.maximum_filter(m, 2 * p.ss + 1) - nd.minimum_filter(m, p.ss), 0, 1), "w")
    chalk(p, p.words("HOUR", "marker", 58, 190, 128, turn=2.0, loose=1.0), "y")
    chalk(p, p.ring(398, 88, 58, 2.6), "g")
    chalk(p, p.ring(399, 87, 53, 1.6), "g", 0.8)
    chalk(p, p.words("4 to 7", "marker", 33, 398, 78, turn=4), "w")
    chalk(p, p.words("every day", "caveat", 25, 398, 108, turn=4), "b")
    underline(p, 40, 300, 164, "p", True, 2.4)
    for k, (a, b) in enumerate((("2 Chale lagers", "₵40"), ("HappyBrother tot", "₵5"), ("Harmattan bucket (6)", "₵150"), ("Coconut + bitters", "₵20"))):
        item(p, 40, 460, 196 + k * 32, a, b, 26, "w", "y", rub=0.8 if k == 2 else 0)
    chalk(p, p.words("No credit. No wahala.", "marker", 27, 250, 333, turn=-0.8, loose=0.5), "o")
    return framed(p)


# ---------------------------------------------------------------------- enamel and tin
def aged(p: Pic, holes=(), wear=1.0, lip="#e4e0d2", bleed=0.75, spots=2.6, sun=0.10, foot=0.22, all_=0.05, dent=0.05, screws=True, rim=2.4):
    """a pressed sign's life by the sea: its rolled rim, dents, enamel gone at the rim and round the screws, rust running down"""
    m = p.a > 0.5
    d = (nd.distance_transform_edt(np.pad(m, 1))[1:-1, 1:-1] / p.ss).astype(F32)
    gy, gx = np.gradient(nd.gaussian_filter(d, 1.2 * p.ss))
    face = (gx * 0.55 + gy * 0.8) * p.ss
    p.rgb *= (1 + 0.30 * face * np.exp(-((d - rim * 0.5) / (rim * 0.42)) ** 2) - 0.20 * face * np.exp(-((d - rim * 1.7) / (rim * 0.42)) ** 2))[..., None]
    n = p.noise(40, 260, 1.5) * 9 * p.ss
    gy, gx = np.gradient(n)
    p.rgb *= (1 + np.clip((gx * 0.55 + gy * 0.8) * dent * 4, -0.12, 0.12))[..., None]
    if sun:
        sunk(p, sun)
    p.scratch(16, 0.30, lip, 0.22)
    n1, n2, n3 = p.noise(2.6, 24, 0.9), p.noise(1.1, 6, 0.5), p.noise(26, 220)
    c = step(0.35, -0.35, d - (0.5 + 1.1 * np.clip(n3, -0.4, 3)) * wear - 1.5 * wear * np.clip(n1, 0, 3) + 0.4 * n2)
    for x, y in holes:
        q = np.hypot(p.X - x, p.Y - y)
        c = np.maximum(c, step(0.4, -0.4, q - p.r.uniform(2.6, 6.0) * wear - 1.5 * n1 - 0.5 * n2))
    blot = p.noise(5, 46, 1.1) + 0.28 * n2 + 0.35 * np.exp(-d / 14)
    c = np.maximum(c, step(spots, spots + 0.10, blot))
    p.chip(c, p.rust(), lip, bleed)
    p.grime(foot, all_, "#50402c")
    if screws:
        for x, y in holes:
            p.screw(x, y, 2.7)
    return p


def enamel(name, w, h, c, oval=False, r=9) -> Pic:
    p = Pic(name, w, h, c)
    p.cut(p.oval(w / 2, h / 2, w / 2 - 0.6, h / 2 - 0.6) if oval else p.rect(0.6, 0.6, w - 0.6, h - 0.6, r))
    p.rgb *= (1 + 0.012 * p.noise(10, 160))[..., None]
    return p


def flat(p: Pic, m, c, k=1.0):
    """fired enamel or a print on tin: even, a line of its own along the edge"""
    p.paint(m, c, 0, 0.99 * k, 0.22, vary=0.012, thick=0.5, rim=0.8, hair=0.0)


def palm(p: Pic, x, y, h, lean, r, trunk="#3b2413", leaf="#1f5a2c", light="#4d9446", n=9, seed=0, w=3.0, put=None):
    """a coconut palm in brush strokes: a ringed trunk, fronds of single leaflets hanging from their ribs"""
    put = put or (lambda m, c, a=0.0: p.paint(m, c, a, 0.96, 0.5, thick=0.7))
    g = np.random.default_rng(seed + 5)
    tr = [(x + lean * t ** 1.6, y - h * t, w * (1.35 - 0.75 * t) + (1.0 * w * (1 - t) ** 8)) for t in np.linspace(0, 1, 16)]
    put(p.lines([tr]), trunk, 90)
    tx, ty = x + lean, y - h
    dark, lit = [], []
    for k in range(n):
        a = -math.pi / 2 + (k - (n - 1) / 2) * (3.7 / (n - 1)) + g.normal() * 0.10
        L, drop = r * g.uniform(0.85, 1.12), r * g.uniform(0.42, 0.72)
        f = lambda t: (tx + L * math.cos(a) * t, ty + L * math.sin(a) * t * (1 - 0.15 * t) + drop * t * t)
        dark.append([(*f(t), 0.030 * r * (1.25 - t)) for t in np.linspace(0, 1, 12)])
        for t in np.linspace(0.14, 0.99, 20):
            q, u = f(t), f(t + 0.02)
            b = math.atan2(u[1] - q[1], u[0] - q[0])
            le = 0.40 * r * math.sin(math.pi * (0.16 + 0.78 * t)) * g.uniform(0.8, 1.1)
            for s in (-1, 1):
                c = b + s * g.uniform(0.75, 1.0)
                ex, ey = q[0] + le * math.cos(c), q[1] + le * math.sin(c) + 0.30 * le
                mid = ((q[0] + ex) / 2 + 0.05 * le * math.cos(b), (q[1] + ey) / 2 - 0.05 * le)
                (lit if s < 0 and g.random() < 0.55 else dark).append([(*q, 0.034 * r), (*mid, 0.036 * r), (ex, ey, 0.008 * r)])
    put(p.lines(dark), leaf, 40)
    put(p.lines(lit), light, 40)


@picture("tin-chale", 1, 5, 764, 330, 250, 0.5)
def _():
    p = enamel("tin-chale", 330, 250, "#c79a2a", True)
    x, y = 165, 125
    flat(p, p.oval(x, y, 160, 120), "#8b1019")
    flat(p, p.oval(x, y, 151, 112), "#d8a93a")
    field = p.oval(x, y, 147, 108)
    flat(p, field, "#f4ead0")
    rays = np.zeros((p.H, p.W), F32)
    for k in range(25):
        a = math.pi + k * math.pi / 24
        rays = np.maximum(rays, p.poly([(x, 112), (x + 175 * math.cos(a - 0.040), 112 + 175 * math.sin(a - 0.040)), (x + 175 * math.cos(a + 0.040), 112 + 175 * math.sin(a + 0.040))]))
    flat(p, rays * field, [(0, "#f4d98f"), (1, "#eeb63a")])
    flat(p, p.oval(x, 112, 37) * (p.Y < 112), [(0, "#f3a325"), (1, "#dd5519")])
    for s in (-1, 1):
        palm(p, x + s * 84, 112, 54, s * 7, 34, seed=3 + s, w=2.6)
    band = p.poly([(5, 104), (325, 104), (320, 166), (10, 166)]) * p.oval(x, y, 163, 124)
    flat(p, band, "#8b1019")
    for q in (108, 162):
        flat(p, p.rect(0, q - 1.1, 330, q + 1.1) * p.oval(x, y, 160, 120), "#e0b13a")
    p.lettering("CHALE", "anton", p.fit("CHALE", "anton", 210, 41, 5), x, 135, "#fbf3dd", shade=(2.6, 2.6, "#4d060b"), track=5, squeeze=1.08, rag=0.25)
    p.lettering("LAGER BEER", "slab", 19, x, 184, "#8b1019", track=1.5, rag=0.25)
    p.lettering("SOLD HERE ICE COLD", "bebas", 17, x, 206, "#3b2413", track=1.2, rag=0.25)
    p.relief(0.5)
    return aged(p, ((165, 12), (165, 238)), 1.0)


def upright(name, c, line=None, r=9):
    p = enamel(name, 220, 258, c, r=r)
    if line:
        flat(p, np.clip(p.rect(6, 6, 214, 252, r - 2) - p.rect(8.4, 8.4, 211.6, 249.6, r - 3.5), 0, 1), line)
    return p


CORNERS = ((13, 13), (207, 13), (13, 245), (207, 245))


@picture("tin-osu", 1, 342, 760, 220, 258, 0.34)
def _():
    p = upright("tin-osu", "#15120f", "#c9982e")
    cream = "#ead9b0"
    p.lettering("EXTRA STRONG", "bebas", 22, 110, 32, cream, track=3.2, rag=0.25)
    x, y = 110, 106
    # the castle: white walls and towers over the sea, a flag
    for q, u, t in ((-70, 26, 26), (-42, 34, 17), (0, 40, 38), (42, 34, 17), (70, 26, 26)):
        flat(p, p.rect(x + q - u / 2, y - t, x + q + u / 2, y), cream)
        n = max(3, round(u / 9))
        for k in range(n):
            a = x + q - u / 2 + k * (u - 5) / (n - 1)
            flat(p, p.rect(a, y - t - 5, a + 5, y - t + 1), cream)
        flat(p, p.rect(x + q - 2.4, y - t + 7, x + q + 2.4, y - t + 14, 2), "#15120f")
    for q in (-52, -40, 32, 44, 54):
        flat(p, p.rect(x + q - 1.6, y - 10, x + q + 1.6, y - 4), "#15120f")
    flat(p, p.rect(x - 6, y - 15, x + 6, y, 5.9), "#15120f")
    flat(p, p.lines([[(x, y - 43), (x, y - 62)]], 1.4), cream)
    flat(p, p.poly([(x, y - 62), (x + 15, y - 57.5), (x, y - 53)]), "#c9982e")
    flat(p, p.lines([[(18 + 184 * t, y + 6 + 6 * k + 2.3 * math.sin(t * 26 + k * 1.4)) for t in np.linspace(0, 1, 90)] for k in range(3)], 1.8), cream)
    p.lettering("OSU", "slab", p.fit("OSU", "slab", 150, 50, 4), x, 157, [(0, "#f0cf6e"), (0.5, "#c9962c"), (1, "#8f6313")], track=4, rag=0.2, hi="#fbe7a6")
    p.lettering("STOUT", "bebas", 38, x, 203, "#f3e7c8", track=9, rag=0.25)
    p.lettering("DARK AS THE NIGHT MARKET", "bebas", 15.5, x, 233, "#c9982e", track=0.8, rag=0.25)
    p.relief(0.75)
    return aged(p, CORNERS, 1.0, "#9c9689", 0.8)


@picture("tin-labadi", 1, 569, 760, 220, 258, 0.34)
def _():
    p = upright("tin-labadi", "#eef0e6")
    x = 110
    flat(p, p.rect(0, 0, 220, 82), "#0d5a2f")
    flat(p, p.star(x, 48, 28), [(0, "#f4d67c"), (0.5, "#d3a233"), (1, "#a87719")])
    flat(p, p.star(x, 48, 11), "#f7e2a0", 0.6)
    p.lettering("PREMIUM", "bebas", 18, 45, 48, "#e6efe2", track=1, rag=0.25)
    p.lettering("EXPORT", "bebas", 18, 175, 48, "#e6efe2", track=1.6, rag=0.25)
    a = label("labadi-gold")
    h, w = a.shape[:2]
    g = a[int(h * 0.36):int(h * 0.70), :]
    word = np.clip((0.86 - g[..., 0]) / 0.7, 0, 1) * (g[..., 0] < 0.80) * (g[..., 1] - g[..., 0] > 0.05)
    flat(p, stamp_at(p, logo(word.astype(F32)), 110, 121, 208), "#0d5a2f")
    p.lettering("GOLD", "archivo", 27, x, 170, [(0, "#d3a233"), (1, "#8d6410")], track=8, rag=0.25)
    for k, c in enumerate(("#0d5a2f", "#2f9f8f", "#bfe3dc")):
        pts = [(220 * t, 200 + 12 * k + 6.5 * math.sin(t * 9.4 + k * 1.35)) for t in np.linspace(-0.05, 1.05, 80)]
        flat(p, p.poly(pts + [(240, 262), (-10, 262)]), c)
    p.lettering("EST. ON THE BEACH", "bebas", 18, x, 242, "#0d5a2f", track=1.6, rag=0.25)
    flat(p, np.clip(p.rect(0, 0, 220, 258, 9) - p.rect(4, 4, 216, 254, 7), 0, 1), "#d3a233")
    p.relief(0.5)
    return aged(p, CORNERS, 0.9, "#d8d6c8", 0.7)


@picture("tin-harmattan", 1, 796, 760, 220, 258, 0.34)
def _():
    p = upright("tin-harmattan", "#e8a062")
    p.paint(p.rect(-9, -9, 230, 270), [(0, "#f6c98c"), (0.42, "#ee9a57"), (0.8, "#cc6232"), (1, "#a9431f")], 0, 1, 0, vary=0.02)
    x = 110
    flat(p, p.oval(x, 92, 53), [(0, "#fff0c8"), (1, "#f8cb79")])
    for bx, by, q in ((48, 40, 17), (76, 58, 11), (176, 48, 14), (158, 30, 9)):
        flat(p, p.lines([[(bx - q, by - q * 0.15, 0.8), (bx - q * 0.45, by - q * 0.42, 2.0), (bx, by, 1.6), (bx + q * 0.45, by - q * 0.45, 2.0), (bx + q, by - q * 0.2, 0.8)]]), "#6b2713")
    for k, (q, c) in enumerate(((146, "#b04a24"), (172, "#8a3218"), (202, "#58200f"))):
        pts = [(220 * t, q + (13 - 2 * k) * math.sin(t * (5.4 + k) + k * 2.1 + 0.6)) for t in np.linspace(-0.05, 1.05, 80)]
        flat(p, p.poly(pts + [(240, 262), (-10, 262)]), c)
        flat(p, p.lines([pts], 1.3), "#e08a4c", 0.55)
    p.lettering("HARMATTAN", "anton", p.fit("HARMATTAN", "anton", 186, 40, 1.2), x, 128, "#fdf6e6", shade=(2.2, 2.2, "#6b2713"), track=1.2, rag=0.22)
    p.lettering("APPLE & GINGER", "bebas", 23, x, 208, "#f8dca6", track=2.0, rag=0.25)
    p.lettering("CIDER FOR A DRY THROAT", "bebas", 17, x, 231, "#f8dca6", track=0.9, rag=0.25)
    flat(p, np.clip(p.rect(0, 0, 220, 258, 9) - p.rect(4.5, 4.5, 215.5, 253.5, 6), 0, 1), "#58200f")
    p.relief(0.6)
    return aged(p, CORNERS, 1.15, "#d9cfbd", 0.8, 2.45)


def arc_words(p: Pic, text, face, size, x, y, r, mid=-90.0, track=0.0, inside=False):
    """letters set round a circle; `mid` where the middle of the line is, degrees"""
    f = font(face, round(size * p.ss))
    adv = [f.getlength(c) / p.ss + track for c in text]
    a, out = -sum(adv) / 2, np.zeros((p.H, p.W), F32)
    for c, w in zip(text, adv):
        t = (a + w / 2) / r * (-1 if inside else 1) + math.radians(mid)
        a += w
        if c != " ":
            np.maximum(out, p.words(c, face, size, x + r * math.cos(t), y + r * math.sin(t), turn=-math.degrees(t) + (90 if inside else -90)), out=out)
    return out


@picture("tin-kola", 2, 3, 771, 250, 250, 0.4)
def _():
    p = enamel("tin-kola", 250, 250, "#bf1219", True)
    x = y = 125
    flat(p, p.oval(x, y, 116), "#f3efe4")
    flat(p, p.oval(x, y, 111), "#c4121a")
    a = label("kola-glass")
    h, w = a.shape[:2]
    # (the script; not the ribbon and the "300 ml" under it)
    m = logo((a[..., 3] * (a[..., :3].mean(-1) > 0.5))[:int(h * 0.635)].astype(F32))
    s = np.maximum(stamp_at(p, m, x + 1, y - 4, 236), p.lines([[(x - 62 + 124 * t, y + 47 - 5 * math.sin(t * 5.2 + 0.4), 0.6 + 4.2 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 40)]]))
    flat(p, np.roll(s, (int(2.4 * p.ss), int(2.4 * p.ss)), (0, 1)), "#6d060b")
    flat(p, s, "#f7f4ea")
    flat(p, arc_words(p, "ICE COLD", "archivo", 24, x, y, 87, -90, 3.4), "#f7f4ea")
    flat(p, arc_words(p, "THE ORIGINAL TASTE", "archivo", 14.5, x, y, 92, 90, 2.0, True), "#f7f4ea")
    p.relief(0.5)
    p.rgb *= (1.05 - 0.10 * np.clip((p.X - x) * 0.55 + (p.Y - y) * 0.8, -125, 125) / 125)[..., None]
    return aged(p, ((125, 12), (125, 238)), 0.95, "#e8e4d8", 0.75, 2.6)


@picture("tin-citro", 2, 259, 771, 250, 250, 0.4)
def _():
    p = enamel("tin-citro", 250, 250, "#e98a17", True)
    x = y = 125
    flat(p, p.oval(x, y, 119), "#f7ead0")
    flat(p, p.oval(x, y, 115.5), "#ef8f18")
    # the cut orange: its rind, its pith, nine segments with the light in them
    dx, dy = p.X - x, p.Y - y
    r, t = np.hypot(dx, dy), np.arctan2(dy, dx)
    k = 9
    wall = (0.5 - np.abs(((t / (2 * math.pi) * k + 0.25) % 1) - 0.5)) * 2 * math.pi / k * r       # px from the wall between two
    seg = step(-0.3, 0.3, wall - 2.6 - 1.3 * np.clip((r - 76) / 12, 0, 1) ** 2 * 4) * step(-0.3, 0.3, 88 - r) * step(-0.3, 0.3, r - 10)
    pulp = 0.6 * p.noise(1.3, 9, 0.5) + 0.7 * np.sin(t * 74 + 2.4 * p.noise(6, 60)) * step(14, 50, r)
    flat(p, step(-0.3, 0.3, 95 - r), "#fbe7b8")
    p.paint(seg, rgb("#f39a17") * (1 + 0.07 * pulp + 0.16 * step(88, 20, r))[..., None], 0, 0.99, 0.3, vary=0.01, hair=0.0)
    e = p.oval(x, y + 2, 112, 49)
    flat(p, np.roll(e, (3 * p.ss, 0), (0, 1)), "#a55508")
    flat(p, e, "#f7f3e8")
    flat(p, p.oval(x, y + 2, 107, 44), "#1c2c8c")
    a = label("citro-glass")
    h, w = a.shape[:2]
    g = a[int(h * 0.10):int(h * 0.62), int(w * 0.20):int(w * 0.80)]
    m = g[..., 3] * np.clip((g[..., 0] - 0.35) / 0.4, 0, 1)
    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]
    m = m * (np.hypot((xx / m.shape[1] - 0.5) / 0.44, (yy / m.shape[0] - 0.5) / 0.455) < 0.94)
    flat(p, stamp_at(p, logo(m.astype(F32)), x, y + 2, 176), "#f7f3e8")
    flat(p, arc_words(p, "REAL ORANGE", "archivo", 17, x, y, 105, -90, 3.2), "#1c2c8c")
    flat(p, arc_words(p, "SQUEEZED IN THE SUN", "archivo", 14.5, x, y, 105, 90, 2.2, True), "#1c2c8c")
    p.relief(0.5)
    p.rgb *= (1.05 - 0.10 * np.clip((p.X - x) * 0.55 + (p.Y - y) * 0.8, -125, 125) / 125)[..., None]
    return aged(p, ((125, 9), (125, 241)), 1.1, "#e8e4d8", 0.8, 2.5)


def plank(name, w, h, under=1.0) -> Pic:
    """an old grey board, before anybody painted it"""
    p = Pic(name, w, h, "#6d5a45")
    p.wood = lay(scan("Planks023A"), p.H, p.W, 0.75, p.seed()) * rgb("#fff0dc") * under
    p.rgb[:] = p.wood
    return p


def flaked(p: Pic, k=1.0, lip="#e9e2cf", spots=1.55, seams=()):
    """paint off a board: along the grain, off the ends, where the boards meet"""
    n1, n2, n3 = p.noise(1.6, 26, 0.8, 9, 0), p.noise(1.0, 6, 0.4, 3, 0), p.noise(30, 300)
    d = np.minimum(np.minimum(p.X, p.w - p.X) * 0.7, np.minimum(p.Y, p.h - p.Y)) * np.ones((p.H, p.W), F32)
    for y in seams:
        d = np.minimum(d, np.abs(p.Y - y) + 0.9)
    c = np.maximum(step(0.3, -0.3, d - (0.5 + 0.8 * np.clip(n3, -0.5, 3)) * k - 1.2 * k * np.clip(n1, 0, 3) + 0.4 * n2),
                   step(spots, spots + 0.22, n1 * 0.62 + 0.30 * n2 + 0.42 * n3 + 0.5 * np.exp(-d / 9)))
    p.chip(c, p.wood * 0.95, lip, 0, 0.30)
    return c


@picture("sign-nocredit", 2, 515, 771, 506, 122, 0.8)
def _():
    p = plank("sign-nocredit", 506, 122)
    p.paint(p.rect(-9, -9, 520, 130), "#7e8f86", 0, 0.80, 0, vary=0.10)
    p.paint(p.rect(-9, -9, 520, 130), "#eec33a", 2, 0.93, 0, vary=0.07)
    p.paint(np.clip(p.rect(5, 5, 501, 117, 3) - p.rect(8.6, 8.6, 497.4, 113.4, 2), 0, 1), "#1d1a17", 0, 0.93, 1.0)
    p.lettering("NO CREDIT TODAY", "slab", p.fit("NO CREDIT TODAY", "slab", 440, 36, 1), 253, 40, "#b81b1b", shade=(3, 3, "#1d1a17"), hi="#f0a08a", ang=80, rag=0.9, loose=0.5, track=1)
    p.lettering("COME TOMORROW", "marker", p.fit("COME TOMORROW", "marker", 330, 28, 1), 253, 86, "#16305f", ang=80, rag=0.9, loose=0.8, turn=0.6, track=1)
    for s in (-1, 1):
        p.paint(p.star(253 + s * 206, 86, 12), "#b81b1b", 40, 0.93, 0.9)
    p.relief(0.5)
    p.fade(0.18)
    flaked(p, 1.2, spots=1.75, seams=(61,))
    p.glaze(np.exp(-((p.Y - 61) / 0.7) ** 2) * np.ones((1, p.W), F32), "#1a120b", 0.8)
    p.scratch(12, 0.35)
    p.grime(0.35, 0.10)
    for x, y in ((14, 30), (492, 30), (14, 92), (492, 92)):
        p.screw(x, y, 2.6)
    return p


@picture("sign-coldbeer", 2, 515, 899, 506, 122, 0.8)
def _():
    p = Pic("sign-coldbeer", 506, 122, "#2a6fa8")
    p.cut(p.rect(0.6, 0.6, 505.4, 121.4, 5))
    p.paint(p.rect(-9, -9, 520, 130), [(0, "#12406f"), (0.55, "#2f82b8"), (1, "#9fd0e2")], 0, 0.99, 0, vary=0.05)
    p.paint(p.lines([[(x + 9 * math.sin(q * 5), 116 - q * h) for q in np.linspace(0, 1, 6)] for x, h in ((20, 60), (60, 90), (454, 84), (486, 58))], 3), "#cfe8ee", 90, 0.4, 1.4, dry=0.3)
    f = p.fit("ICE COLD BEER", "slab", 452, 56, 2)
    m = p.lettering("ICE COLD BEER", "slab", f, 253, 51, [(0, "#d8261f"), (1, "#8f0f14")], shade=(4, 4, "#0b2340"), line=(2.4, "#f4f1e6"), hi="#f7a596", ang=80, rag=0.6, track=2, loose=0.3)
    # snow lying on the letters, icicles off their feet
    top = np.clip(m - np.roll(m, (round(7.5 * p.ss), 0), (0, 1)), 0, 1)
    top = step(0.42, 0.62, nd.gaussian_filter(top, 1.5 * p.ss) + 0.10 * p.noise(5, 30))
    p.paint(top, [(0, "#ffffff"), (1, "#cfe4ee")], 0, 0.97, 0.6, thick=1.4)
    r = p.r
    low = np.flatnonzero(m.max(1) > 0.5)[-1]
    foot, cols = low / p.ss - 1, np.flatnonzero(m[low - 3 * p.ss] > 0.5) / p.ss
    p.paint(p.lines([[(x, foot, 2.6), (x + 0.4, foot + q * 0.5, 1.6), (x, foot + q, 0.4)] for x, q in ((cols[r.integers(len(cols))], r.uniform(6, 19)) for _ in range(34))]), "#eef6f8", 90, 0.95, 0.5)
    p.lettering("PURE WATER  •  ICE BLOCK  •  MINERALS", "anton", 17, 253, 104, "#0e2c52", track=1.2, ang=80, rag=0.6)
    p.relief(0.55)
    return aged(p, ((11, 11), (495, 11), (11, 111), (495, 111)), 1.1, "#dfe3dc", 0.8, 2.5, sun=0.16, foot=0.3)


# ---------------------------------------------------------------------- cloths: each on a torus, so it meets itself
class Cloth:
    """a square of cloth or floor that repeats: `n` final px, painted `ss` times larger; every noise in it runs round"""
    def __init__(s, name, n, ground, ss=3):
        s.name, s.n, s.ss, s.N, s.k = name, n, ss, n * ss, 0
        s.rgb = np.empty((s.N, s.N, 3), F32)
        s.rgb[:] = rgb(ground)
        s.r = np.random.default_rng(seed_of(name))
        q = (np.arange(s.N, dtype=F32) + 0.5) / ss
        s.X, s.Y = q[None, :], q[:, None]

    def noise(s, lo, hi, beta=1.0, aniso=1.0, ang=0.0):
        s.k += 1
        return noise(s.N, s.N, lo * s.ss, hi * s.ss, seed_of(s.name, s.k), beta, aniso, ang)

    def off(s, x, y):
        """how far each place is from x, y the short way round"""
        return (s.X - x + s.n / 2) % s.n - s.n / 2, (s.Y - y + s.n / 2) % s.n - s.n / 2

    def print(s, m, c, shift=(0.0, 0.0), rag=0.35, k=1.0):
        """a colour through its block: the cloth drinks it at the edge; `shift` how badly the block was set down"""
        if shift != (0.0, 0.0):
            m = np.roll(m, (round(shift[1] * s.ss), round(shift[0] * s.ss)), (0, 1))
        if rag:
            m = step(0.32, 0.68, nd.gaussian_filter(m.astype(F32), rag * s.ss, mode="wrap") + 0.07 * s.noise(1.6, 9, 0.6))
        o = (m * k * (0.965 + 0.035 * s.noise(4, 60)))[..., None]
        s.rgb = mix(s.rgb, rgb(c) if not (isinstance(c, np.ndarray) and c.ndim == 3) else c, np.clip(o, 0, 1))

    def put(s, dst, m, x, y):
        """a motif (its own small mask) set down at x, y, over the edge if need be"""
        h, w = m.shape
        iy, ix = (round(y * s.ss - h / 2) + np.arange(h)) % s.N, (round(x * s.ss - w / 2) + np.arange(w)) % s.N
        dst[np.ix_(iy, ix)] = np.maximum(dst[np.ix_(iy, ix)], m)

    def cells(s, pts, scale=1.0):
        """nearest point and how far the border to the next one is (final px), round the edges"""
        t = cKDTree(pts % s.n, boxsize=[s.n, s.n])
        q = np.stack(np.broadcast_arrays(s.X, s.Y), -1).reshape(-1, 2)
        d, i = t.query(q, k=2)
        a, b = pts[i[:, 0]], pts[i[:, 1]]
        w = np.abs((a - b + s.n / 2) % s.n - s.n / 2)
        return i[:, 0].reshape(s.N, s.N), ((d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.hypot(w[:, 0], w[:, 1]) + 1e-6)).reshape(s.N, s.N).astype(F32)

    def done(s):
        a = s.rgb.reshape(s.n, s.ss, s.n, s.ss, 3).mean((1, 3))
        return np.dstack([np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8), np.full((s.n, s.n), 255, np.uint8)])


def waxed(c: Cloth, dark="#141b3c", veins=1.0, bubbles=1.0) -> np.ndarray:
    """what makes it wax: the resist cracks and the indigo runs in, drops of wax leave pale spots in the dark, the cloth's
    own thread, a wash or two"""
    g = c.r.uniform(0, c.n, (430, 2))
    _, d = c.cells(g + 3.0 * c.r.normal(size=g.shape))
    where = step(0.25, 1.2, c.noise(16, 120, 1.0))
    v = step(0.42, 0.10, d - 0.10 * c.noise(2, 12)) * where * veins
    light = step(0.35, 0.6, c.rgb.mean(-1))
    c.rgb = mix(c.rgb, rgb(dark), (v * light * 0.62)[..., None])
    b = c.noise(1.8, 7, 0.4)
    c.rgb = mix(c.rgb, rgb("#efe4cb"), (step(2.55, 2.85, b) * (1 - light) * 0.8 * bubbles)[..., None])
    c.rgb = mix(c.rgb, rgb(dark), (step(2.85, 3.1, -b) * light * 0.7 * bubbles)[..., None])
    c.rgb *= (1 + 0.022 * c.noise(1.0, 3.0, 0.2, 7, 0) + 0.022 * c.noise(1.0, 3.0, 0.2, 7, 90) + 0.018 * c.noise(12, 120))[..., None]
    c.rgb = mix(c.rgb, c.rgb.mean(-1, keepdims=True) * 0.6 + 0.30, 0.07)
    return c.done()


def cell(i):
    return 3 + 256 * i


@picture("wax-1", 2, cell(0), cell(0), 250, 250, 0.5, True)
def _():
    """the wells: rings of drops round a gold eye"""
    c = Cloth("wax-1", 250, "#17265a")
    white, gold, red = (np.zeros((c.N, c.N), F32) for _ in range(3))
    for x, y in ((62.5, 62.5), (187.5, 187.5)):
        dx, dy = c.off(x, y)
        r, t = np.hypot(dx, dy), np.arctan2(dy, dx) / (2 * math.pi)
        gap = 8.2
        for k in range(3, 11):
            R = k * gap
            n = round(2 * math.pi * R / 8.6)
            a = ((t * n + 0.5 * (k % 2)) % 1 - 0.5) * 2 * math.pi * R / n
            s = 2.55 + 0.75 * math.sin(k * 0.9)
            m = step(0.3, -0.3, np.hypot(a, r - R) - s)
            (gold if k in (5, 9) else white)[:] = np.maximum(gold if k in (5, 9) else white, m)
        eye = step(0.3, -0.3, r - 19)
        gold[:] = np.maximum(gold, eye)
        red[:] = np.maximum(red, step(0.3, -0.3, np.abs(r - 12.5) - 2.6 + 1.6 * np.cos(t * 2 * math.pi * 12)))
        red[:] = np.maximum(red, step(0.3, -0.3, r - 4.2))
    # between the wells: a flower of four leaves, small stars
    for x, y in ((187.5, 62.5), (62.5, 187.5)):
        dx, dy = c.off(x, y)
        r, t = np.hypot(dx, dy), np.arctan2(dy, dx)
        leaf = 31 * np.abs(np.cos(2 * t)) ** 0.75 + 3
        m = step(0.4, -0.4, r - leaf)
        white[:] = np.maximum(white, m * step(-0.3, 0.3, leaf - r - 3.4 * 0 + 0))
        red[:] = np.maximum(red, step(0.4, -0.4, r - leaf + 5.5) * step(-0.3, 0.3, r - 5))
        gold[:] = np.maximum(gold, step(0.3, -0.3, r - 4.5))
        for k in range(8):
            a = math.pi / 8 + k * math.pi / 4
            white[:] = np.maximum(white, step(0.3, -0.3, np.hypot(dx - 38 * math.cos(a), dy - 38 * math.sin(a)) - 1.9))
    c.print(white, "#ece2c8")
    c.print(gold, "#e2a024", (0.5, -0.5))
    c.print(red, "#b5321c", (0.8, 0.5))
    return waxed(c, "#17265a", 0.9)


@picture("wax-2", 2, cell(1), cell(0), 250, 250, 0.5, True)
def _():
    """money flies: swallows over ripples"""
    c = Cloth("wax-2", 250, "#0f5c66")
    n = 0.8 * c.noise(40, 160, 1.5)
    s = np.sin(2 * math.pi * (c.Y * 22 / 250) + 2.2 * np.sin(2 * math.pi * c.X * 3 / 250 + 1.1) + 1.1 * n)
    c.print(step(0.30, 0.62, s), "#cfe0c8", rag=0.3)
    c.print(step(0.93, 0.98, s), "#0f5c66", rag=0.25)

    def swallow(L, turn):
        """its mask, its inner white, its feather lines"""
        q = Pic("swallow", int(L * 1.7), int(L * 1.7), "#ffffff", c.ss)
        o, a = q.w / 2, math.radians(turn)

        def bez(pts, n=14):
            out = []
            for (p0, p1, p2) in pts:
                for t in np.linspace(0, 1, n):
                    out.append(((1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]))
            return out
        half = bez([((0.52, 0.0), (0.44, 0.075), (0.26, 0.085)), ((0.26, 0.085), (0.24, 0.40), (-0.20, 0.72)), ((-0.20, 0.72), (0.02, 0.34), (-0.04, 0.085)),
                    ((-0.04, 0.085), (-0.18, 0.055), (-0.28, 0.07)), ((-0.28, 0.07), (-0.44, 0.12), (-0.66, 0.25)), ((-0.66, 0.25), (-0.46, 0.05), (-0.36, 0.0))])
        spin = lambda pts, k=1.0: [(o + L * k * (x * math.cos(a) - y * math.sin(a)), o + L * k * (x * math.sin(a) + y * math.cos(a))) for x, y in pts]
        body = q.poly(spin(half + [(x, -y) for x, y in half[::-1]]))
        ins = nd.minimum_filter(body, int(2 * 1.7 * c.ss) + 1)
        lines = []
        for s in (-1, 1):
            for k in range(6):
                t = 0.15 + 0.13 * k
                lines.append(spin([(0.21 - 0.42 * t * t, s * (0.10 + 0.56 * t)), (0.06 - 0.20 * t, s * (0.10 + 0.40 * t))]))
            lines.append(spin([(-0.30, s * 0.035), (-0.56, s * 0.17)]))
        feathers = q.lines(lines, 1.7)
        belly = q.poly(spin([(0.36, 0.0), (0.20, 0.045), (-0.12, 0.03), (-0.24, 0.0), (-0.12, -0.03), (0.20, -0.045)]))
        eye = q.oval(*spin([(0.41, 0.022)])[0], 1.2)
        return body, ins, np.clip(feathers * ins + eye, 0, 1), belly * ins
    line, fill_a, fill_b, white = (np.zeros((c.N, c.N), F32) for _ in range(4))
    halo = np.zeros((c.N, c.N), F32)
    for x, y, L, turn, w in ((66, 60, 92, -38, 0), (190, 185, 92, -38, 0), (188, 62, 70, 205, 1), (64, 186, 70, 205, 1)):
        body, ins, f, belly = swallow(L, turn)
        c.put(halo, nd.maximum_filter(body, int(2 * 2.6 * c.ss) + 1), x, y)
        c.put(line, np.clip(body - ins + f, 0, 1), x, y)
        c.put(fill_b if w else fill_a, ins, x, y)
        c.put(white, belly, x, y)
    c.print(halo, "#efe6cc")
    c.print(fill_a, "#eea921", (0.8, -0.6))
    c.print(fill_b, "#c23c1d", (0.8, -0.6))
    c.print(white, "#f3ead2", (0.5, 0.5))
    c.print(line, "#101a33", rag=0.25)
    return waxed(c, "#101a33", 0.8)


@picture("wax-3", 2, cell(2), cell(0), 250, 250, 0.5, True)
def _():
    """fans laid over fans"""
    c = Cloth("wax-3", 250, "#6a1230")
    W, H = 250 / 3, 250 / 6
    lay_ = np.zeros((c.N, c.N, 3), F32)
    done = np.zeros((c.N, c.N), bool)
    # the fan in front is the lower one: looked for from the front to the back
    cy = np.floor(c.Y / H)
    for k in range(0, 3):
        row = cy + 1 - k + 1
        yb = row * H                                                       # (the foot of the fan)
        sh = (np.mod(row, 2) * 0.5) * W
        x = np.mod(c.X - sh, W) - W / 2
        y = yb - c.Y
        r, t = np.hypot(x, y), np.arctan2(x, y)
        R = W / 2 / math.sin(math.radians(80)) + 6.5
        m = (r < R) & ~done & (y > -0.5)
        q = r / R
        odd = np.mod(row, 2) > 0.5
        n = 11
        rib = np.abs(((t / math.pi * n) % 1) - 0.5) * 2
        col = np.empty((c.N, c.N, 3), F32)
        col[:] = rgb("#6a1230")
        put = lambda w, h: np.copyto(col, np.broadcast_to(rgb(h), col.shape), where=np.broadcast_to(w[..., None], col.shape))
        put(q < 0.955, "#f0e4c6")
        put(q < 0.925, "#6a1230")
        dots = np.hypot((((t / math.pi * 17) % 1) - 0.5) * math.pi / 17 * r, r - 0.845 * R) < 2.5
        put(dots, "#f2b21e")
        put(q < 0.765, "#f0e4c6")
        put(q < 0.735, "#e9a51d")
        put((q < 0.735) & (q > 0.40) & (rib > 0.40 + 0.35 * (1 - q)), "#b23317")
        put((q < 0.40), "#f0e4c6")
        put((q < 0.365) & odd, "#1c6a47")
        put((q < 0.365) & ~odd, "#1b2c63")
        put((q < 0.20), "#f2b21e")
        put((q < 0.10), "#6a1230")
        np.copyto(lay_, col, where=np.broadcast_to(m[..., None], col.shape))
        done |= m
    lay_ = np.where(done[..., None], lay_, rgb("#6a1230"))
    s = nd.gaussian_filter(lay_, (0.45 * c.ss, 0.45 * c.ss, 0), mode="wrap")
    # (the red and the gold blocks were set down a little to the right)
    c.rgb = np.stack([s[..., 0], np.roll(s[..., 1], round(0.7 * c.ss), 1), np.roll(s[..., 2], round(0.35 * c.ss), 0)], -1)
    return waxed(c, "#2a0a1a", 1.0)


@picture("wax-4", 2, cell(3), cell(0), 250, 250, 0.5, True)
def _():
    """hibiscus and leaves"""
    c = Cloth("wax-4", 250, "#e9b52a")
    # the ground: a net of small leaves on running stems, in a brown that hardly shows
    t = c.noise(26, 90, 1.4)
    net = np.abs(np.sin(2 * math.pi * (c.X * 5 + c.Y * 3) / 250 + 0.9 * t) * np.sin(2 * math.pi * (c.X * 3 - c.Y * 5) / 250 - 0.9 * t))
    c.print(step(0.10, 0.03, net), "#b5701a", k=0.85)
    c.print(step(0.80, 0.90, net), "#b5701a", k=0.85)
    c.print(step(0.93, 0.97, net), "#f3d98a", k=0.9)
    dark, leaf, vein = (np.zeros((c.N, c.N), F32) for _ in range(3))

    def leaf_at(x, y, L, turn):
        q = Pic("leaf", int(L * 1.3), int(L * 1.3), "#ffffff", c.ss)
        o, a = q.w / 2, math.radians(turn)
        spin = lambda u, v: (o + u * math.cos(a) - v * math.sin(a), o + u * math.sin(a) + v * math.cos(a))
        t = np.linspace(0, 1, 40)
        w = L * 0.20 * np.sin(math.pi * t ** 0.8) * (1 + 0.10 * np.sin(t * 44))
        up = [spin((u - 0.5) * L, -v) for u, v in zip(t, w)]
        lo = [spin((u - 0.5) * L, v) for u, v in zip(t, w)]
        m = q.poly(up + lo[::-1])
        runs = [[spin((u - 0.5) * L, 0) for u in np.linspace(-0.05, 0.96, 8)]]
        for u in np.linspace(0.12, 0.84, 8):
            h = L * 0.19 * math.sin(math.pi * u ** 0.8)
            runs += [[spin((u - 0.5) * L, 0), spin((u + 0.10 - 0.5) * L, s * h * 0.9)] for s in (-1, 1)]
        c.put(dark, nd.maximum_filter(m, int(2 * 1.5 * c.ss) + 1), x, y)
        c.put(leaf, m, x, y)
        c.put(vein, q.lines(runs, 1.5) * m, x, y)
    ring = lambda x, y, L, ts: [(x, y, L * (1 + 0.08 * math.sin(3 * q)), q) for q in ts]
    for x, y, L, t in ring(62, 62, 128, (-62, -18, 28, 78, 118, 165, 214, 256)) + ring(187, 187, 128, (-38, 8, 52, 98, 142, 190, 236, 282)) + ring(187, 62, 74, (10, 95, 178, 262)) + ring(62, 187, 74, (50, 132, 222, 305)):
        a = math.radians(t)
        leaf_at(x + 60 * math.cos(a) * (L / 118), y + 60 * math.sin(a) * (L / 118), L * 0.50, t)
    c.print(dark, "#14213f")
    c.print(leaf, "#2c7a4b", (0.7, 0.5))
    c.print(vein, "#dfe5b4", rag=0.25)
    for x, y, R, turn, col, deep in ((62, 62, 53, 0.3, "#d6321c", "#7d0f1e"), (187, 187, 53, 0.95, "#e05a2c", "#93182a"), (187, 62, 30, 0.0, "#f3ead0", "#c02f4d"), (62, 187, 30, 0.6, "#f3ead0", "#c02f4d")):
        dx, dy = c.off(x, y)
        r, t = np.hypot(dx, dy), np.arctan2(dy, dx) + turn
        k = 5
        u = (t / (2 * math.pi) * k) % 1                                     # across a petal: 0 .. 1, each laid over the next
        edge = R * (0.80 + 0.20 * np.sin(math.pi * u) ** 0.55) * (1 + 0.035 * np.sin(u * 26 + 3) + 0.02 * np.sin(u * 61))
        gap = step(0.9, 0.0, (u * 2 * math.pi / k * r) - 0.6) * (r > R * 0.12)
        m = step(0.4, -0.4, r - edge)
        c.print(step(0.4, -0.4, r - edge - R * 0.045), "#14213f")
        shade = np.clip(0.50 * step(0.95, 0.10, r / R) + 0.45 * step(0.34, 0.0, u), 0, 1)[..., None]
        c.print(m, mix(rgb(col), rgb(deep), shade), (0.6, -0.4))
        v = np.abs(((u * 7) % 1) - 0.5) * 2
        c.print(m * step(0.86, 0.96, v) * step(0.12, 0.3, r / R) * step(0.94, 0.6, r / R), deep, rag=0.25, k=0.75)
        c.print(np.clip(gap * m, 0, 1), "#14213f", rag=0.25)
        s = np.zeros((c.N, c.N), F32)
        for q in np.linspace(0, 1, 26):
            px, py = x + R * 0.62 * q * math.cos(0.9 + 0.5 * q), y - R * 0.62 * q * math.sin(0.9 + 0.5 * q)
            ex, ey = c.off(px, py)
            np.maximum(s, step(0.3, -0.3, np.hypot(ex, ey) - (R * 0.035 + (R * 0.05 if q > 0.6 and int(q * 25) % 2 else 0))), out=s)
        c.print(step(0.3, 0.6, nd.maximum_filter(s, int(2 * 0.9 * c.ss) + 1, mode="wrap")), "#14213f", rag=0.25)
        c.print(s, "#f6cf3c", rag=0.25)
    return waxed(c, "#14213f", 0.9)


@picture("kente", 2, cell(0), cell(1), 250, 250, 0.5, True)
def _():
    """strips a hand wide, woven on a narrow loom and sewn side by side: warp stripes, blocks of weft, steps and teeth"""
    c = Cloth("kente", 250, "#d99a1c")
    G, R, B, K, Y, M, W_ = (rgb(q) for q in ("#0f6b3c", "#b2201f", "#1c3a86", "#16140f", "#e4a51f", "#6d1230", "#efe3c4"))
    n, w = 4, 62.5
    ix = np.floor(c.X / w).astype(int)
    x = np.broadcast_to((c.X - ix * w) * 50 / w, (c.N, c.N))
    ix = np.broadcast_to(ix, (c.N, c.N))
    slip = np.array([0, 125, 2, 126])[ix] + 0.35 * c.noise(30, 200)
    y = np.mod(c.Y + slip, 250)
    col = np.empty((c.N, c.N, 3), F32)
    # the warp: gold with fine lines of green and red
    col[:] = Y
    put = lambda m, q: np.copyto(col, np.broadcast_to(q, col.shape), where=np.broadcast_to(m[..., None], col.shape))
    for a, b, q in ((4, 8, G), (8, 9.6, K), (14, 16, R), (23.5, 26.5, K), (34, 36, R), (40.4, 42, K), (42, 46, G)):
        put((x > a) & (x < b), q)
    weft = np.zeros((c.N, c.N), bool)

    def block(a, b, f):
        m = (y >= a) & (y < b)
        f(m, (y - a), b - a)
        weft[:] |= m

    def bars(cols, each):
        def f(m, v, L):
            k = np.floor(v / each).astype(int) % len(cols)
            for j, q in enumerate(cols):
                put(m & (k == j), q)
        return f

    def steps(a, b, q, size=6.25):
        def f(m, v, L):
            put(m, a)
            i, j = np.floor(np.abs(x - 25) / size), np.floor(np.abs(v - L / 2) / size)
            put(m & (i + j < 4), b)
            put(m & (i + j < 2), q)
        return f

    def check(a, b, size=6.25):
        def f(m, v, L):
            put(m, a)
            put(m & ((np.floor(x / size) + np.floor(v / size)) % 2 == 0), b)
        return f

    def teeth(a, b, each=12.5):
        def f(m, v, L):
            put(m, a)
            z = np.abs(((x / each) % 1) - 0.5) * 2
            put(m & (np.floor(v / L * 6) / 6 < np.floor(z * 6) / 6), b)
        return f
    block(4, 16, bars((K, R, Y), 2))
    block(16, 41, teeth(R, K, 25))
    block(41, 91, steps(K, Y, R))
    block(91, 116, teeth(K, R, 25))
    block(116, 128, bars((Y, R, K), 2))
    block(150, 156, bars((G, K), 2))
    block(156, 181, check(G, Y))
    block(181, 193, bars((B, W_, B), 4))
    block(193, 218, check(M, Y))
    block(218, 224, bars((K, G), 2))
    c.rgb = nd.gaussian_filter(col, (0.30 * c.ss, 0.30 * c.ss, 0), mode="wrap")
    # the threads: the weft beaten down over the warp in rows of its own, the warp showing its cords between
    row, wv = c.noise(0.9, 3.0, 0.1, 18, 0), c.noise(0.9, 2.4, 0.1, 14, 90)
    c.rgb *= (1 + np.where(weft, 0.070 * row + 0.02 * wv, 0.070 * wv + 0.02 * row) + 0.03 * c.noise(10, 120))[..., None]
    e = np.minimum(x, 50 - x) * w / 50
    c.rgb *= (1 - 0.55 * np.exp(-(e / 0.75) ** 2) * (0.75 + 0.25 * np.sin(c.Y * 2 * math.pi * 50 / 250)) - 0.12 * np.exp(-(e / 3.5) ** 2))[..., None]
    ed = np.zeros((c.N, c.N), F32)
    for q in (4, 16, 41, 91, 116, 128, 150, 156, 181, 193, 218, 224):
        ed = np.maximum(ed, np.exp(-((y - q) / 0.6) ** 2))
    c.rgb *= (1 - 0.22 * ed)[..., None]
    c.rgb = mix(c.rgb, c.rgb.mean(-1, keepdims=True), 0.05)
    return c.done()


# ---------------------------------------------------------------------- floors and counters: cement tiles, broken tile
def cement(name, draw):
    """encaustic cement tiles, two by two: pigment pressed into a mould (its lines wobble, its colours cloud), polished by
    feet and sand, sand in the joints. Nothing on it is a mark one could know again: it repeats every 40 cm"""
    c = Cloth(name, 250, "#d9ccb0", 4)
    u, v = np.abs(c.X - 125) + 0.24 * c.noise(9, 70), np.abs(c.Y - 125) + 0.24 * c.noise(9, 70)
    u, v = np.abs(np.broadcast_to(u, (c.N, c.N))), np.abs(np.broadcast_to(v, (c.N, c.N)))

    def ink(d, h):
        """`d` px: inside where it is below 0"""
        m = step(0.45, -0.45, d + 0.10 * ink.w)[..., None]
        c.rgb = mix(c.rgb, rgb(h), m)
    ink.w = c.noise(1.4, 8, 0.6)
    draw(ink, u, v)
    cl, fi = c.noise(6, 70, 1.0), c.noise(1.1, 6, 0.5)
    c.rgb *= (1 + 0.045 * cl + 0.030 * fi)[..., None]
    ix, iy = np.floor(c.X / 125).astype(int) % 2, np.floor(c.Y / 125).astype(int) % 2
    tone = c.r.uniform(-0.035, 0.035, 4)[np.broadcast_to(iy * 2 + ix, (c.N, c.N))]
    c.rgb *= (1 + tone)[..., None]
    dust = np.clip(0.10 + 0.09 * c.noise(18, 200, 1.0) + 0.05 * fi, 0, 0.35)
    c.rgb = mix(c.rgb, rgb("#b7aa92"), dust[..., None])
    c.rgb = mix(c.rgb, rgb("#5b5045"), (step(2.5, 2.9, c.noise(1.2, 4, 0.2)) * 0.5)[..., None])
    ex, ey = np.abs((c.X + 62.5) % 125 - 62.5), np.abs((c.Y + 62.5) % 125 - 62.5)
    e = np.minimum(ex, ey)
    c.rgb *= (1 - 0.16 * np.exp(-e / 2.4))[..., None]
    n = c.noise(2, 14, 0.7)
    gone = step(0.3, -0.3, e - 0.75 - 0.75 * np.clip(n - 0.9, 0, 3))
    c.rgb = mix(c.rgb, rgb("#8f877a") * (1 + 0.08 * fi)[..., None], gone[..., None])
    j = step(0.3, -0.3, e - 0.62 - 0.10 * n)
    c.rgb = mix(c.rgb, mix(rgb("#5a4f42"), rgb("#a8987a"), step(-0.6, 1.2, c.noise(3, 30))[..., None]) * (1 + 0.10 * fi)[..., None], j[..., None])
    return c.done()


@picture("cement-1", 2, cell(1), cell(1), 250, 250, 0.4, True)
def _():
    def draw(ink, u, v):
        r, t = np.hypot(u, v), np.arctan2(v, u)
        ink(np.abs(u + v - 125) - 1.5, "#3a393c")
        star = np.minimum(np.maximum(u, v), (u + v) / math.sqrt(2)) - 47
        ink(star, "#2c666d")
        ink(star + 5.5, "#dccfb2")
        ink(star + 9.5, "#c58a30")
        ink(r - 26, "#3a393c")
        ink(r - (9 + 14 * np.abs(np.cos(4 * t)) ** 0.8), "#dccfb2")
        ink(r - 6, "#a5452a")
        a, b = 125 - u, 125 - v
        q, s = np.hypot(a, b), np.arctan2(b, a)
        ink(q - 50, "#3a393c")
        ink(q - 47, "#dccfb2")
        ink(q - 42.5, "#a5452a")
        ink(q - 38 * np.abs(np.cos(2 * s)) ** 0.7 - 2, "#dccfb2")
        ink(q - 30 * np.abs(np.cos(2 * s)) ** 0.7, "#2c666d")
        ink(q - 7, "#c58a30")
        for g in (np.abs(a) + v, u + np.abs(b)):
            ink(g - 24, "#3a393c")
            ink(g - 20, "#dccfb2")
            ink(g - 13, "#c58a30")
    return cement("cement-1", draw)


@picture("cement-2", 2, cell(2), cell(1), 250, 250, 0.4, True)
def _():
    def draw(ink, u, v):
        ink(np.zeros_like(u) - 9, "#d8ccb4")
        R = 125 / math.sqrt(2)
        d = [np.hypot(u - x, v - y) - R for x in (0, 125) for y in (0, 125)]
        d += [np.hypot(u - x, v - y) - R for x, y in ((-125, 0), (0, -125), (250, 125), (125, 250), (-125, 125), (125, -125), (250, 0), (0, 250))]
        d = np.sort(np.stack(d), 0)
        lens = d[1]
        ink(lens, "#33363b")
        ink(np.maximum(lens + 6.5, -(lens + 10.0)), "#d8ccb4")
        ink(lens + 17, "#b98534")
        for x, y in ((0, 0), (125, 125)):
            r, t = np.hypot(u - x, v - y), np.arctan2(v - y, u - x)
            ink(r - (6 + 25 * np.abs(np.cos(2 * t)) ** 2.2), "#8b2f22")
            ink(r - 7, "#d8ccb4")
        for x, y in ((125, 0), (0, 125)):
            r, t = np.hypot(u - x, v - y), np.arctan2(v - y, u - x)
            ink(r - (6 + 25 * np.abs(np.cos(2 * t)) ** 2.2), "#5f7f78")
            ink(r - 7, "#d8ccb4")
    return cement("cement-2", draw)


@picture("cement-3", 2, cell(3), cell(1), 250, 250, 0.4, True)
def _():
    def draw(ink, u, v):
        ink(np.zeros_like(u) - 9, "#e0d5bd")
        r, t = np.hypot(u, v), np.arctan2(v, u)
        ink(np.abs(r - 112) - 6.5, "#7c977b")
        ink(np.abs(r - 112) - 1.4, "#e0d5bd")
        p = 98 * np.abs(np.cos(4 * t)) ** 0.62
        ink(r - p, "#3e3a3b")
        ink(r - p + 3.4, "#b0523a")
        q = 98 * np.abs(np.sin(4 * t)) ** 0.62 * 0.80
        ink(r - q, "#3e3a3b")
        ink(r - q + 3.2, "#d9a59a")
        ink(np.maximum(np.abs(np.sin(4 * t)) * r / 4 - 1.3, np.maximum(r - 80, 24 - r)), "#e0d5bd")
        ink(r - 23, "#3e3a3b")
        ink(r - 19.5, "#d0962f")
        ink(np.hypot(r - 12, ((t / (math.pi / 6)) % 1 - 0.5) * math.pi / 6 * 12) - 1.9, "#3e3a3b")
        a, b = 125 - u, 125 - v
        s, w = np.hypot(a, b), np.arctan2(b, a)
        ink(s - 46 * np.abs(np.cos(2 * w - math.pi / 2 * 0)) ** 0.9, "#3e3a3b")
        ink(s - 46 * np.abs(np.cos(2 * w)) ** 0.9 + 3, "#7c977b")
        ink(s - 9, "#b0523a")
        ink(s - 4.5, "#e0d5bd")
    return cement("cement-3", draw)


@picture("cement-4", 2, cell(0), cell(2), 250, 250, 0.4, True)
def _():
    def draw(ink, u, v):
        d = u + v
        ink(np.zeros_like(u) - 9, "#ddd6c6")
        for a, b, h in ((0, 27, "#c78d2e"), (35, 64, "#22406f"), (71, 99, "#7fa3b5"), (106, 143, "#22406f"), (150, 178, "#7fa3b5"), (185, 214, "#22406f"), (222, 260, "#a9472c")):
            ink(np.maximum(a - d, d - b) if a else d - b, h)
        # small squares standing on their corners, where the bands turn
        for x, y in ((62.5, 0), (0, 62.5), (125, 62.5), (62.5, 125)):
            q = np.abs(u - x) + np.abs(v - y)
            ink(q - 15, "#ddd6c6")
            ink(q - 10.5, "#a9472c")
        for x, y in ((0, 0), (125, 125)):
            m = np.maximum(np.abs(u - x), np.abs(v - y))
            ink(m - 9, "#ddd6c6")
            ink(m - 5.5, "#22406f")
    return cement("cement-4", draw)


GLAZE = {"white": "#eceadf", "cream": "#e4d5ab", "cobalt": "#1f3e90", "deep": "#142a62", "turq": "#23939b", "sky": "#93c4d2", "pale": "#c5dde0", "yellow": "#e8b42c",
         "orange": "#d9742a", "red": "#b32a25", "green": "#3a7c4b", "black": "#24262b"}


def glazed(col, i, d, noise_, r, X, Y, grout="#c9c1b0", half=1.25, rag=1.0):
    """broken tile bedded in grout: every piece a little off in tone and set a little askew, its glaze chipped to the clay
    along the break, grout smeared over and worn back. `d`: px to the piece's edge"""
    n = int(i.max()) + 1
    k = 1 + r.normal(0, 0.055, n)
    a, b = r.normal(0, 0.0045, n), r.normal(0, 0.0045, n)
    cx, cy = (nd.mean(np.broadcast_to(q, i.shape), i, np.arange(n)) for q in (X, Y))
    n1, n2, n3 = noise_(1.2, 7, 0.5), noise_(2.5, 26, 0.9), noise_(20, 200, 1.0)
    out = col * (k[i] + np.clip((X - cx[i]) * a[i] + (Y - cy[i]) * b[i], -0.08, 0.08) + 0.018 * n2)[..., None]
    e = d - half - rag * (0.28 * n1 + 0.32 * n2)
    clay = step(1.1, 0.2, e - 0.7 * np.clip(n2 - 0.5, 0, 3)) * (r.random(n) < 0.6)[i]
    out = mix(out, rgb("#c49a77") * (1 + 0.08 * n1)[..., None], (clay * 0.75)[..., None])
    gx, gy = np.gradient(nd.gaussian_filter(d, 1.0), axis=1), np.gradient(nd.gaussian_filter(d, 1.0), axis=0)
    out *= (1 + np.clip(gx * 0.55 + gy * 0.8, -1, 1) * 0.42 * np.exp(-np.clip(e, 0, None) / 0.8))[..., None]
    g = rgb(grout) * (1 + 0.09 * n1 + 0.05 * n2 - 0.10 * np.clip(n3, -1, 2))[..., None]
    m = step(0.35, -0.35, e)
    out = mix(out, rgb(grout) * 0.95, (np.clip(0.07 + 0.09 * n3 + 0.05 * n2, 0, 0.3))[..., None])
    out = mix(out, g, m[..., None])
    return out * (1 - 0.20 * np.exp(-np.clip(d, 0, None) / 0.7))[..., None]


@picture("mosaic-tile", 2, cell(1), cell(2), 250, 250, 0.6, True)
def _():
    c = Cloth("mosaic-tile", 250, "#c9c1b0", 4)
    pts = c.r.uniform(0, 250, (150, 2))
    g = np.stack(np.meshgrid(np.arange(0, 250, 2.0), np.arange(0, 250, 2.0)), -1).reshape(-1, 2)
    for _ in range(2):
        i = cKDTree(pts % 250, boxsize=[250, 250]).query(g)[1]
        w = (g - pts[i] + 125) % 250 - 125
        n = np.maximum(np.bincount(i, minlength=len(pts)), 1)
        pts = (pts + 0.8 * np.stack([np.bincount(i, w[:, k], len(pts)) / n for k in (0, 1)], -1)) % 250
    i, d = c.cells(pts)
    names = c.r.choice(["white", "cream", "cobalt", "turq", "sky", "yellow", "orange", "red", "green"], len(pts), p=[0.25, 0.12, 0.16, 0.15, 0.09, 0.09, 0.04, 0.04, 0.06])
    pal = np.stack([rgb(GLAZE[q]) for q in names]) * (1 + c.r.normal(0, 0.035, (len(pts), 3)))
    col = pal[i].astype(F32)
    # some were patterned plates once: blue lines, a rim, dots
    kind, a = c.r.integers(0, 9, len(pts)), c.r.uniform(0, math.pi, len(pts))
    s = np.broadcast_to(c.X, i.shape) * np.cos(a)[i] + np.broadcast_to(c.Y, i.shape) * np.sin(a)[i]
    q = -np.broadcast_to(c.X, i.shape) * np.sin(a)[i] + np.broadcast_to(c.Y, i.shape) * np.cos(a)[i]
    pale = np.isin(names, ["white", "cream", "sky"])[i]
    ink = rgb(GLAZE["cobalt"])
    col = np.where((pale & (kind[i] == 0) & (np.abs((s % 7) - 3.5) < 1.1))[..., None], ink, col)
    col = np.where((pale & (kind[i] == 1) & (np.hypot((s % 8) - 4, (q % 8) - 4) < 1.9))[..., None], rgb(GLAZE["red"]), col)
    col = np.where((pale & (kind[i] == 2) & (np.abs((s % 23) - 7) < 2.4))[..., None], rgb(GLAZE["yellow"]), col)
    # (the middle of each piece the short way round, so the shading runs on over the edge)
    mx, my = (np.broadcast_to(c.X, i.shape) - pts[i][..., 0] + 125) % 250 - 125, (np.broadcast_to(c.Y, i.shape) - pts[i][..., 1] + 125) % 250 - 125
    c.rgb = glazed(col, i, d, c.noise, c.r, mx.astype(F32), my.astype(F32))
    return c.done()


@picture("mosaic", 2, 515, cell(2), 506, 250, 1.6)
def _():
    """the sun coming out of the sea, in broken tile"""
    p = Pic("mosaic", 506, 250, "#c9c1b0")
    X, Y = np.broadcast_to(p.X, (p.H, p.W)), np.broadcast_to(p.Y, (p.H, p.W))
    reg, d0 = np.full((p.H, p.W), -1), np.full((p.H, p.W), 99.0, F32)
    specs: list = []

    def region(m, apart, names, jitter=0.4):
        reg[m] = len(specs)
        specs.append((apart, names, jitter))
    t = np.degrees(np.arctan2(158 - Y, X - 253))
    r = np.hypot(X - 253, Y - 158)
    region(np.ones_like(reg, bool), 13.5, ["sky", "sky", "pale", "sky"])
    for k in range(15):
        a = 180 * k / 15
        region((t >= a) & (t < a + 12) & (r < (150 if k % 2 else 128)) & (r > 52), 12.5, ["yellow"] if k % 2 else ["white", "cream"])
    region(r < 56, 8.5, ["white"])
    region(r < 47, 11, ["red", "red", "orange"])
    region(r < 31, 11, ["orange"])
    waves = [(152, 9, 126, 0.0, ["turq", "turq", "sky", "green"]), (181, 9, 101, 1.9, ["cobalt", "turq", "cobalt"]), (211, 7, 84, 4.0, ["deep", "cobalt", "deep"])]
    for y, a, L, ph, names in waves:
        s = 2 * math.pi * X / L + ph
        top = y - a * (1 - 2 * np.abs(np.sin(s / 2)) ** 0.8)
        region(Y > top - 7, 7.2, ["white", "white", "pale"])
        region(Y > top, 11.5, names)
    for x, y, f in ((104, 204, 1), (398, 202, -1)):         # two fish, each in a line of white pieces
        u, v = (X - x) * f, Y - y
        body = lambda g: (np.hypot(u / (37 + g), v / (15 + g)) < 1) | ((u < -30 + g) & (u > -56 - g) & (np.abs(v) < (-u - 27) * 0.72 + g))
        region(body(5.5), 7.5, ["white"])
        region(body(0), 9.5, ["orange", "red", "orange"])
        region((np.hypot(u / 37, v / 15) < 1) & (v > 4), 9, ["yellow"])
        region(np.hypot(u - 22, v + 3) < 5.2, 9, ["white"])
        region(np.hypot(u - 22, v + 3) < 3.0, 9, ["black"])
    edge = np.minimum(np.minimum(X, 506 - X), np.minimum(Y, 250 - Y))
    region(edge < 14.5, 9, ["white"])
    r_ = p.r
    ids, dist, col = np.zeros_like(reg), np.full((p.H, p.W), 9.0, F32), np.zeros((p.H, p.W, 3), F32)
    base = 0
    for k, (apart, names, jit) in enumerate(specs):
        m = reg == k
        area = m.sum() / p.ss ** 2
        if area < 4:
            continue
        P = np.stack([X[m], Y[m]], -1)
        if k == len(specs) - 1:                        # the rim: whole small tiles, side by side
            W, H = 506 / 46, 250 / 22
            q = np.where((P[:, 1] < 14.5) | (P[:, 1] > 235.5), np.floor(P[:, 0] / W), 100 + np.floor(P[:, 1] / H)).astype(int)
            side = np.where(P[:, 1] < 14.5, 0, np.where(P[:, 1] > 235.5, 1, np.where(P[:, 0] < 253, 2, 3)))
            i = q + 200 * side
            f = np.where(q < 100, np.abs((P[:, 0] / W + 0.5) % 1 - 0.5) * W, np.abs((P[:, 1] / H + 0.5) % 1 - 0.5) * H)
            pal = np.stack([rgb(GLAZE[("cobalt", "white", "yellow", "white")[j % 4]]) for j in range(1000)])
            n = 1000
        else:
            n = max(1, round(area / apart ** 2 * 1.12))
            sub = P[r_.permutation(len(P))[:min(len(P), 400 * n)]]
            S = sub[:n].copy()
            for _ in range(4):
                i = cKDTree(S).query(sub)[1]
                c = np.maximum(np.bincount(i, minlength=n), 1)
                S = np.stack([np.bincount(i, sub[:, j], n) / c for j in (0, 1)], -1)
            S += r_.normal(0, jit * apart * 0.22, S.shape)
            if n > 1:
                q, i2 = cKDTree(S).query(P, k=2)
                w = S[i2[:, 0]] - S[i2[:, 1]]
                f, i = (q[:, 1] ** 2 - q[:, 0] ** 2) / (2 * np.hypot(w[:, 0], w[:, 1]) + 1e-6), i2[:, 0]
            else:
                f, i = np.full(len(P), 9.0), np.zeros(len(P), int)
            pal = np.stack([rgb(GLAZE[names[r_.integers(len(names))]]) for _ in range(n)]) * (1 + r_.normal(0, 0.035, (n, 3)))
        ins = nd.distance_transform_edt(np.pad(m, 1, constant_values=True))[1:-1, 1:-1][m] / p.ss
        ids[m], dist[m], col[m] = base + i, np.minimum(f, ins), pal[i]
        base += n
    _, ids = np.unique(ids, return_inverse=True)
    ids = ids.reshape(reg.shape)
    p.rgb = glazed(col, ids, dist, p.noise, r_, X, Y, half=0.95, rag=0.45).astype(F32)
    p.grime(0.25, 0.05)
    return p


# ---------------------------------------------------------------------- the sign painter's sea
FISH = {"snapper": (0.182, "#a3231d", "#e0563c", "#f4c7a8", "#c4301f"), "barracuda": (0.062, "#27475c", "#86aab2", "#eef0e2", "#2b3f4c"),
        "tuna": (0.132, "#143560", "#6a9cb8", "#eef2e8", "#e4b22c"), "parrot": (0.205, "#176f82", "#33ae9f", "#f0cd4a", "#d8562a"),
        "yellow": (0.175, "#d0831a", "#f2c02f", "#fbedb2", "#c25a1c")}


def fish(p: Pic, x, y, L, turn=0.0, flip=1, kind="snapper", line="#14202b", k=1.0):
    """a fish painted from memory: dark back, light belly, scales, spines. Returns where it is"""
    h0, back, side, belly, fin = FISH[kind]
    a = math.radians(turn)
    R = L * 0.75
    b = (slice(max(0, int((y - R) * p.ss)), min(p.H, int((y + R) * p.ss))), slice(max(0, int((x - R) * p.ss)), min(p.W, int((x + R) * p.ss))))
    X, Y = np.broadcast_to(p.X, (p.H, p.W))[b] - x, np.broadcast_to(p.Y, (p.H, p.W))[b] - y
    u, v = (X * math.cos(a) + Y * math.sin(a)) / L * flip, (-X * math.sin(a) + Y * math.cos(a)) / L
    t = 0.5 - u                                                     # 0 at the mouth .. 1 at the tail's tips
    v = v + 0.018 * np.sin(t * 5.5 + 0.6)
    h, w = t.shape
    n = grab("rag", h, w, p.seed())
    q = np.clip(t / 0.82, 0, 1)
    prof = np.where((t > 0) & (t < 0.84), h0 * np.clip(np.sin(math.pi * q ** 0.66), 0, 1) ** 0.85 + 0.020 * step(0.1, 0.8, t), 0)
    hump = 1 + (0.16 if kind in ("snapper", "parrot") else 0.03) * np.exp(-((t - 0.27) / 0.16) ** 2)
    up, lo = prof * hump, prof * 0.94
    px = L * p.ss
    soft = lambda d: np.clip(d * px + 0.5 + 0.35 * n, 0, 1)          # d in body lengths, inside above 0
    body = soft(np.minimum(np.where(v < 0, up, lo) - np.abs(v), np.minimum(t, 0.845 - t)))
    s = np.clip((t - 0.79) / 0.21, 0, 1)
    fork = {"tuna": 0.15, "barracuda": 0.12, "snapper": 0.09}.get(kind, 0.04)
    wide = 0.020 + (0.19 if kind != "barracuda" else 0.115) * s ** (1.0 if kind != "tuna" else 1.25)
    tail = soft(np.minimum(np.minimum(wide - np.abs(v), t - 0.80), (1.0 - fork * (1 - np.abs(v) / 0.2) - t) * 0.9))
    f = np.interp(t.ravel(), [0.24, 0.30, 0.42, 0.55, 0.68, 0.74], [0, 0.070, 0.062, 0.050, 0.045, 0]).reshape(t.shape) * (0.75 if kind == "barracuda" else 1) * (1 if kind != "tuna" else np.where(t < 0.42, 1.25, 0.45))
    spiky = 1 - 0.30 * np.abs(((t * 34) % 1) - 0.5) * 2 * (t < 0.55)
    dors = soft(np.minimum(up + f * spiky + v, -v - up * 0.7)) * (t > 0.24) * (t < 0.75)
    anal = soft(np.minimum(lo + np.interp(t.ravel(), [0.54, 0.62, 0.74], [0, 0.075, 0]).reshape(t.shape) - v, v - lo * 0.7)) * (t > 0.54) * (t < 0.75)
    pel = soft(np.minimum(lo + np.interp(t.ravel(), [0.31, 0.40, 0.47], [0, 0.085, 0]).reshape(t.shape) - v, v - lo * 0.7)) * (t > 0.31) * (t < 0.48)
    fins = np.maximum.reduce([tail, dors, anal, pel])
    c = p.rgb[b]
    rays = np.abs(((np.where(t > 0.78, np.arctan2(v, t - 0.70) * 9, t * 40 + v * 12)) % 1) - 0.5) * 2
    fc = rgb(fin) * (0.80 + 0.32 * rays + 0.06 * n)[..., None]
    c = mix(c, rgb(line), nd.maximum_filter(np.maximum(body, fins), max(3, int(2 * 0.75 * p.ss) + 1))[..., None] * k)
    c = mix(c, fc, fins[..., None] * k)
    z = np.where(v < 0, v / np.maximum(up, 1e-4), v / np.maximum(lo, 1e-4))
    col = mix(mix(rgb(back), rgb(side), step(-0.95, -0.15, z)[..., None]), rgb(belly), step(0.10, 0.90, z)[..., None])
    col = col * (1 + 0.34 * np.exp(-((z + 0.38) / 0.16) ** 2) - 0.20 * step(0.65, 1.0, z) + 0.05 * n)[..., None]
    g = 27 if kind != "barracuda" else 46
    i = np.floor(v * g * 1.15)
    sc = np.hypot((t * g + 0.5 * (i % 2)) % 1 - 0.15, (v * g * 1.15) % 1 - 0.5)
    col = col * (1 - 0.26 * step(0.42, 0.56, sc) * step(0.84, 0.60, sc) * (t > 0.24) * step(0.80, 0.70, t))[..., None]
    if kind == "barracuda":
        col = mix(col, rgb(back), (step(0.5, 0.2, np.abs(((t * 15) % 1) - 0.5) * 2) * step(0.35, -0.2, z) * (t > 0.24) * 0.7)[..., None])
    if kind == "yellow":
        col = mix(col, rgb("#2a2320"), (step(0.55, 0.35, np.abs(((t * 6.2 + 0.2) % 1) - 0.5) * 2) * (t > 0.2) * (t < 0.75) * 0.8)[..., None])
    gill = np.exp(-((t - 0.232 - 0.030 * np.cos(np.clip(v / 0.16, -1, 1) * 1.5)) / 0.0065) ** 2) * (np.abs(v) < prof * 0.8)
    mouth = np.exp(-((v - 0.030 - 0.10 * t) / 0.005) ** 2) * (t < 0.085)
    col = mix(col, rgb(line), np.clip(gill * 0.8 + mouth, 0, 1)[..., None])
    pr = 0.075 if kind != "barracuda" else 0.045
    pec = soft(pr - np.hypot((t - 0.335) * 1.0, (v - 0.045 - 0.35 * (t - 0.30)) * 2.6))
    col = mix(col, fc * 1.08, (pec * 0.92)[..., None])
    col = mix(col, rgb(line), (np.exp(-((np.hypot(t - 0.335, (v - 0.045 - 0.35 * (t - 0.30)) * 2.6) - pr) / 0.006) ** 2) * 0.7)[..., None])
    e = np.hypot(t - 0.115, v + 0.026 + 0.15 * h0)
    er = 0.024 if kind != "barracuda" else 0.017
    col = mix(mix(col, rgb("#f7e9b8"), soft(er - e)[..., None]), rgb("#11151a"), soft(er * 0.60 - e)[..., None])
    c = mix(c, col, body[..., None] * k)
    p.rgb[b] = c
    m = np.zeros((p.H, p.W), F32)
    m[b] = np.maximum(body, fins)
    return m


def man(p: Pic, x, y, h, shirt, legs="#2a2a30", skin="#3b2216", lean=0.0, arms=((0.18, -0.55), (0.22, -0.50)), sit=False, hat=None, w=1.0):
    """a figure in a few strokes; x, y his feet (or his seat); an arm's hand is at (dx, dy) of his height from there"""
    st = lambda pts, wd, c: p.paint(p.lines([[(x + a * h, y + b * h) for a, b in pts]], wd * h * w), c, 90, 0.97, 0.45)
    hip = (lean * 0.45, -0.46) if not sit else (0.0, -0.06)
    sh = (lean, hip[1] - 0.33)
    if sit:
        st([hip, (0.20, -0.10), (0.24, 0.08)], 0.12, legs)
    else:
        st([hip, (0.06, -0.24), (0.045, 0.0)], 0.105, skin)
        st([hip, (-0.05, -0.23), (-0.085, 0.0)], 0.105, skin)
        st([hip, (0.055, -0.27)], 0.14, legs)
        st([hip, (-0.045, -0.27)], 0.14, legs)
    for a in arms:
        mid = ((sh[0] + a[0]) / 2 + 0.03, (sh[1] + a[1]) / 2 + 0.05)
        st([sh, mid, a], 0.062, skin)
        st([sh, ((sh[0] + mid[0]) / 2, (sh[1] + mid[1]) / 2)], 0.085, shirt)
    p.paint(p.poly([(x + (sh[0] - 0.105) * h, y + sh[1] * h), (x + (sh[0] + 0.105) * h, y + sh[1] * h), (x + (hip[0] + 0.080) * h, y + (hip[1] + 0.03) * h), (x + (hip[0] - 0.080) * h, y + (hip[1] + 0.03) * h)]), shirt, 90, 0.97, 0.6)
    st([(sh[0] - 0.06, sh[1] + 0.05), (hip[0] - 0.04, hip[1] - 0.02)], 0.035, np.clip(rgb(shirt) * 1.35 + 0.06, 0, 1))
    st([sh, (sh[0] + 0.01, sh[1] - 0.07)], 0.06, skin)
    p.paint(p.oval(x + (sh[0] + 0.015) * h, y + (sh[1] - 0.115) * h, 0.062 * h, 0.075 * h), skin, 90, 0.97, 0.4)
    if hat:
        st([(sh[0] - 0.10, sh[1] - 0.155), (sh[0] + 0.13, sh[1] - 0.150)], 0.035, hat)
        st([(sh[0] - 0.045, sh[1] - 0.18), (sh[0] + 0.075, sh[1] - 0.18)], 0.075, hat)


def hull(p: Pic, x, y, L, H, bow, stern, bands, lean=0.0):
    """a Ga canoe from its side: a long shell, its bow and stern sweeping up; bands of paint following its rim: (depth 0..1, colour)"""
    t = np.linspace(0, 1, 90)
    rim = y - H - bow * np.clip((t - 0.55) / 0.45, 0, 1) ** 2.3 - stern * np.clip((0.40 - t) / 0.40, 0, 1) ** 2.2
    foot = y - (H * 0.80 + bow) * np.clip((t - 0.80) / 0.20, 0, 1) ** 2.0 - (H * 0.80 + stern) * np.clip((0.15 - t) / 0.15, 0, 1) ** 2.0
    X = x + L * (t - 0.5)
    at = lambda q: list(zip(X, rim + (foot - rim) * q))
    for (a, c), (b, _) in zip(bands, bands[1:] + [(1.0, None)]):
        p.paint(p.poly(at(a) + at(min(1, b + 0.02))[::-1]), c, 3, 0.97, 0.6, vary=0.07)
    p.paint(p.lines([at(0.0)], max(1.4, H * 0.10)), "#4a2c18", 0, 0.95, 0.5)
    return lambda s, q: (float(np.interp(s, t, X)), float(np.interp(s, t, rim + (foot - rim) * q)), math.degrees(math.atan2(np.interp(min(1, s + 0.02), t, rim) - np.interp(max(0, s - 0.02), t, rim), L * 0.04)))


def crest(X, y, a, L, ph):
    """the top of a row of waves: sharp crests, wide troughs"""
    return y - a * (1 - 2 * np.abs(np.sin(math.pi * X / L + ph)) ** 0.85)


def wall_wear(p: Pic, k=1.0, cracks=2, foot=0.36, sun=0.16, keep=None):
    """a painted wall by the sea: salt under the paint, plaster showing, a crack or two, splashes from the ground"""
    p.fade(sun)
    n1, n2, n3 = p.noise(3, 32, 0.9), p.noise(1.2, 7, 0.5), p.noise(40, 420)
    low = np.clip(1 - (p.h - p.Y) / (0.30 * p.h), 0, 1)
    wet = lay(scan("Concrete034"), p.H, p.W, 1.1, p.seed()) * rgb("#d8ccb8") * 1.02
    c = step(2.42, 2.55, 0.72 * n1 + 0.22 * n2 + 0.95 * n3 + 0.9 * low * k + 0.25 * (k - 1) - (0 if keep is None else 1.7 * np.clip(nd.gaussian_filter(keep, 2 * p.ss) * 1.8, 0, 1)))
    p.chip(c, wet, "#f0ead9", 0, 0.32)
    for _ in range(cracks):
        x, y, a = p.r.uniform(0.1, 0.9) * p.w, (0 if p.r.random() < 0.5 else p.h), 0
        a = math.pi / 2 if y == 0 else -math.pi / 2
        run = [(x, y, 0.7)]
        for _ in range(int(p.r.uniform(18, 40))):
            a += p.r.normal() * 0.42 - 0.10 * (a - (math.pi / 2 if y == 0 else -math.pi / 2))
            run.append((run[-1][0] + 5 * math.cos(a), run[-1][1] + 5 * math.sin(a), max(0.12, run[-1][2] * p.r.uniform(0.90, 1.06))))
        m = p.lines([run])
        p.lay_over(np.roll(m, (p.ss, p.ss), (0, 1)), "#efe7d4", 0.45)
        p.lay_over(m, "#2a221b", 0.8)
    p.scratch(16, 0.30, "#e9e2d2", 0.06)
    p.grime(foot, 0.07)
    return p


def edging(p: Pic, a="#173a63", b="#efe6d0", w=7.0):
    """the painter closes his picture with a band and a line, by eye"""
    j = lambda: p.r.normal() * 0.5
    for x0, y0, x1, y1 in ((0, w / 2, p.w, w / 2), (0, p.h - w / 2, p.w, p.h - w / 2), (w / 2, 0, w / 2, p.h), (p.w - w / 2, 0, p.w - w / 2, p.h)):
        m = 26 if y0 == y1 else 9
        pt = [(mix(x0, x1, t) + (0 if y0 == y1 else j()), mix(y0, y1, t) + (j() if y0 == y1 else 0)) for t in np.linspace(0, 1, m)]
        p.paint(p.lines([pt], w + 1.5), a, 0 if y0 == y1 else 90, 0.95, 1.0)
        d = w + 1.6
        q = [(min(max(x, d), p.w - d) if y0 == y1 else (d if x < p.w / 2 else p.w - d) + j() * 0.6, min(max(y, d), p.h - d) if x0 == x1 else (d if y < p.h / 2 else p.h - d) + j() * 0.6) for x, y in pt]
        p.paint(p.lines([q], 1.8), b, 0 if y0 == y1 else 90, 0.88, 1.0)


def brushed(name, s: Pic, A, under, sizes) -> Pic:
    """a scene painted over again with a real brush, from the big one to the small one"""
    p = Pic(name, s.w, s.h, under)
    p.paint(p.rect(-9, -9, s.w + 9, s.h + 9), under, 10, 0.95, 0, vary=0.12)
    up = lambda q: nd.zoom(q, (p.ss / s.ss, p.ss / s.ss) + ((1,) if q.ndim == 3 else ()), order=1).astype(F32)
    R = up(s.rgb)
    p.strokes(R, up(A.astype(F32)), sizes, 0.035)
    p.rgb = mix(p.rgb, R, 0.24)
    return p


BRUSHES = [(20, 92, 13, 0.95, 0), (9, 40, 6, 0.93, 0.03), (4.6, 20, 3.4, 0.92, 0.045), (2.3, 9.5, 1.9, 0.92, 0.055)]


@picture("mural-sea", 3, 3, 15, 1018, 320, 3.2)
def _():
    """the fishing ground: a canoe out for the day, what swims under it"""
    w, h = 1018, 320
    s = Pic("mural-sea/ref", w, h, "#8fc9cc", 2)
    X, Y = np.broadcast_to(s.X, (s.H, s.W)), np.broadcast_to(s.Y, (s.H, s.W))
    A = 8 * s.noise(40, 300)
    # the sky, a morning sun, clouds with flat feet
    s.paint(s.rect(-9, -9, w + 9, 96), [(0, "#4fa6b8"), (0.55, "#a9d8d2"), (1, "#f7e3b0")], 0, 0.99, 0, vary=0.05)
    d = np.hypot(X - 170, Y - 58)
    s.lay_over(np.exp(-(d / 74) ** 2) * (Y < 92), "#fbe7a4", 0.85)
    s.paint(s.oval(170, 58, 25), [(0, "#fbdc6a"), (1, "#ef9c33")], 0, 0.98, 0.6)
    for x, y, k in ((330, 40, 1.0), (585, 30, 1.35), (820, 46, 0.9), (960, 26, 0.8)):
        for i in range(9):
            a = s.r.uniform(-1, 1)
            s.paint(s.oval(x + 52 * k * a, y - 12 * k * (1 - a * a) * s.r.uniform(0.4, 1.2), 20 * k, 10 * k) * (Y < y + 3), "#f8f1e2", 0, 0.9, 1.2)
        s.paint(s.lines([[(x - 62 * k, y + 2), (x + 60 * k, y + 2)]], 4 * k), "#b9cfd2", 0, 0.8, 1.4)
    # the far shore: sand, huts, palms
    shore = [(680, 92), (760, 83), (860, 79), (950, 74), (1030, 70), (1030, 100), (680, 100)]
    s.paint(s.poly(shore), "#6f9a5a", 0, 0.97, 1.0)
    s.paint(s.poly([(700, 93), (1030, 84), (1030, 100), (690, 100)]), "#ecd59a", 0, 0.97, 1.0)
    for x, c in ((800, "#c0562c"), (826, "#e9e2cf"), (884, "#2f7f86"), (930, "#c0562c")):
        s.paint(s.rect(x, 76, x + 17, 87), "#ead9b4", 0, 0.98, 0.4)
        s.paint(s.poly([(x - 3, 77), (x + 8.5, 69), (x + 20, 77)]), c, 0, 0.98, 0.4)
        s.paint(s.rect(x + 6, 80, x + 10, 87), "#4a2f1e", 0, 0.98, 0.3)
    for x, g, l in ((782, 34, 6), (858, 40, -6), (908, 32, 5), (972, 46, 8), (996, 38, -7)):
        palm(s, x, 88, g, l, 17, leaf="#22603a", light="#5a9a4e", seed=x, w=1.6)
    # the sea in rows, light through the tops
    rows = [(96, 2.5, 64, 0.2, "#5fb0b0", "#2f8a98"), (112, 4.5, 92, 1.1, "#4aa5ab", "#1f7a90"), (134, 8, 126, 2.0, "#46a9ac", "#1a6b8a"), (158, 11, 152, 0.6, "#3fa2ab", "#0f4f7c")]
    tops = [crest(X, y, a, L, ph) for y, a, L, ph, _, _ in rows]

    def row(k):
        y, a, L, ph, li, de = rows[k]
        m = step(-0.5, 0.5, Y - tops[k])
        dep = np.clip((Y - tops[k]) / (7 + 2.4 * a), 0, 1)[..., None]
        s.rgb[:] = mix(s.rgb, mix(rgb(li), rgb(de), dep) * (1 + 0.05 * s.noise(3, 60, 1, 5, 0))[..., None], m[..., None])
        sl = np.degrees(np.arctan(np.gradient(tops[k], axis=1) * s.ss))
        A[:] = np.where((Y > tops[k] - 2) & (Y < tops[k] + 34), sl, A)
    for k in (0, 1):
        row(k)
    # the canoe
    def boat(q_):
        f = hull(q_, 452, 137, 356, 25, 31, 19, [(0, "#f1e7cf"), (0.22, "#c4281f"), (0.42, "#f0b52b"), (0.56, "#1c5f43"), (0.86, "#1b1a1d")])
        for i in range(23):
            x, y, a = f(0.10 + 0.80 * i / 22, 0.49)
            q_.paint(q_.poly([(x - 5.2, y), (x, y - 4), (x + 5.2, y), (x, y + 4)]), "#17325c" if i % 2 else "#f4ecd8", a, 0.97, 0.3)
        for i in range(21):
            x, y, a = f(0.12 + 0.76 * i / 20, 0.32)
            q_.paint(q_.poly([(x - 4, y + 2.6), (x, y - 2.8), (x + 4, y + 2.6)]), "#f4ecd8", a, 0.97, 0.3)
        for t, q, c in ((0.86, 48, "#c4281f"), (0.80, 34, "#1c5f43"), (0.12, 40, "#f0b52b")):
            x, y, _ = f(t, 0)
            q_.paint(q_.lines([[(x, y + 4), (x + 2, y - q)]], 1.6), "#3a2415", 90, 0.96, 0.4)
            q_.paint(q_.poly([(x + 2, y - q), (x + 2 - 21, y - q + 4 + 2), (x + 2 - 19, y - q + 12), (x + 1.4, y - q + 14)]), c, 10, 0.97, 0.6)
        man(q_, *f(0.17, 0.12)[:2], 62, "#e9e2d0", "#1f3558", arms=((0.30, -0.62), (0.36, -0.50)), lean=0.05, hat="#c9a14a")
        q_.paint(q_.lines([[(f(0.17, 0)[0] + 30, 60), (f(0.17, 0)[0] - 26, 148)]], 2.6), "#6b4423", 90, 0.96, 0.4)
        for t, c in ((0.33, "#d8a52a"), (0.43, "#b8322a"), (0.56, "#2f7f86"), (0.66, "#e07a2c")):
            x, y, _ = f(t, 0.25)
            man(q_, x, y, 58, c, arms=((0.33, -0.16), (0.27, -0.28)), lean=0.10, sit=True)
            q_.paint(q_.lines([[(x + 6, y - 22, 1.8), (x + 25, y + 9, 1.8), (x + 32, y + 21, 5.5)]]), "#7a4d28", 60, 0.96, 0.4)
        man(q_, *f(0.75, 0.1)[:2], 60, "#3d7a4b", "#7d1e22", arms=((0.34, -0.80), (0.30, -0.62)), lean=0.12)
        x, y, _ = f(0.75, 0)
        net = [(x + 20, y - 50), (x + 60, y - 62), (x + 92, y - 40), (x + 104, y - 6), (x + 88, y + 12)]
        q_.paint(q_.poly(net + [(x + 50, y - 20)]), "#dfe6da", 30, 0.45, 1.0)
        q_.paint(q_.lines([[(mix(net[0][0], a, t), mix(net[0][1], b, t) + 9 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 8)] for a, b in net[1:]] + [[(mix(net[0][0], a, t), mix(net[0][1], b, t)) for a, b in net[1:]] for t in (0.35, 0.6, 0.85)], 1.0), "#f3efe0", 30, 0.9, 0.4)
    boat(s)
    for k in (2, 3):
        row(k)
    # under the last row: deep water with the light falling in it
    dep = np.clip((Y - tops[3] - 20) / 150, 0, 1)[..., None]
    s.rgb[:] = mix(s.rgb, mix(rgb("#17698c"), rgb("#0a2c55"), dep), step(8, 40, Y - tops[3])[..., None])
    ray = np.clip(s.noise(18, 130, 1.0, 9, 68), 0, 2) * step(330, 170, Y) * step(10, 60, Y - tops[3])
    s.lay_over(ray * 0.20, "#7fd0c8")
    bed = 300 - 7 * np.sin(X / 71) - 5 * np.sin(X / 29 + 1)
    s.paint(step(-0.6, 0.6, Y - bed), [(0, "#c9a868"), (1, "#7d6a48")], 0, 0.97, 0.8)
    for x in (24, 40, 58, 640, 656, 676, 992, 975, 332, 344):
        g = s.r.uniform(34, 66)
        s.paint(s.lines([[(x + 9 * math.sin(3.4 * t + x), 306 - g * t, 6.5 * (1 - t) + 1) for t in np.linspace(0, 1, 14)]]), ("#1f6a4d", "#2f8a55", "#8a3a4a")[x % 3], 90, 0.95, 0.8)
    ms = [(218, 236, 214, -5, 1, "snapper"), (560, 206, 262, 3, -1, "barracuda"), (868, 232, 178, -8, -1, "parrot"), (424, 272, 108, 6, 1, "yellow"),
          (700, 268, 118, -4, 1, "tuna"), (790, 288, 92, 3, 1, "tuna"), (598, 262, 92, -10, 1, "tuna"), (60, 200, 92, 8, 1, "yellow"), (966, 188, 80, 10, -1, "yellow")]
    for x, y, L, t, fl, kind in ms:
        A[fish(s, x, y, L, t, fl, kind) > 0.5] = t
    p = brushed("mural-sea", s, A, "#6fa9ae", BRUSHES)
    # the small brush again, for what is looked at: the crew, the fish
    was = p.rgb.copy()
    boat(p)
    m = np.maximum(step(-0.8, 0.8, p.Y - crest(np.broadcast_to(p.X, (p.H, p.W)), *rows[2][:4]) + 0.8 * p.noise(3, 30)), 0.18)
    p.rgb = mix(p.rgb, was, m[..., None])
    for x, y, L, t, fl, kind in ms:
        fish(p, x, y, L, t, fl, kind, k=0.62)
    # foam, laid on last and thick
    PX_ = np.broadcast_to(p.X, (p.H, p.W))
    for k, (y, a, L, ph, _, _) in enumerate(rows):
        top = crest(PX_, y, a, L, ph)
        if k:
            foam = np.exp(-((p.Y - top - 0.4) / (0.8 + 0.12 * a)) ** 2) * np.clip(0.75 + 0.7 * p.noise(3, 30, 0.8, 3, 0), 0, 1.3)
            p.paint(step(0.35, 0.7, foam), "#f6f4ea", 0, 0.95, 0.9, thick=1.6)
            near = np.exp(-np.clip(p.Y - top, 0, None) / (0.55 * a)) * (p.Y > top)
            p.paint(step(0.75, 1.15, (p.noise(2.4, 16, 0.7, 2.4, 0) + 1.1) * near), "#dcefea", 0, 0.8, 0.6, thick=0.8)
    m = np.zeros((p.H, p.W), F32)
    for _ in range(46):
        np.maximum(m, p.ring(p.r.uniform(20, 1000), p.r.uniform(195, 290), p.r.uniform(1.2, 3.4), 0.9), out=m)
    p.paint(m, "#cfe9e6", 0, 0.75, 0.2)
    p.lettering("Nii Adotei Arts", "marker", 15, 902, 304, "#f4ecd8", shade=(1, 1, "#0a2036"), rag=0.6)
    edging(p)
    p.relief(0.62)
    return wall_wear(p, 1.0)


@picture("mural-sunset", 3, 3, 341, 1018, 320, 3.2)
def _():
    """the last canoes coming in"""
    w, h, hor = 1018, 320, 206
    s = Pic("mural-sunset/ref", w, h, "#f0873a", 2)
    X, Y = np.broadcast_to(s.X, (s.H, s.W)), np.broadcast_to(s.Y, (s.H, s.W))
    A = 7 * s.noise(50, 300)
    s.paint(s.rect(-9, -9, w + 9, hor + 2), [(0, "#27245a"), (0.26, "#6a2d72"), (0.50, "#c4404f"), (0.74, "#ee7a35"), (1, "#f9cb62")], 0, 1, 0, vary=0.05)
    sx = 610
    d = np.hypot(X - sx, (Y - 192) * 1.1)
    s.lay_over(np.exp(-(d / 150) ** 1.5) * (Y < hor + 1), "#fdd678", 0.75)
    cl = s.noise(14, 190, 1.4, 6, 2) + 0.35 * np.sin(Y / 13)
    band = step(0.55, 1.25, cl) * step(8, 40, Y) * step(hor, hor - 40, Y)
    s.lay_over(band, "#4a2456", 0.72)
    s.lay_over(np.clip(np.roll(band, -5 * s.ss // 2, 0) - band, 0, 1), "#ffb765", 0.9)
    s.paint(s.oval(sx, 190, 60) * (Y < hor), [(0, "#fff6cf"), (0.6, "#ffe08a"), (1, "#ffb443")], 0, 0.99, 0.5)
    sea = Y >= hor
    k = np.clip((Y - hor) / (h - hor), 0, 1)[..., None]
    base = mix(mix(rgb("#f09a4c"), rgb("#9c3a58"), np.clip(k * 2.0, 0, 1)), rgb("#2d1c4a"), np.clip(k * 1.7 - 0.55, 0, 1))
    s.rgb[:] = np.where(sea[..., None], base * (1 + 0.10 * s.noise(3, 50, 1, 7, 0))[..., None], s.rgb)
    way = np.abs(X - sx) / (36 + 1.25 * (Y - hor))
    dash = step(-0.1, 0.7, s.noise(2.2, 26, 0.8, 7, 0) + 1.3 * (1 - way))
    s.lay_over(np.where(sea, dash * step(1.35, 0.4, way), 0), "#ffe59a", 0.92)
    s.lay_over(step(0.9, 1.5, s.noise(2.6, 36, 0.8, 8, 0)) * sea, "#4b2150", 0.6)
    s.lay_over(step(1.1, 1.6, s.noise(2.6, 30, 0.8, 8, 0)) * sea, "#f3a35a", 0.7)
    ink = "#1c1226"
    # the canoes: dark against it, the crew at their paddles
    def boats(q_):
        for x, y, L, H, n in ((332, 236, 214, 13, 6), (800, 222, 128, 8, 4), (470, 214, 62, 4, 3), (930, 213, 44, 3, 2)):
            f = hull(q_, x, y, L, H, H * 1.7, H * 1.1, [(0, ink)])
            for i in range(n):
                a, b, _ = f(0.22 + 0.56 * i / max(1, n - 1), 0.3)
                man(q_, a, b, H * 2.7, ink, ink, ink, arms=((0.34, -0.16), (0.28, -0.26)), lean=0.12, sit=True)
                q_.paint(q_.lines([[(a + H * 0.2, b - H * 0.9, H * 0.10), (a + H * 1.5, b + H * 1.0, H * 0.16)]]), ink, 60, 0.97, 0.3)
            a, b, _ = f(0.10, 0.2)
            man(q_, a, b, H * 3.6, ink, ink, ink, arms=((0.30, -0.62), (0.34, -0.5)))
            q_.paint(q_.lines([[(a + H * 1.3, b - H * 3.2), (a - H * 1.0, b + H * 1.1)]], H * 0.14), ink, 90, 0.97, 0.3)
            q_.lay_over(np.exp(-((q_.Y - y - H * 0.5) / (H * 0.7)) ** 2) * (np.abs(q_.X - x) < L * 0.45) * np.clip(0.6 + 0.6 * q_.noise(2, 20, 0.7, 6, 0), 0, 1), ink, 0.7)
    boats(s)
    for x, y, q in ((700, 70, 13), (728, 84, 10), (752, 66, 9), (520, 92, 9), (496, 78, 11), (778, 92, 7), (420, 60, 8)):
        s.paint(s.lines([[(x - q, y - q * 0.10, 0.8), (x - q * 0.5, y - q * 0.45, 2.0), (x, y, 1.9), (x + q * 0.5, y - q * 0.50, 2.0), (x + q, y - q * 0.2, 0.8)]]), ink, 0, 0.97, 0.3)
    # the sand, wet and holding the sky
    top = 293 - 16 * np.sin(X / 205 + 0.5) - 5 * np.sin(X / 61)
    s.lay_over(step(-13, -2, Y - top) * step(3, -2, Y - top), "#ffd9a0", 0.85)
    s.paint(step(-0.8, 0.8, Y - top), [(0, "#a24a3f"), (0.4, "#4c2438"), (1, "#22142a")], 0, 0.98, 0.8)
    def shore(q_, light, w_):
        for x, y, g, l, r, sd in ((86, 322, 262, 66, 132, 3), (30, 322, 196, -34, 104, 8), (948, 322, 246, -78, 124, 5), (1000, 322, 170, 22, 92, 11)):
            palm(q_, x, y, g, l, r, ink, ink, light, 10, sd, w_)
        man(q_, 474, 306, 62, ink, ink, ink, arms=((0.22, -0.92), (-0.18, -0.52)))
        man(q_, 505, 307, 58, ink, ink, ink, arms=((-0.20, -0.60), (0.20, -0.46)), lean=-0.04)
        q_.paint(q_.oval(537, 303, 4.2), ink, 0, 0.98, 0.3)
    shore(s, "#5a2836", 6.2)
    p = brushed("mural-sunset", s, A, "#b45a4a", BRUSHES)
    boats(p)
    shore(p, "#40202f", 5.2)
    p.lettering("Nii Adotei Arts", "marker", 15, 878, 304, "#f3c27a", shade=(1, 1, "#160c1e"), rag=0.6)
    edging(p, "#5a1f2c", "#f3d08a")
    p.relief(0.62)
    return wall_wear(p, 0.9, cracks=1)


# ---------------------------------------------------------------------- the painted strakes of a Ga canoe
def tris(p: Pic, x0, x1, y0, y1, n, cols, up=1, wob=0.8):
    """a row of teeth, each its own two strokes"""
    w = (x1 - x0) / n
    j = lambda: p.r.normal() * wob
    for i in range(n):
        a, b = (y1, y0) if up > 0 else (y0, y1)
        p.paint(p.poly([(x0 + i * w + j(), a), (x0 + (i + 0.5) * w + j(), b + j()), (x0 + (i + 1) * w + j(), a)]), cols[i % len(cols)], 62 * up, 0.94, 0.9)


def band(p: Pic, y0, y1, c, x0=-9, x1=None, wob=0.7):
    x1 = p.w + 9 if x1 is None else x1
    t = np.linspace(x0, x1, 40)
    e = nd.gaussian_filter1d(p.r.standard_normal((2, 40)), 2.0, axis=1) * wob * 2.2
    p.paint(p.poly(list(zip(t, y0 + e[0])) + list(zip(t[::-1], y1 + e[1][::-1]))), c, 0, 0.94, 1.0, vary=0.07)


def diamond(p: Pic, x, y, rx, ry, cols, wob=0.7):
    for k, c in enumerate(cols):
        q = 1 - k / len(cols)
        j = lambda: p.r.normal() * wob
        p.paint(p.poly([(x - rx * q + j(), y + j()), (x + j(), y - ry * q + j()), (x + rx * q + j(), y + j()), (x + j(), y + ry * q + j())]), c, 45, 0.95, 0.9)


def ghana(p: Pic, x, y, w, h, star="#15130f"):
    """the flag, by hand"""
    for k, c in enumerate(("#c22a22", "#edb92b", "#12693f")):
        p.paint(p.rect(x - w / 2, y - h / 2 + h * k / 3, x + w / 2, y - h / 2 + h * (k + 1) / 3 + 0.6), c, 0, 0.95, 0.9)
    p.paint(p.star(x, y + 0.4, h * 0.185), star, 0, 0.96, 0.6)
    p.paint(np.clip(p.rect(x - w / 2 - 1.2, y - h / 2 - 1.2, x + w / 2 + 1.2, y + h / 2 + 1.2) - p.rect(x - w / 2 + 0.2, y - h / 2 + 0.2, x + w / 2 - 0.2, y + h / 2 - 0.2), 0, 1), star, 0, 0.93, 0.9)


def scallops(p: Pic, y, r, c, c2=None, x0=0, x1=None, gap=None):
    """waves as the canoe painters do them: half rings side by side"""
    x1 = p.w if x1 is None else x1
    gap = gap or r * 2
    for k in range(int((x1 - x0) / gap) + 2):
        x = x0 + k * gap + p.r.normal() * 0.5
        m = p.oval(x, y, r) * (p.Y < y + 0.5)
        p.paint(m, c, 0, 0.95, 0.9)
        if c2:
            p.paint(p.oval(x, y, r * 0.58) * (p.Y < y + 0.5), c2, 0, 0.95, 0.8)


def strake(name, ground, old, w=1018, h=110):
    """three planks of a canoe's side, painted every year over what was there"""
    p = plank(name, w, h, 0.95)
    p.paint(p.rect(-9, -9, w + 9, h + 9), old, 0, 0.82, 0, vary=0.12)
    p.paint(p.rect(-9, -9, w + 9, h + 9), ground, 1, 0.93, 0, vary=0.08)
    return p


def beached(p: Pic, seams=(37, 74), k=1.0, spots=1.72):
    """dragged up the sand every evening"""
    p.relief(0.55)
    p.fade(0.20)
    flaked(p, 1.2 * k, "#e6dcc4", spots, seams)
    for y in seams:
        q = p.Y - y - 0.5 * p.noise(60, 400)
        p.glaze(np.exp(-(q / 0.8) ** 2), "#120b06", 0.85)
        p.lay_over(np.exp(-((q - 1.8) / 0.7) ** 2), "#fff2d8", 0.16)
    p.scratch(46, 0.45, "#d9cdb4", 0.10)
    for y in seams:
        for x in np.arange(p.r.uniform(8, 30), p.w, 61):
            for s in (-5.5, 5.5):
                q = np.hypot(p.X - x, p.Y - y - s)
                p.lay_over(np.clip(1.6 - q / 1.5, 0, 1), "#3a1f12", 0.75)
                p.glaze(np.exp(-((p.X - x) / 1.3) ** 2) * np.exp(-np.clip(p.Y - y - s, 0, None) / 6) * (p.Y > y + s), "#8a4a22", 0.5)
    p.grime(0.42, 0.10)
    return p


@picture("canoe-1", 3, 3, 667, 1018, 110, (3.0, 0.324))
def _():
    p = strake("canoe-1", "#ecb92e", "#2c6a7a")
    band(p, -4, 17, "#b9231d")
    tris(p, 0, 1018, 1, 16.5, 46, ["#f3ead2", "#17140f"], 1)
    band(p, 17.5, 21, "#17140f")
    band(p, 88, 116, "#17478c")
    scallops(p, 113, 13, "#f3ead2", "#58a7c4")
    band(p, 85, 88.6, "#17140f")
    p.lettering("SEA NEVER DRY", "slab", p.fit("SEA NEVER DRY", "slab", 430, 44, 2), 509, 53, "#b9231d", shade=(3.4, 3.4, "#17140f"), line=(1.8, "#f3ead2"), hi="#ef9a80", ang=82, rag=1.0, track=2, loose=0.7)
    for s in (-1, 1):
        x = 509 + s * 268
        diamond(p, x, 53, 30, 27, ("#17140f", "#f3ead2", "#0f6b45", "#ecb92e", "#b9231d"))
        ghana(p, 509 + s * 346, 53, 64, 44)
        p.paint(p.star(509 + s * 409, 53, 18), "#17140f", 30, 0.95, 0.9)
        p.paint(p.star(509 + s * 409, 53, 11), "#f3ead2", 30, 0.95, 0.9)
        diamond(p, 509 + s * 468, 53, 30, 27, ("#17140f", "#b9231d", "#f3ead2", "#17478c"))
    return beached(p)


@picture("canoe-2", 3, 3, 783, 1018, 110, (3.0, 0.324))
def _():
    p = strake("canoe-2", "#e9e3d2", "#b0432c")
    band(p, -4, 20, "#1a5a9a")
    for k in range(52):
        x = 10 + k * 20
        p.paint(p.rect(x - 9.5, 1, x + 0.4, 9.6), "#f0ead8", 0, 0.94, 0.8)
        p.paint(p.rect(x + 0.4, 9.6, x + 10.3, 18.4), "#f0ead8", 0, 0.94, 0.8)
    band(p, 19, 22.6, "#b9231d")
    band(p, 87, 116, "#0f6b45")
    tris(p, 0, 1018, 89, 108, 40, ["#ecb92e", "#b9231d", "#ecb92e", "#f0ead8"], 1)
    band(p, 84, 87.4, "#17140f")
    p.lettering("NO HURRY IN LIFE", "bangers", p.fit("NO HURRY IN LIFE", "bangers", 440, 46, 3), 509, 53.5, "#153a72", shade=(3, 3, "#ecb92e"), hi="#7fb1d8", ang=80, rag=1.0, track=3, loose=0.7)
    fish(p, 196, 54, 128, -3, 1, "snapper")
    fish(p, 822, 54, 128, 3, -1, "parrot")
    for x in (62, 956):
        # the eye that sees the shoal
        p.paint(p.oval(x, 53, 34, 22), "#17140f", 0, 0.96, 0.8)
        p.paint(p.oval(x, 53, 30, 18), "#f4eedd", 0, 0.96, 0.8)
        p.paint(p.oval(x, 53, 16), "#1a5a9a", 0, 0.96, 0.7)
        p.paint(p.oval(x, 53, 8), "#17140f", 0, 0.97, 0.5)
        p.paint(p.oval(x - 5, 48, 3), "#ffffff", 0, 0.97, 0.4)
    for x in (112, 906, 272, 746):
        p.paint(p.star(x, 53, 11), "#b9231d", 30, 0.95, 0.9)
    return beached(p, k=1.15, spots=1.62)


@picture("canoe-3", 3, 3, 899, 1018, 110, (3.0, 0.324))
def _():
    p = strake("canoe-3", "#0f5f43", "#d9a72e")
    band(p, -4, 15, "#17140f")
    tris(p, 0, 1018, 0, 14, 60, ["#ecb92e", "#f0ead8", "#b9231d"], -1)
    band(p, 15, 18.6, "#f0ead8")
    band(p, 90, 116, "#b9231d")
    for k in range(32):
        diamond(p, 16 + k * 32, 100.5, 14, 8.4, ("#17140f", "#f0ead8", "#1a5a9a" if k % 2 else "#0f6b45"))
    band(p, 87, 90.4, "#ecb92e")
    p.lettering("GOD'S TIME IS BEST", "slab", p.fit("GOD'S TIME IS BEST", "slab", 520, 44, 1), 509, 53, "#f3ead2", shade=(3.2, 3.2, "#17140f"), hi="#ffffff", ang=82, rag=1.0, track=1, loose=0.7)
    for s in (-1, 1):
        x = 509 + s * 316
        for k in range(16):
            a = k * math.pi / 8
            p.paint(p.poly([(x + 14 * math.cos(a - 0.16), 53 + 14 * math.sin(a - 0.16)), (x + 29 * math.cos(a), 53 + 29 * math.sin(a)), (x + 14 * math.cos(a + 0.16), 53 + 14 * math.sin(a + 0.16))]), "#ecb92e", math.degrees(a), 0.95, 0.8)
        p.paint(p.oval(x, 53, 15), "#e07a2c", 0, 0.96, 0.8)
        p.paint(p.oval(x, 53, 9), "#f6d65a", 0, 0.96, 0.8)
        ghana(p, 509 + s * 392, 53, 64, 42)
        diamond(p, 509 + s * 466, 53, 28, 27, ("#17140f", "#ecb92e", "#b9231d", "#f0ead8"))
    return beached(p, k=1.05, spots=1.68)


# ---------------------------------------------------------------------- the sponsors' boards, and what hangs about a beach bar
def vinyl(p: Pic, holes=(), fade=0.16, lift=1.0, foot=0.22):
    """a printed panel outdoors: sun, scratches, its edge lifting, dirt under the screws"""
    sunk(p, fade)
    d = np.minimum(np.minimum(p.X, p.w - p.X), np.minimum(p.Y, p.h - p.Y)) * np.ones((p.H, p.W), F32)
    n1, n2, n3 = p.noise(3, 30, 0.9), p.noise(1.2, 7, 0.5), p.noise(40, 300)
    c = step(0.3, -0.3, d - 0.4 - 1.1 * lift * np.clip(n3, 0, 3) - 1.0 * lift * np.clip(n1 - 0.6, 0, 3) + 0.3 * n2)
    p.chip(c, rgb("#a9a59b") * (0.95 + 0.06 * n2)[..., None], "#e9e5da", 0.35, 0.3)
    p.scratch(40, 0.28, "#e9e5da", 0.10)
    p.scratch(16, 0.25, "#1a1712", 0.06)
    q = p.noise(26, 240, 1.5) * 6 * p.ss
    gy, gx = np.gradient(q)
    p.rgb *= (1 + np.clip((gx * 0.55 + gy * 0.8) * 0.16, -0.09, 0.09))[..., None]
    p.grime(foot, 0.055)
    for x, y in holes:
        p.screw(x, y, 3.0)
    return p


@picture("board-happybrother", 4, 12, 4, 1000, 190, (2.4, 0.456))
def _():
    p = Pic("board-happybrother", 1000, 190, "#14110c")
    name = "bbv_happybrother.jpeg"
    # the glow behind him, the lattice of the label in the black
    d = np.hypot((p.X - 905) / 300, (p.Y - 80) / 170)
    p.lay_over(np.exp(-(d / 0.75) ** 2), "#7a5a12", 0.85)
    u, v = (p.X + p.Y) / 15, (p.X - p.Y) / 15
    lat = np.maximum(step(0.10, 0.04, np.abs((u % 1) - 0.5)), step(0.10, 0.04, np.abs((v % 1) - 0.5)))
    p.lay_over(lat * step(700, 420, p.X), "#c79a2a", 0.10)
    # the photograph: he and his glass, faded into the board on the left
    im = art(name, (232, 188, 864, 800))
    x0, k = 804, 190 / 612
    U, V = np.broadcast_to((p.X - x0) / k + 232, (p.H, p.W)), np.broadcast_to(p.Y / k + 188, (p.H, p.W))
    m = np.maximum(step(400, 520, U), step(566, 592, V) * step(232, 250, U)) * (1 - step(640, 700, U) * step(236, 206, V))
    lay_photo(p, im, x0, 0, 1000, 190, m.astype(F32))
    # the gold band along the foot, and the bottle standing on it
    g = p.poly([(0, 146), (1000, 136), (1000, 190), (0, 190)]) * (1 - m * step(560, 600, U) * 0.0)
    keep = p.rgb.copy()
    p.paint(g, [(0, "#f2c42f"), (1, "#d99f14")], 0, 1.0, 0.1, vary=0.01, hair=0.0)
    p.rgb = mix(p.rgb, keep, (m * step(600, 640, V) * 0.0)[..., None])
    p.paint(p.lines([[(0, 144.5), (1000, 134.5)]], 1.6), "#f7e3a0", 0, 0.98, 0.1, hair=0.0)
    b = art(name, (60, 590, 330, 1092))
    kb = 176 / 502
    t = np.linspace(0, 1, 12)
    left = [(121, 596), (120, 640), (121, 682), (121, 716)] + [(121 - 53 * a ** 0.62, 716 + 74 * (1 - math.sqrt(max(0, 1 - a ** 2.2)))) for a in t[1:]] + [(68, 1058), (74, 1076), (90, 1084)]
    right = [(190, 596), (191, 640), (190, 682), (190, 716)] + [(190 + 52 * a ** 0.62, 716 + 74 * (1 - math.sqrt(max(0, 1 - a ** 2.2)))) for a in t[1:]] + [(242, 1000), (230, 1064), (222, 1080), (206, 1084)]
    glass = [(224, 990), (234, 1000), (260, 1004), (290, 994), (304, 988), (296, 1050), (292, 1080), (280, 1084), (236, 1084), (228, 1050)]
    bx, by = 36, 9
    to = lambda q: [(bx + (x - 60) * kb, by + (y - 590) * kb) for x, y in q]
    m = np.maximum(p.poly(to(left + right[::-1])), p.poly(to(glass)))
    p.glaze(np.exp(-((p.Y - 184) / 4.0) ** 2) * step(30, 45, p.X) * step(150, 118, p.X), "#3a2606", 0.7)
    lay_photo(p, b, bx, by, bx + 270 * kb, by + 502 * kb, nd.gaussian_filter(m, 0.5 * p.ss))
    # the name, cut from the brand's own poster: gold on black, so the lighter of the two
    w = art(name, (56, 58, 808, 216))
    a = np.zeros((p.H, p.W, 3), F32)
    q = Pic("t", 1000, 190, "#000000")
    lay_photo(q, w, 150, 6, 150 + 610, 6 + 610 * 158 / 752)
    lum = q.rgb.max(-1)
    sat = q.rgb[..., 0] - q.rgb[..., 2]
    p.lay_over(step(0.16, 0.42, sat) * step(0.25, 0.45, lum), q.rgb)
    p.lettering("MAXIMUM POWER  •  MAXIMUM STAMINA  •  TOTAL VITALITY", "bebas", p.fit("MAXIMUM POWER  •  MAXIMUM STAMINA  •  TOTAL VITALITY", "bebas", 610, 25, 1), 462, 166, "#17130c", track=1, rag=0.15, turn=0.57)
    return vinyl(p, ((8, 10), (992, 10), (8, 180), (992, 180), (500, 182)), 0.14)


@picture("board-chale", 4, 12, 200, 1000, 190, (2.4, 0.456))
def _():
    """the brewery's sign, but by the local sign painter: ply, two coats of red, everything by hand"""
    p = plank("board-chale", 1000, 190, 0.9)
    p.paint(p.rect(-9, -9, 1009, 199), "#3f6f80", 0, 0.85, 0, vary=0.1)
    p.paint(p.rect(-9, -9, 1009, 199), "#9c151c", 1, 0.95, 0, vary=0.09)
    p.paint(np.clip(p.rect(6, 6, 994, 184, 6) - p.rect(11, 11, 989, 179, 4), 0, 1), "#e0ae3a", 0, 0.94, 0.9)
    # the medallion: sun, rays, two palms
    x, y = 118, 95
    p.paint(p.oval(x, y, 98, 78), "#e0ae3a", 0, 0.96, 0.9)
    f = p.oval(x, y, 91, 71)
    p.paint(f, "#f3e6c6", 0, 0.96, 0.9)
    for k in range(15):
        a = math.pi + (k + 0.5) * math.pi / 15
        p.paint(p.poly([(x, 112), (x + 110 * math.cos(a - 0.062), 112 + 110 * math.sin(a - 0.062)), (x + 110 * math.cos(a + 0.062), 112 + 110 * math.sin(a + 0.062))]) * f, "#efb93f", math.degrees(a), 0.92, 0.9)
    p.paint(p.oval(x, 112, 30) * (p.Y < 112), [(0, "#f4a52a"), (1, "#d9481a")], 0, 0.96, 0.9)
    p.paint(p.rect(0, 112, 260, 190) * f, "#1f6f8a", 0, 0.95, 0.9)
    for k in range(4):
        p.paint(p.lines([[(x - 88 + 11 * i, 120 + 11 * k + 2.4 * math.sin(i * 1.15 + k * 1.7)) for i in range(17)]], 2.4) * f, "#cfe6e2", 0, 0.9, 0.9)
    for s, h in ((-1, 62), (1, 52)):
        palm(p, x + s * 60, 122, h, s * 9, 36, seed=4 + s, w=3.0)
    m = p.lettering("CHALE", "anton", p.fit("CHALE", "anton", 372, 96, 7), 432, 74, [(0, "#fdf6e4"), (1, "#ecd9ab")], shade=(5, 5, "#3d060a"), line=(1.6, "#e0ae3a"), ang=84, rag=0.9, track=7, loose=0.5)
    p.lettering("LAGER", "slab", 56, 742, 52, "#f0c04a", shade=(3, 3, "#3d060a"), ang=84, rag=0.9, track=2, loose=0.5)
    p.lettering("BEER", "slab", 56, 742, 105, "#f0c04a", shade=(3, 3, "#3d060a"), ang=84, rag=0.9, track=6, loose=0.5)
    band(p, 137, 170, "#f3e6c6", 236, 868)
    p.lettering("BREWED IN CHALE CITY  *  SOLD HERE ICE COLD", "caveat", p.fit("BREWED IN CHALE CITY  *  SOLD HERE ICE COLD", "caveat", 590, 24, 1), 552, 154, "#7d1016", ang=84, rag=0.8, track=1, loose=0.4)
    # a cold glass of it
    gx, top = 926, 34
    p.paint(p.poly([(gx - 36, top), (gx + 36, top), (gx + 26, 166), (gx - 26, 166)]), "#f3e6c6", 88, 0.6, 1.0)
    p.paint(p.poly([(gx - 32, top + 26), (gx + 32, top + 26), (gx + 22, 159), (gx - 22, 159)]), [(0, "#f3b52c"), (0.6, "#dd8a1a"), (1, "#a95a10")], 88, 0.97, 0.9)
    p.paint(p.lines([[(gx - 22, top + 40, 5), (gx - 15, 150, 3)]]), "#fbdc8a", 88, 0.8, 1.2)
    p.paint(p.lines([[(gx + 20, top + 44, 3), (gx + 14, 146, 2)]]), "#8a4a0e", 88, 0.7, 1.2)
    fo = np.zeros((p.H, p.W), F32)
    for dx, dy, q in ((-30, 0, 13), (-14, -8, 15), (5, -10, 16), (23, -5, 14), (34, 4, 10), (-36, 8, 9), (0, 6, 22), (18, 10, 14), (-20, 10, 14), (-30, 22, 7), (-30, 32, 4)):
        fo = np.maximum(fo, p.oval(gx + dx, top + 8 + dy, q, q * 0.86))
    p.paint(fo, [(0, "#ffffff"), (1, "#e9dcb8")], 20, 0.97, 1.0, thick=1.3)
    for _ in range(20):
        a, b = p.r.uniform(-19, 19), p.r.uniform(75, 150)
        p.paint(p.oval(gx + a, b, p.r.uniform(1, 2)), "#fbe7a8", 0, 0.8, 0.4)
    p.relief(0.55)
    p.fade(0.18)
    flaked(p, 1.1, spots=1.85, seams=())
    p.scratch(30, 0.35, "#e6dcc4", 0.10)
    p.grime(0.34, 0.09)
    for a in (18, 340, 660, 982):
        for b in (12, 178):
            p.screw(a, b, 3.0)
    return p


def lit_panel(name, stops) -> Pic:
    """the header of a drinks fridge: a print behind acrylic, in a black frame"""
    p = Pic(name, 330, 100, "#ffffff")
    p.paint(p.rect(-9, -9, 339, 109), stops, 0, 1, 0, vary=0.0, hair=0.0)
    return p


def fridge(p: Pic, fade=0.10):
    p.t[:] = 0
    sunk(p, fade)
    e = np.minimum(np.minimum(p.X, p.w - p.X), np.minimum(p.Y, p.h - p.Y)) * np.ones((p.H, p.W), F32)
    p.glaze(np.exp(-np.clip(e - 4, 0, None) / 7), "#b8a06a", 0.35)
    p.scratch(18, 0.22, "#f4f2ea", 0.16)
    n = p.noise(3, 40)
    p.lay_over(np.clip(1 - (p.h - p.Y) / 26, 0, 1) ** 1.5 * np.clip(0.5 + 0.5 * n, 0, 1), "#cdbf9f", 0.35)
    f = step(4.4, 3.8, e)
    p.lay_over(f, rgb("#1b1b1c") * (1 + 0.25 * (p.Y < 4.4) + 0.12 * p.noise(2, 20) * 0.5)[..., None])
    p.glaze(np.exp(-((e - 5.0) / 0.9) ** 2), "#000000", 0.5)
    p.grime(0.08, 0.04)
    return p


@picture("head-chale", 4, 11, 396, 330, 100, 0.6)
def _():
    p = lit_panel("head-chale", [(0, "#c81a20"), (0.5, "#a01219"), (1, "#6d0a10")])
    for k in range(24):
        a = math.pi + (k + 0.5) * math.pi / 24
        p.lay_over(p.poly([(74, 60), (74 + 400 * math.cos(a - 0.03), 60 + 400 * math.sin(a - 0.03)), (74 + 400 * math.cos(a + 0.03), 60 + 400 * math.sin(a + 0.03))]), "#ef8a2c", 0.16)
    a = label("chale-lager")
    im = Image.fromarray((a[..., :3] * 255).astype(np.uint8))
    m = stamp_at(p, a[..., 3], 58, 50, 94)
    p.glaze(nd.gaussian_filter(np.roll(m, (2 * p.ss, 2 * p.ss), (0, 1)), 1.6 * p.ss), "#2a0406", 0.6)
    h = 94 * a.shape[0] / a.shape[1]
    lay_photo(p, im, 58 - 47, 50 - h / 2, 58 + 47, 50 + h / 2, m)
    for q, c in ((1.8, "#4a060b"), (0, None)):
        w = p.words("CHALE", "anton", p.fit("CHALE", "anton", 196, 46, 3), 215 + q, 41 + q, track=3)
        flat(p, w, c or [(0, "#ffffff"), (0.55, "#fbf0d4"), (1, "#e9c878")])
    flat(p, p.words("ICE COLD LAGER", "bebas", 20, 215, 79, track=2.8), "#f0c04a")
    return fridge(p)


@picture("head-kola", 4, 347, 396, 330, 100, 0.6)
def _():
    p = lit_panel("head-kola", [(0, "#e0141c"), (0.55, "#c20d15"), (1, "#8c070d")])
    for k, (y, a, w, c, o) in enumerate(((70, 15, 15, "#ffffff", 0.92), (79, 14, 6, "#ffffff", 0.55), (59, 15, 4, "#ff8f8a", 0.5))):
        pts = [(330 * t, y + a * math.sin(t * 5.0 + 0.5) - 10 * t) for t in np.linspace(-0.05, 1.05, 60)]
        p.lay_over(p.poly(pts + [(x, y2 + w * (0.25 + 0.75 * math.sin(math.pi * min(1, max(0, x / 330))))) for x, y2 in pts[::-1]]), c, o)
    a = label("kola-glass")
    m = logo((a[..., 3] * (a[..., :3].mean(-1) > 0.5))[:int(a.shape[0] * 0.635)].astype(F32))
    s = stamp_at(p, m, 165, 47, 228)
    out = nd.maximum_filter(s, int(2 * 1.6 * p.ss) + 1)
    flat(p, np.roll(out, (int(1.2 * p.ss), int(1.2 * p.ss)), (0, 1)), "#5a0308")
    flat(p, s, [(0, "#ffffff"), (1, "#e6e2da")])
    flat(p, p.words("ICE", "anton", 20, 40, 24, track=2, skew=0.14), "#ffffff", 0.95)
    flat(p, p.words("COLD", "anton", 20, 46, 45, track=2, skew=0.14), "#ffffff", 0.95)
    return fridge(p, 0.12)


@picture("head-belvik", 4, 683, 396, 330, 100, 0.6)
def _():
    p = lit_panel("head-belvik", [(0, "#0a2a86"), (1, "#1e5fc4")])
    a = label("water-500")
    h, w = a.shape[:2]
    c = a[:, int(w * 0.125):int(w * 0.875), :3].copy()
    c[int(h * 0.92):] = c[int(h * 0.90):int(h * 0.90) + 1].mean(1, keepdims=True)      # (its small print would be mirrored at the sides)
    n = c.shape[1]
    e = int(n * 0.17)                                   # beside the word there is only water: run it on to both sides
    need = int(h * 3.3)
    side = (need - n) // 2 + 2
    L, R = c[:, :e], c[:, -e:]
    tile = lambda q: np.concatenate([q if k % 2 else q[:, ::-1] for k in range(side // e + 2)], 1)
    ext = np.concatenate([tile(L[:, ::1])[:, -side:], c, tile(R)[:, :side]], 1)
    ext = ext[:, (ext.shape[1] - need) // 2:(ext.shape[1] - need) // 2 + need]
    lay_photo(p, Image.fromarray((np.clip(ext, 0, 1) * 255).astype(np.uint8)), 0, 0, 330, 100)
    return fridge(p, 0.12)


def surf(name) -> tuple[Pic, np.ndarray]:
    """a board's outline seen from above, and how far inside it each place is"""
    p = Pic(name, 128, 500, "#e9e2cc")
    pts = {"surf-1": ((0, 0), (0.012, 0.20), (0.05, 0.47), (0.12, 0.70), (0.25, 0.90), (0.42, 1.0), (0.58, 0.99), (0.75, 0.88), (0.89, 0.67), (0.965, 0.47), (0.99, 0.37), (1.0, 0.27)),
           "surf-2": ((0, 0), (0.008, 0.26), (0.035, 0.52), (0.09, 0.74), (0.20, 0.92), (0.36, 1.0), (0.55, 0.99), (0.75, 0.90), (0.90, 0.72), (0.97, 0.55), (0.995, 0.44), (1.0, 0.38)),
           "surf-3": ((0, 0), (0.02, 0.17), (0.07, 0.43), (0.16, 0.68), (0.32, 0.92), (0.48, 1.0), (0.62, 0.95), (0.78, 0.75), (0.90, 0.46), (0.97, 0.20), (1.0, 0.02))}[name]
    t = np.linspace(0, 1, 260)
    w = nd.gaussian_filter1d(np.interp(t, *zip(*pts)), 3.0, mode="nearest") * 61
    w[0] = 0
    y = 3 + 494 * t
    m = p.poly(list(zip(64 - w, y)) + list(zip(64 + w[::-1], y[::-1])))
    p.cut(m)
    d = (nd.distance_transform_edt(np.pad(m > 0.5, 1))[1:-1, 1:-1] / p.ss).astype(F32)
    return p, d


def surfed(p: Pic, d, resin="#d9c48a", wax=(0.40, 0.86)):
    """foam gone yellow, the stringer, the rounded rails, wax with sand in it, dings filled in with whatever there was"""
    line = np.exp(-((p.X - 64) / 0.75) ** 2) * np.ones((p.H, 1), F32)
    p.lay_over(line, "#7a5230", 0.75)
    p.glaze(np.ones((p.H, p.W), F32) * (0.10 + 0.05 * p.noise(20, 200)), resin, 1.0)
    gy, gx = np.gradient(nd.gaussian_filter(d, 1.5 * p.ss))
    face = (gx * 0.55 + gy * 0.8) * p.ss
    p.rgb *= (1 + 0.34 * face * np.exp(-np.clip(d, 0, None) / 6.5) - 0.24 * np.exp(-np.clip(d, 0, None) / 1.6))[..., None]
    y = p.Y / p.h
    n1, n2 = p.noise(2.0, 14, 0.7), p.noise(1.1, 5, 0.4)
    w = step(wax[0] - 0.03, wax[0] + 0.05, y) * step(wax[1] + 0.03, wax[1] - 0.05, y) * step(5, 16, d + 4 * p.noise(12, 80)) * np.clip(0.42 + 0.34 * n1 + 0.20 * n2, 0, 1)
    p.lay_over(w, "#cfc3a4", 0.62)
    p.glaze(w * step(0.6, 1.6, n2), "#8a7350", 0.5)
    r = p.r
    for _ in range(26):                                # heel dents
        x, y0, q = r.uniform(26, 102), r.uniform(60, 470), r.uniform(1.6, 4)
        e = np.hypot(p.X - x, (p.Y - y0) * 0.9)
        p.rgb *= (1 + 0.10 * np.exp(-((e - q) / 1.0) ** 2) * np.clip(((p.X - x) * 0.55 + (p.Y - y0) * 0.8) / q, -1, 1))[..., None]
    for _ in range(4):                                 # dings on the rail
        a = r.uniform(0.06, 0.95)
        k = int(a * p.H)
        xs = np.flatnonzero(p.a[min(k, p.H - 1)] > 0.5)
        if len(xs) < 9:
            continue
        x, y0 = (xs[0] if r.random() < 0.5 else xs[-1]) / p.ss, a * p.h
        e = np.hypot(p.X - x, (p.Y - y0) * 0.6) + 1.2 * n1 + 0.5 * n2
        q = r.uniform(3.0, 6.5)
        p.lay_over(step(q + 3.5, q + 2.5, e), "#efe8d2", 0.85)
        p.lay_over(step(q + 0.4, q - 0.4, e), rgb("#b08a4a") * (1 + 0.12 * n2)[..., None], 0.9)
    p.scratch(26, 0.35, "#fbf7ea", 0.45)
    p.scratch(12, 0.30, "#4a3a28", 0.3)
    p.grime(0.16, 0.05)
    return p


@picture("surf-1", 4, 6, 502, 128, 500, (0.5, 1.95))
def _():
    """cream, with the three stripes everybody painted in 1974"""
    p, d = surf("surf-1")
    for x, w, c in ((24, 9, "#b8401f"), (35, 9, "#df7f27"), (46, 9, "#edb93c")):
        t = np.linspace(0, 1, 40)
        run = [(x + 62 * np.clip((q - 0.62) / 0.38, 0, 1) ** 1.7, 500 * q) for q in t]
        p.paint(p.lines([run], w), c, 90, 0.98, 0.35, vary=0.03, hair=0.4)
    p.paint(p.oval(84, 128, 23), "#b8401f", 0, 0.98, 0.3, hair=0.4)
    p.paint(p.oval(84, 128, 19.5), "#f3e9cf", 0, 0.98, 0.3, hair=0.4)
    palm(p, 82, 142, 24, 3, 12, "#5a2f18", "#1f5a4a", "#1f5a4a", seed=2, w=1.6)
    p.paint(arc_words(p, "LABADI SURF CLUB", "bebas", 11, 84, 128, 28.5, -90, 1.0), "#b8401f", 0, 0.97, 0.2)
    p.relief(0.25)
    return surfed(p, d)


@picture("surf-2", 4, 140, 502, 128, 500, (0.5, 1.95))
def _():
    """tinted resin, a strip of kente laid in the glass"""
    p, d = surf("surf-2")
    n = p.noise(14, 170, 1.4, 2.5, 80)
    a = 0.5 + 0.5 * np.sin(n * 2.4 + p.Y / 95)
    p.rgb[:] = mix(mix(rgb("#0f6f7c"), rgb("#2fa3a0"), a[..., None]), rgb("#dfe9d8"), (step(0.90, 0.99, np.sin(n * 5.0 + p.Y / 70)) * 0.5)[..., None])
    p.paint(p.rect(0, -9, 128, 74), "#efe7d0", 0, 0.98, 0.5, hair=0.4)
    k = DRAW["kente"]()[..., :3].astype(F32) / 255
    k = np.concatenate([np.concatenate([k, k], 1)] * 2, 0)
    s = np.asarray(Image.fromarray((k[:, 0:250] * 255).astype(np.uint8)).resize((p.W, round(p.W * 2)), Image.LANCZOS), F32) / 255
    y0, y1 = round(300 * p.ss), round(392 * p.ss)
    p.rgb[y0:y1] = s[:y1 - y0] * 0.96
    for y in (74, 299, 393):
        p.paint(p.rect(-9, y - 1.6, 140, y + 1.6), "#15130f", 0, 0.98, 0.4, hair=0.4)
    p.paint(p.words("CHALE", "anton", 38, 64, 118, track=2, turn=0), "#efe7d0", 0, 0.95, 0.3, hair=0.4)
    p.relief(0.25)
    return surfed(p, d, "#e6d7a4", (0.42, 0.60))


@picture("surf-3", 4, 274, 502, 128, 500, (0.5, 1.95))
def _():
    """airbrushed: red, gold, green, the star"""
    p, d = surf("surf-3")
    y = np.broadcast_to(p.Y / 500 + 0.010 * p.noise(10, 120), (p.H, p.W))
    st = [(0.0, "#a81f1c"), (0.24, "#c22c1f"), (0.35, "#e2701f"), (0.44, "#efb92e"), (0.56, "#efb92e"), (0.65, "#8fa83a"), (0.74, "#1f7a45"), (1.0, "#0f5535")]
    c = np.stack([rgb(q[1]) for q in st])
    p.rgb[:] = np.stack([np.interp(y.ravel(), [q[0] for q in st], c[:, i]).reshape(y.shape) for i in range(3)], -1)
    spray = p.noise(1.0, 3.0, 0.1)
    p.rgb *= (1 + 0.035 * spray)[..., None]
    p.lay_over(step(3.2, 2.0, d) * step(1.0, 2.0, d), "#15130f", 0.85)
    p.paint(p.star(64, 250, 40), "#15130f", 0, 0.98, 0.3, hair=0.3)
    p.paint(p.words("ONE SEA", "marker", 21, 64, 322, turn=0), "#15130f", 0, 0.95, 0.4, hair=0.4)
    p.relief(0.25)
    return surfed(p, d, "#f0e2b4", (0.56, 0.84))


@picture("dartboard", 4, 714, 502, 300, 300, 0.45)
def _():
    p = Pic("dartboard", 300, 300, "#191715", 4)
    x = y = 150.0
    p.cut(p.oval(x, y, 149))
    X, Y = np.broadcast_to(p.X - x, (p.H, p.W)), np.broadcast_to(p.Y - y, (p.H, p.W))
    r, t = np.hypot(X, Y), (np.degrees(np.arctan2(X, -Y)) + 9) % 360
    k = 149 / 225.5                                     # final px a mm
    i = np.floor(t / 18).astype(int)
    sis = 0.55 * p.noise(1.0, 3.2, 0.2) + 0.45 * p.noise(2.0, 14, 0.6)
    cols = {"cream": "#d8c79c", "black": "#211e1b", "red": "#a8272a", "green": "#24663f"}
    c = np.empty((p.H, p.W, 3), F32)
    c[:] = rgb("#1d1a18")
    odd = (i % 2 == 0)
    put = lambda m, q: np.copyto(c, np.broadcast_to(rgb(cols[q]), c.shape), where=np.broadcast_to(m[..., None], c.shape))
    bed = r < 170 * k
    put(bed & odd, "black")
    put(bed & ~odd, "cream")
    for a, b in ((99, 107), (162, 170)):
        ring = (r > a * k) & (r < b * k)
        put(ring & odd, "red")
        put(ring & ~odd, "green")
    put(r < 15.9 * k, "green")
    put(r < 6.35 * k, "red")
    c *= (1 + 0.13 * sis)[..., None]
    # what ten thousand darts do: worn pale round the treble twenty, the bull, the nineteen
    hit = np.zeros_like(r)
    for a, q, n, s in ((0, 103, 240, 9), (0, 60, 90, 22), (198, 103, 110, 11), (0, 5, 130, 9), (72, 166, 40, 10), (270, 130, 60, 40), (120, 80, 60, 45), (-54, 166, 40, 12)):
        for _ in range(n):
            u, v = p.r.normal(0, s * 0.9), p.r.normal(0, s)
            hx, hy = (q * math.sin(math.radians(a)) + u) * k, (-q * math.cos(math.radians(a)) + v) * k
            yy, xx = int((y + hy) * p.ss), int((x + hx) * p.ss)
            hit[max(0, yy - 1):yy + 2, max(0, xx - 1):xx + 2] += 1
    worn = np.clip(nd.gaussian_filter(hit, 5 * p.ss) * 26, 0, 1) * bed
    c = mix(c, rgb("#b59b6c") * (1 + 0.16 * sis)[..., None], (worn * 0.55)[..., None])
    c = mix(c, rgb("#0e0b09"), (np.clip(nd.gaussian_filter(hit, 0.35 * p.ss) * 1.6, 0, 1) * bed * 0.85)[..., None])
    p.rgb[:] = c
    # the black surround and its ring of numbers, bent out of wire
    p.rgb *= (1 + (r > 170 * k) * (0.10 * p.noise(2, 20)))[..., None]
    p.lay_over(np.exp(-((r - 147.5) / 1.6) ** 2), "#6a6862", 0.8)
    wire = np.zeros((p.H, p.W), F32)
    for q in (6.35, 15.9, 99, 107, 162, 170):
        wire = np.maximum(wire, np.clip((0.42 - np.abs(r - q * k)) * p.ss + 0.5, 0, 1))
    side = np.abs(((t / 18 + 0.5) % 1) - 0.5) * 18 * math.pi / 180 * r
    wire = np.maximum(wire, np.clip((0.42 - side) * p.ss + 0.5, 0, 1) * (r > 15.9 * k) * (r < 172 * k))
    num = np.zeros((p.H, p.W), F32)
    for j, n in enumerate((20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5)):
        a = math.radians(18 * j)
        turn = -18 * j if not 90 < 18 * j < 270 else -18 * j + 180
        num = np.maximum(num, p.words(str(n), "jakarta", 21, x + 199 * k * math.sin(a), y - 199 * k * math.cos(a), turn=turn))
    num = np.clip(num - nd.minimum_filter(num, int(2 * 1.15 * p.ss) + 1), 0, 1)
    wire = np.maximum(wire, num)
    wire = np.maximum(wire, np.clip((0.5 - np.abs(r - 181 * k)) * p.ss + 0.5, 0, 1))
    p.glaze(np.roll(wire, (int(0.8 * p.ss), int(0.8 * p.ss)), (0, 1)), "#000000", 0.7)
    p.lay_over(wire, rgb("#b9b6ab") * (1 + 0.14 * p.noise(2, 24))[..., None], 0.95)
    p.lay_over(wire * step(0.8, 1.6, p.noise(5, 60)), "#8a4b22", 0.8)
    p.grime(0.10, 0.07)
    return p


@picture("clock", 4, 714, 808, 210, 210, 0.35)
def _():
    p = Pic("clock", 210, 210, "#1a1712", 4)
    x = y = 105.0
    p.cut(p.oval(x, y, 104))
    X, Y = np.broadcast_to(p.X - x, (p.H, p.W)), np.broadcast_to(p.Y - y, (p.H, p.W))
    r = np.hypot(X, Y)
    lit = np.clip(-(X * 0.55 + Y * 0.8) / np.maximum(r, 1), -1, 1)
    # the rim: gold plastic, round, its lacquer going
    q = (r - 96) / 8
    p.rgb[:] = rgb("#c08f28") * (0.92 + 0.42 * lit * np.clip(q * 1.6, -1, 1) + 0.03 * p.noise(2, 20))[..., None]
    face = p.oval(x, y, 88.5)
    p.lay_over(face, rgb("#f2e7c6") * (1 + 0.015 * p.noise(6, 80))[..., None])
    p.glaze(face * np.exp(-(88.5 - r) / 9), "#a88544", 0.55)                 # (yellowed from the edge in)
    p.lay_over(p.ring(x, y, 88.5, 2.2), "#1a1712", 0.9)
    flat(p, p.oval(x, y, 58), "#17130c")
    flat(p, p.ring(x, y, 57, 1.6), "#d9a92f")
    im = art("bbv_happybrother.jpeg", (118, 210, 406, 492))
    m = p.oval(x, y - 6.5, 50)
    cx, cy, rr = 261.5 - 118, 350.5 - 210, 134.5
    k = 50 / rr
    lay_photo(p, im, x - cx * k, y - 6.5 - cy * k, x + (288 - cx) * k, y - 6.5 + (282 - cy) * k, m)
    for j in range(60):
        a = math.radians(6 * j)
        L = 4.5 if j % 5 else 0
        if L:
            flat(p, p.lines([[(x + 82 * math.sin(a), y - 82 * math.cos(a)), (x + 85.5 * math.sin(a), y - 85.5 * math.cos(a))]], 0.8), "#17130c")
    for j in range(1, 13):
        a = math.radians(30 * j)
        flat(p, p.words(str(j), "anton", 17.5, x + 73 * math.sin(a), y - 73 * math.cos(a)), "#17130c")
    for h, L, w, c in ((4 + 22 / 60, 44, 4.6, "#f6efdc"), (22 / 5, 66, 3.4, "#f6efdc")):
        a = math.radians(30 * h)
        b = lambda s, off=0.0: (x + s * math.sin(a) + off * math.cos(a), y - s * math.cos(a) + off * math.sin(a))
        s = p.lines([[(*b(-10), w), (*b(L * 0.7), w), (*b(L), w * 0.35)]])
        p.glaze(nd.gaussian_filter(np.roll(s, (int(1.6 * p.ss), int(1.6 * p.ss)), (0, 1)), 0.7 * p.ss), "#000000", 0.55)
        flat(p, nd.maximum_filter(s, 2 * p.ss + 1), "#17130c")
        flat(p, s, c)
    a = math.radians(6 * 37)
    s = p.lines([[(x - 16 * math.sin(a), y + 16 * math.cos(a)), (x + 78 * math.sin(a), y - 78 * math.cos(a))]], 1.0)
    p.glaze(np.roll(s, (int(1.8 * p.ss), int(1.8 * p.ss)), (0, 1)), "#000000", 0.4)
    flat(p, s, "#b9231d")
    flat(p, p.oval(x, y, 4.4), "#b9231d")
    p.t[:] = 0
    n = p.noise(3, 40)
    p.lay_over(face * np.clip(1 - (y + 88 - p.Y) / 60, 0, 1) ** 2 * np.clip(0.5 + 0.5 * n, 0, 1), "#a8946a", 0.35)
    fly = p.noise(1.0, 3.5, 0.2)
    p.lay_over(face * step(3.1, 3.4, fly), "#2a1d10", 0.75)
    p.chip((1 - face) * step(2.3, 2.45, p.noise(3, 26, 0.9)), "#5a4326", "#e9c96a", 0, 0.3)
    p.scratch(12, 0.2, "#ffffff", 0.3)
    return p


@picture("flag-ghana", 4, 408, 808, 300, 206, (0.9, 0.618))
def _():
    """bunting cloth, two seasons on the pole: faded in bars, its fly end gone to threads"""
    p = Pic("flag-ghana", 300, 206, "#c22a22", 3)
    h1 = 7.0 * np.sin(p.X / 300 * 9.6 + 0.6 + 0.35 * p.noise(60, 260)) * step(-10, 120, p.X)
    fold = p.noise(16, 170, 1.5, 5.0, 82)
    y = np.broadcast_to(p.Y, (p.H, p.W)) - h1
    x = np.broadcast_to(p.X, (p.H, p.W)) + 2.2 * np.sin(p.Y / 40 + 1)
    v = (y - 13) / 180                                    # 0 .. 1 down the cloth
    j = 0.0012 * p.noise(2, 20)
    c = np.where((v < 1 / 3 + j)[..., None], rgb("#c3291f"), np.where((v < 2 / 3 + j)[..., None], rgb("#eab52a"), rgb("#0f6a3f")))
    a = np.arctan2(y - 103, x - 146) + math.pi / 2
    q = (a % (2 * math.pi / 5)) - math.pi / 5
    R = 29.0
    star = np.hypot(x - 146, y - 103) * np.cos(np.abs(q) - math.pi / 5 + 0 * q) < 1e9
    pts = [(146 + (R if k % 2 == 0 else R * 0.382) * math.sin(k * math.pi / 5), 103 - (R if k % 2 == 0 else R * 0.382) * math.cos(k * math.pi / 5)) for k in range(10)]
    s = p.poly(pts)
    s = nd.map_coordinates(s, [np.clip(y * p.ss, 0, p.H - 1), np.clip(x * p.ss, 0, p.W - 1)], order=1)
    p.rgb[:] = mix(c, rgb("#1a1815"), s[..., None])
    p.rgb *= (1 + 0.028 * p.noise(1.0, 2.6, 0.1, 9, 0) + 0.028 * p.noise(1.0, 2.6, 0.1, 9, 90))[..., None]
    f = np.clip(0.34 + 0.16 * p.noise(30, 220) + 0.22 * step(80, 300, p.X), 0, 0.75)[..., None]
    p.rgb = mix(p.rgb, p.rgb.mean(-1, keepdims=True) * 0.45 + 0.42, f * 0.55)
    for a, b in ((60, 0.05), (120, 0.05)):                # the seams between the bars
        e = y - 13 - a
        p.rgb *= (1 - 0.22 * np.exp(-(e / 0.8) ** 2) + 0.12 * np.exp(-((e - 2) / 0.9) ** 2))[..., None]
    gy, gx = np.gradient(nd.gaussian_filter((h1 * 1.1 + 2.3 * fold) * np.ones((p.H, p.W), F32), 1.2 * p.ss))
    p.rgb *= (1 + np.clip((gx * 0.75 + gy * 0.35) * 0.95 * p.ss, -0.36, 0.30))[..., None]
    slv = step(13.6, 13.0, x)
    p.lay_over(slv, rgb("#d9cfb4") * (1 + 0.05 * p.noise(1.2, 9))[..., None] * (1 + 0.12 * np.sin(np.clip(x, 0, 13) / 13 * 3.1))[..., None], 1.0)
    for a in (24, 182):
        e = np.hypot(p.X - 6.8, p.Y - a)
        p.lay_over(step(4.4, 3.9, e), "#a58a4a")
        p.lay_over(step(2.4, 1.9, e), "#1d1812")
    # its edge: the cloth's own waves above and below, the fly end torn to threads
    thr = p.noise(0.8, 3.0, 0.1, 26, 0)
    fray = 292 - 5.0 * np.clip(p.noise(10, 80, 1.0), -1, 3) - 4.5 * np.clip(thr, -0.5, 3) - 9 * step(0.72, 0.98, v)
    nick = np.exp(-((v - 0.52) / 0.012) ** 2) * 26
    m = step(-0.4, 0.4, v * 180 + 0.5 * p.noise(3, 20)) * step(-0.4, 0.4, 180 - v * 180 + 0.5 * p.noise(3, 20)) * step(-0.4, 0.4, fray - nick - x)
    p.cut(m)
    p.lay_over(step(9, 0, fray - nick - x) * step(0.2, 1.0, thr), "#efe3c6", 0.35)
    p.grime(0.10, 0.09)
    return p


def sticker(im: np.ndarray, w: int, seed: int, edge=2.0, shape="rect", ss=4) -> Pic:
    """a printed sticker cut out with a white edge"""
    h = round(w * im.shape[0] / im.shape[1])
    q = Pic(f"sticker{seed}", w, h, "#f4f1e8", ss)
    if shape == "oval":
        q.cut(q.oval(w / 2, h / 2, w / 2 - 0.5, h / 2 - 0.5))
        m = q.oval(w / 2, h / 2, w / 2 - 0.5 - edge, h / 2 - 0.5 - edge)
    else:
        q.cut(q.rect(0.4, 0.4, w - 0.4, h - 0.4, 3.5))
        m = q.rect(edge, edge, w - edge, h - edge, 2.5)
    lay_photo(q, Image.fromarray(im), 0, 0, w, h, m)
    return q


def stick(p: Pic, q: Pic, x, y, turn, fade=0.2, peel=0, tear=0.0):
    """stuck on over the ones before: its edge stands up a hair, the sun has had it, a corner has let go"""
    sunk(q, fade)
    q.scratch(8, 0.4, "#f4f1e8", 0.3)
    n = q.noise(2, 22, 0.8)
    if tear:                                             # somebody picked at it: the paper's white is left
        g = step(tear, tear + 0.12, n + 0.8 * q.noise(12, 90))
        q.lay_over(g, rgb("#e6dfcd") * (1 + 0.05 * q.noise(1.2, 6))[..., None])
        q.a = q.a * (1 - step(tear + 0.9, tear + 1.0, n + 0.8 * q.noise(12, 90)))
    if peel:
        cx, cy = (q.w, 0) if peel == 1 else (0, q.h) if peel == 2 else (q.w, q.h)
        L = 0.30 * min(q.w, q.h)
        e = np.abs(q.X - cx) + np.abs(q.Y - cy)
        q.a = q.a * step(L - 0.4, L + 0.4, e)
        b = step(L * 1.75, L * 1.65, e)
        q.lay_over(b, rgb("#ddd8cc") * (1.06 - 0.22 * np.clip((e - L) / (0.75 * L), 0, 1))[..., None])
        q.glaze(np.exp(-np.clip(e - L * 1.7, 0, None) / 1.8) * (e > L * 1.7), "#1a1510", 0.6)
    a = Image.fromarray((np.dstack([np.clip(q.rgb, 0, 1), q.a]) * 255).astype(np.uint8), "RGBA").rotate(turn, Image.BICUBIC, expand=True)
    a = a.resize((max(1, round(a.width * p.ss / q.ss)), max(1, round(a.height * p.ss / q.ss))), Image.LANCZOS)
    c = Image.new("RGBA", (p.W, p.H), (0, 0, 0, 0))
    c.paste(a, (round(x * p.ss - a.width / 2), round(y * p.ss - a.height / 2)))
    c = np.asarray(c, F32) / 255
    m = c[..., 3]
    sh = np.clip(nd.gaussian_filter(np.roll(m, (round(0.9 * p.ss), round(0.7 * p.ss)), (0, 1)), 0.6 * p.ss) - m, 0, 1)
    p.glaze(sh, "#0f0c09", 0.75)
    col = c[..., :3] / np.maximum(m, 1e-3)[..., None]
    p.rgb = mix(p.rgb, np.clip(col, 0, 1), m[..., None])
    e = np.clip(m - np.roll(m, (p.ss // 2 + 1, p.ss // 2 + 1), (0, 1)), 0, 1)
    p.lay_over(e, "#ffffff", 0.25)


def worded(text, face, w, h, ground, ink, size=None, edge=None, sub=None, ss=4) -> np.ndarray:
    """a sticker of a saying"""
    q = Pic("worded" + text, w, h, ground, ss)
    if edge:
        flat(q, np.clip(q.rect(2.5, 2.5, w - 2.5, h - 2.5, 3) - q.rect(4.0, 4.0, w - 4.0, h - 4.0, 2.5), 0, 1), edge)
    y = h / 2 if not sub else h * 0.40
    flat(q, q.words(text, face, size or q.fit(text, face, w * 0.80, h * (0.52 if not sub else 0.40), 0.6), w / 2, y, track=0.6), ink)
    if sub:
        flat(q, q.words(sub, "bebas", q.fit(sub, "bebas", w * 0.74, h * 0.17, 0.6), w / 2, h * 0.76, track=0.6), ink)
    return (np.clip(q.rgb, 0, 1) * 255).astype(np.uint8)


@picture("stickers", 4, 408, 502, 300, 300, 0.5)
def _():
    """the door of the fridge: everybody who ever drank here left one"""
    p = Pic("stickers", 300, 300, "#d8d2c2", 3)
    p.rgb[:] = rgb("#d5cfbf") * (1 + 0.03 * p.noise(10, 200))[..., None]
    p.scratch(30, 0.5, "#8b8272", 0.2)
    A = lambda n, b: np.asarray(art(n, b))
    L = lambda n: (label(n)[..., :3] * 255).astype(np.uint8)
    emb = np.asarray(art("bbv_happybrother.jpeg", (123, 212, 400, 489)))
    seal = np.asarray(art("bbv_happybrother.jpeg", (688, 916, 824, 1050)))
    logo_ = A("logo_chalecity.webp", (130, 395, 896, 755))
    sets = [
        (A("bb_nowahala_relax.jpeg", (40, 60, 760, 330)), 108, 52, 34, 4, 0.35, 0, 0), (A("bb_sikabank.jpeg", (120, 140, 640, 300)), 104, 252, 26, -5, 0.3, 0, 1.4),
        (A("bb_zoomrat.jpeg", (20, 80, 600, 560)), 92, 154, 44, -3, 0.25, 0, 0), (A("bb_boilmax.jpeg", (40, 320, 800, 590)), 112, 244, 80, 6, 0.3, 2, 0),
        (A("bb_chalefm.jpeg", (40, 50, 880, 560)), 124, 60, 98, -7, 0.2, 0, 0), (A("banner_asstv.jpeg", (20, 560, 736, 780)), 92, 262, 128, -14, 0.35, 0, 1.3),
        (worded("SEA NEVER DRY", "slab", 128, 30, "#17478c", "#f3e6c6", edge="#ecb92e"), 128, 150, 112, 3, 0.25, 0, 0),
        (A("bb_choptime.jpeg", (60, 100, 640, 500)), 104, 218, 168, 8, 0.2, 0, 0), (L("osu-stout"), 72, 46, 168, 9, 0.2, 0, 0),
        (worded("NO FEAR", "anton", 90, 34, "#15130f", "#e9e2cf", edge="#b9231d"), 90, 112, 164, -11, 0.3, 0, 1.6),
        (logo_, 128, 78, 214, -5, 0.15, 1, 0), (A("bb_bigmart.jpeg", (30, 60, 860, 360)), 96, 246, 222, -8, 0.35, 0, 0),
        (L("labadi-gold"), 76, 160, 224, -4, 0.2, 0, 0), (A("poster_midnightrunners.jpeg", (20, 150, 850, 690)), 92, 46, 262, 7, 0.25, 0, 0),
        (worded("LABADI", "marker", 104, 40, "#e9e2cf", "#b9231d", sub="WHERE THE ROAD ENDS"), 104, 130, 274, 4, 0.2, 0, 0), (L("harmattan-cider"), 76, 212, 272, 11, 0.25, 0, 0)]
    for k, (im, w, x, y, turn, fade, peel, tear) in enumerate(sets):
        stick(p, sticker(im, w, k), x, y, turn, fade, peel, tear)
    for k, (im, w, x, y, turn, fade) in enumerate(((emb, 74, 176, 152, 8, 0.12), (seal, 44, 272, 196, -12, 0.2), (emb, 46, 24, 128, -16, 0.35))):
        stick(p, sticker(im, w, 40 + k, 1.6, "oval"), x, y, turn, fade)
    gh = Pic("gh", 58, 40, "#f4f1e8", 4)
    flat(gh, np.clip(gh.oval(29, 20, 27, 18) - gh.oval(29, 20, 25, 16), 0, 1), "#15130f")
    flat(gh, gh.words("GH", "archivo", 21, 29, 20), "#15130f")
    stick(p, sticker((np.clip(gh.rgb, 0, 1) * 255).astype(np.uint8), 56, 50, 0.0, "oval"), 102, 134, -6, 0.2)
    for x, y, w, turn, c in ((186, 98, 40, 0, "#1c2350"), (92, 292, 60, -3, "#7a1016")):
        p.glaze(p.words(("Kojo & Efe 24", "UK chale!")[c != "#1c2350"], "caveat", 15, x, y, turn=turn), c, 0.85)
    p.scratch(26, 0.4, "#f4f1e8", 0.14)
    p.grime(0.20, 0.09)
    return p


# ---------------------------------------------------------------------- the bars' own name boards
NAMES: list[str] = []
NW, NH = 506, 96


def nameboard(what, metres=(3.2, 0.6)):
    """the next place on art5, art6, art7: two across, ten down"""
    k = len(NAMES)
    NAMES.append(what)
    return picture(what, 5 + k // 20, (3, 515)[k % 2], 5 + 102 * (k % 20 // 2), NW, NH, metres)


def all_over(p: Pic):
    return np.ones((p.H, p.W), F32)


# what it is painted on
def deal(name, c, old="#7e8f86", seams=(33, 64), load=0.93, under=0.95) -> Pic:
    """boards nailed to two battens, painted once before in another colour"""
    p = plank(name, NW, NH, under)
    p.seams = seams
    if old:
        p.paint(all_over(p), old, 0, 0.82, 0, vary=0.12)
    if c:
        p.paint(all_over(p), c, 1, load, 0, vary=0.08)
    return p


def gaps(p: Pic, k=0.88):
    """where two boards meet: a dark line, a lit edge below it"""
    for y in p.seams:
        q = p.Y - y - 0.35 * p.noise(50, 400)
        p.glaze(np.exp(-(q / 0.75) ** 2), "#120b06", k)
        p.lay_over(np.exp(-((q - 1.6) / 0.6) ** 2), "#fff2d8", 0.14)


def salted(p: Pic, k=1.0, spots=1.75, sun=0.18, foot=0.30, lip="#e9e2cf", nails=(10, 496), relief=0.55):
    """a painted board after its years by the sea"""
    p.relief(relief)
    p.fade(sun)
    flaked(p, k, lip, spots, p.seams)
    gaps(p)
    p.scratch(18, 0.35)
    p.grime(foot, 0.08)
    e = [0, *p.seams, NH]
    for x in nails:
        for a, b in zip(e, e[1:]):
            p.screw(x + p.r.normal() * 0.6, (a + b) / 2, 2.0)
    return p


TACKS = ((9, 10), (497, 10), (9, 86), (497, 86))


def tinned(p: Pic, wear=1.0, lip="#dfe0d8", spots=2.6, sun=0.14, foot=0.26, relief=0.5, bleed=0.62):
    p.relief(relief)
    return aged(p, TACKS, wear, lip, bleed, spots, sun, foot, 0.06, 0.03, True, 2.0)


def varnished(name, dark="#4a240f", light="#b06a2c", scale=1.5, gloss=0.16) -> Pic:
    """one good plank, oiled and varnished"""
    p = Pic(name, NW, NH)
    g = lay(scan("Planks023A"), p.H, p.W, scale, p.seed()).mean(-1)
    g = (g - g.mean()) / (g.std() + 1e-6)
    f = 0.50 * p.noise(1.2, 9, 0.7, 40, 0) + 0.55 * p.noise(4, 40, 1.0, 14, 1) + 0.45 * g
    p.rgb[:] = mix(rgb(dark), rgb(light), step(-1.9, 1.9, f)[..., None]) * (1 + 0.05 * p.noise(30, 300))[..., None]
    p.lay_over(np.exp(-((p.Y - 20 - 3 * p.noise(60, 400)) / 9) ** 2) * all_over(p), "#ffe2b4", gloss)
    p.seams = ()
    return p


def drift(name, tone="#b9ad9b", old=None, shape=None, amp=1.0, seams=()) -> Pic:
    """what the sea gave back: a grey plank, worn round, split at its ends"""
    p = Pic(name, NW, NH)
    p.wood = lay(scan("Planks023A"), p.H, p.W, 1.0, p.seed())
    g = p.wood.mean(-1, keepdims=True)
    g = (g - g.mean()) / g.std()
    f = 0.55 * p.noise(1.1, 8, 0.6, 26, 0) + 0.6 * p.noise(3, 30, 1.0, 12, 1)
    p.wood = np.clip(rgb(tone) * (1 + 0.13 * g + 0.11 * f[..., None]), 0, 1)
    p.rgb[:] = p.wood
    p.glaze(step(1.35, 1.75, f), "#5a4c3e", 0.75)                             # the cracks along it
    if old:
        p.paint(all_over(p), old, 0, 0.80, 0, vary=0.08, dry=0.12)
    m = p.poly(shape) if shape else p.rect(3, 4, 503, 92, 10)
    d = p.rough_edge(m, amp, 5, 90) + 0.5 * p.noise(1.2, 9, 0.6, 9, 0)
    p.cut(step(-0.35, 0.35, d))
    p.edge, p.seams = d, seams
    return p


def rounded(p: Pic, r=4.5, k=0.42):
    """a cut-out's edge: worn round, dark at the very rim"""
    d = nd.gaussian_filter(p.edge, 0.8 * p.ss)
    gy, gx = np.gradient(d)
    f = (gx * 0.55 + gy * 0.8) * p.ss * np.exp(-np.clip(d, 0, None) / r)
    p.rgb *= (1 + k * f - 0.30 * np.exp(-np.clip(d, 0, None) / 1.2))[..., None]


# the letters
def rounded_mask(p: Pic, m, r):
    return step(0.42, 0.58, nd.gaussian_filter(m, r * p.ss))


def bubble(p: Pic, text, size, x, y, fill, line, shade, face="archivo", fat=1.8, track=5.0, r=1.7, shine="#ffffff", out=2.2, loose=1.0, drop=(3.0, 3.4), rag=0.6):
    """blown-up letters: a fat round body, a line round it, a wet light on its shoulder"""
    m = rounded_mask(p, p.words(text, face, size, x, y, track=track, stroke=fat, loose=loose), r)
    o = nd.maximum_filter(m, int(2 * out * p.ss) + 1)
    o = rounded_mask(p, o, 0.8)
    d = np.zeros_like(o)
    n = int(max(drop) * p.ss)
    for k in range(0, n + 1, 2):
        d = np.maximum(d, np.roll(o, (round(drop[1] * p.ss * k / n), round(drop[0] * p.ss * k / n)), (0, 1)))
    p.paint(d, shade, 82, 0.97, rag)
    p.paint(o, line, 82, 0.97, rag)
    p.paint(m, fill, 82, 0.97, rag)
    e = nd.minimum_filter(m, int(2 * 1.5 * p.ss) + 1)
    s = np.clip(e - np.roll(e, (round(2.0 * p.ss), round(1.9 * p.ss)), (0, 1)), 0, 1)
    p.paint(rounded_mask(p, s, 0.5), shine, 82, 0.85, 0.3, thick=0.4)
    return m


CLOSED = set("OQDABPR0469GCSU8&")


def stencil(p: Pic, text, face, size, x, y, c, track=4.0, bar=0.085, spray=0.30, squeeze=1.0, load=0.93):
    """sprayed through a cut plate: the bridges that hold the insides of the letters, a mist round the edges"""
    f = font(face, round(size * p.ss))
    adv = [f.getlength(ch) / p.ss * squeeze + track for ch in text]
    a, m, cut = x - (sum(adv) - track) / 2, np.zeros((p.H, p.W), F32), np.zeros((1, p.W), F32)
    for ch, w in zip(text, adv):
        cx = a + (w - track) / 2
        if ch != " ":
            np.maximum(m, p.words(ch, face, size, cx, y, squeeze=squeeze), out=m)
            if ch in CLOSED:
                cut = np.maximum(cut, step(0.3, -0.3, np.abs(p.X - cx) - size * bar / 2))
        a += w
    m = m * (1 - cut)
    p.lay_over(nd.gaussian_filter(m, 2.4 * p.ss) * np.clip(0.8 + 0.3 * p.noise(4, 60), 0, 1), c, spray)
    p.paint(m, c, 0, load, 0.35, vary=0.05, hair=0.25, thick=0.5)
    p.lay_over(m * step(1.5, 2.2, p.noise(1.5, 12, 0.6)), "#000000", 0.0)
    return m


def carved(p: Pic, m, ink="#1c0f07", k=0.62, deep=3.4, inked=0.55):
    """cut in with a chisel: a V, its upper wall in the dark, its lower one lit"""
    d = (nd.distance_transform_edt(m > 0.5) / p.ss).astype(F32)
    q = np.minimum(d, deep)
    gy, gx = np.gradient(nd.gaussian_filter(q, 0.30 * p.ss))
    f = (gx * 0.55 + gy * 0.8) * p.ss
    p.lay_over(m, ink, inked)
    p.rgb = np.clip(p.rgb * (1 - k * f * m)[..., None] + (np.clip(-f, 0, 1) * m * 0.16)[..., None] * rgb("#ffdcae"), 0, 1)
    rim = np.clip(np.roll(m, (p.ss, p.ss), (0, 1)) - m, 0, 1)
    p.lay_over(rim, "#ffe3bb", 0.35)
    p.lay_over(np.clip(m - np.roll(m, (p.ss, p.ss), (0, 1)), 0, 1), "#0c0603", 0.7)


METALS = {"gold": ("#6f4a10", "#c79329", "#fff0b0"), "brass": ("#6a4c14", "#d3ab4e", "#fff3c4"), "silver": ("#5c6470", "#aab2bc", "#ffffff")}


def gilt(p: Pic, m, metal="gold", bevel=1.7, line=None, drop=0.55, leaf=True):
    """gold leaf on size, or letters cut from brass: raised, each sheet of the leaf a little different"""
    lo, mid, hi = (rgb(c) for c in METALS[metal])
    if drop:
        p.glaze(nd.gaussian_filter(np.roll(m, (round(1.6 * p.ss), round(1.4 * p.ss)), (0, 1)), 0.7 * p.ss), "#000000", drop)
    if line:
        p.paint(nd.maximum_filter(m, int(2 * 1.2 * p.ss) + 1), line, 0, 0.96, 0.4)
    d = (nd.distance_transform_edt(m > 0.5) / p.ss).astype(F32)
    gy, gx = np.gradient(nd.gaussian_filter(np.minimum(d, bevel), 0.28 * p.ss))
    f = -(gx * 0.55 + gy * 0.8) * p.ss * -1.0
    t = 0.52 + 0.20 * np.sin(p.Y / 9.0 + 0.5 * p.noise(20, 160)) + 0.10 * p.noise(3, 40, 0.8, 5, 0)
    if leaf:
        t = t + 0.09 * p.r.standard_normal((9, 40))[(p.Y / 13).astype(int) % 9, ((p.X + 5 * (p.Y / 13).astype(int)) / 13).astype(int) % 40]
    t = np.clip(t + 0.55 * f, 0, 1)[..., None]
    c = np.where(t < 0.5, mix(lo, mid, t * 2), mix(mid, hi, t * 2 - 1))
    p.lay_over(m, c.astype(F32))


def swash(p: Pic, x0, x1, y, c, w=4.0, up=3.0, ang=0):
    """the stroke a sign writer throws under a word"""
    t = np.linspace(0, 1, 40)
    p.paint(p.lines([[(x0 + (x1 - x0) * q, y - up * math.sin(q * 5.2) - 4 * q, 0.5 + w * math.sin(math.pi * q ** 0.7)) for q in t]]), c, ang, 0.92, 0.8, dry=0.15)


def keyline(p: Pic, c, d=6.0, w=1.8, r=4.0, inner=None):
    p.paint(np.clip(p.rect(d, d, NW - d, NH - d, r) - p.rect(d + w, d + w, NW - d - w, NH - d - w, max(0, r - w)), 0, 1), c, 0, 0.93, 0.8)
    if inner:
        e = d + w + 2
        p.paint(np.clip(p.rect(e, e, NW - e, NH - e, r) - p.rect(e + 1, e + 1, NW - e - 1, NH - e - 1, max(0, r - 1)), 0, 1), inner, 0, 0.9, 0.7)


def rope(p: Pic, a, b, w=5.0, c="#cdb07c"):
    """a rope from a to b, its strands laid over each other"""
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    s = (p.X - a[0]) * ux + (p.Y - a[1]) * uy
    v = (-(p.X - a[0]) * uy + (p.Y - a[1]) * ux) / (w / 2)
    m = np.clip((1 - np.abs(v)) * w / 2 * p.ss + 0.5, 0, 1) * (s > -w * 0.4) * (s < L + w * 0.4)
    p.glaze(nd.gaussian_filter(np.roll(m, (round(1.4 * p.ss), round(1.1 * p.ss)), (0, 1)), 0.6 * p.ss), "#000000", 0.6)
    tw = np.sin(2 * math.pi * s / (w * 1.25) + v * 2.0)
    k = 0.50 + 0.52 * np.sqrt(np.clip(1 - v * v, 0, 1)) - 0.10 * v + 0.24 * tw
    p.lay_over(m, rgb(c) * np.clip(k, 0.15, 1.25)[..., None])


# the small pictures beside them
def sun(p: Pic, x, y, r, c="#f3b62c", ray="#f3b62c", n=16, long=1.9, core="#f8d65c", up=False):
    keep = (p.Y < y + 0.5) if up else 1.0
    m = np.zeros((p.H, p.W), F32)
    for k in range(n):
        a = 2 * math.pi * k / n + 0.1
        L = r * (long if k % 2 else long * 0.80)
        np.maximum(m, p.poly([(x + r * 1.18 * math.cos(a - 0.13), y + r * 1.18 * math.sin(a - 0.13)), (x + L * math.cos(a), y + L * math.sin(a)), (x + r * 1.18 * math.cos(a + 0.13), y + r * 1.18 * math.sin(a + 0.13))]), out=m)
    p.paint(m * keep, ray, 30, 0.94, 0.7)
    p.paint(p.oval(x, y, r) * keep, c, 30, 0.95, 0.8)
    p.paint(p.oval(x - r * 0.12, y - r * 0.14, r * 0.66) * keep, core, 30, 0.85, 0.9)


def ripples(p: Pic, x0, x1, y, c, amp=3.0, L=22.0, w=2.4, n=1, gap=7.0, ph=0.0, m=None):
    """rows of waves with a curl to them"""
    t = np.linspace(x0, x1, int((x1 - x0) / 1.6))
    for k in range(n):
        q = p.lines([[(x, y + k * gap - amp * abs(math.sin(math.pi * (x - x0) / L + ph + k * 1.3)) ** 0.8 * 1.6, w * (0.7 + 0.5 * abs(math.sin(math.pi * (x - x0) / L + ph + k * 1.3)))) for x in t]])
        p.paint(q if m is None else q * m, c, 0, 0.92, 0.7)


def outlined(p: Pic, m, fill, line="#14202b", w=1.0, ang=30, rag=0.6):
    p.paint(nd.maximum_filter(m, max(3, int(2 * w * p.ss) + 1)), line, ang, 0.96, rag)
    p.paint(m, fill, ang, 0.96, rag)


def crab(p: Pic, x, y, s, c="#1f5fa8", light="#5fa6d8", line="#0d2038"):
    """seen from above, claws up; s: the width of its shell"""
    legs = []
    for q in (-1, 1):
        for k in range(4):
            a = 0.05 + 0.33 * k
            x0, y0 = x + q * s * 0.42, y + s * (0.02 + 0.09 * k)
            x1, y1 = x0 + q * s * (0.42 - 0.05 * k), y0 - s * (0.16 - 0.10 * k)
            legs.append([(x0, y0, s * 0.10), (x1, y1, s * 0.085), (x1 + q * s * 0.18, y1 + s * (0.26 + 0.02 * k), s * 0.02)])
        legs.append([(x + q * s * 0.36, y - s * 0.14, s * 0.12), (x + q * s * 0.68, y - s * 0.30, s * 0.12), (x + q * s * 0.60, y - s * 0.52, s * 0.12)])
    m = p.lines(legs)
    for q in (-1, 1):
        cx, cy = x + q * s * 0.56, y - s * 0.66
        claw = p.oval(cx, cy, s * 0.21, s * 0.25)
        claw = claw * (1 - p.poly([(cx, cy + s * 0.02), (cx - q * s * 0.05 - s * 0.10, cy - s * 0.32), (cx - q * s * 0.05 + s * 0.08, cy - s * 0.32)]))
        m = np.maximum(m, claw)
    eyes = p.lines([[(x + q * s * 0.10, y - s * 0.24), (x + q * s * 0.13, y - s * 0.40)] for q in (-1, 1)], s * 0.05)
    body = np.maximum(p.oval(x, y, s * 0.50, s * 0.31), p.oval(x, y - s * 0.04, s * 0.42, s * 0.29))
    outlined(p, np.maximum(m, eyes), c, line)
    outlined(p, body, [(0, light), (0.5, c), (1, c)], line)
    p.paint(p.lines([[(x - s * 0.26, y - s * 0.10, s * 0.02), (x - s * 0.10, y - s * 0.17, s * 0.045), (x + s * 0.10, y - s * 0.17, s * 0.045), (x + s * 0.26, y - s * 0.10, s * 0.02)]]), "#cfe6f2", 0, 0.75, 0.6)
    p.paint(p.lines([[(x - s * 0.20, y + s * 0.10, 0.6), (x, y + s * 0.15, 1.4), (x + s * 0.20, y + s * 0.10, 0.6)]]), line, 0, 0.9, 0.5)
    for q in (-1, 1):
        p.paint(p.oval(x + q * s * 0.135, y - s * 0.43, s * 0.062), "#f4efe0", 0, 0.97, 0.4)
        p.paint(p.oval(x + q * s * 0.135, y - s * 0.43, s * 0.030), line, 0, 0.97, 0.3)


def arrow(p: Pic, x0, x1, y, w, c, line=None, head=2.1, ang=0):
    """a sign writer's arrow, from x0 to its point at x1"""
    s = 1 if x1 > x0 else -1
    hx = x1 - s * w * head * 0.95
    m = np.maximum(p.lines([[(x0, y + w * 0.12, w * 0.8), (mix(x0, hx, 0.5), y - w * 0.06, w), (hx, y, w)]]),
                   p.poly([(hx - s * w * 0.25, y - w * head * 0.95), (x1, y), (hx - s * w * 0.25, y + w * head * 0.95), (hx + s * w * 0.12, y)]))
    if line:
        p.paint(np.roll(m, (round(2.4 * p.ss), round(2.4 * p.ss)), (0, 1)), line, ang, 0.95, 0.8)
    p.paint(m, c, ang, 0.95, 0.8)


@nameboard("name-white")
def _():
    """the owner studied abroad"""
    p = enamel("name-white", NW, NH, "#eceae2", r=2)
    p.paint(all_over(p), "#efece3", 0, 0.99, 0, vary=0.012, hair=0.3)
    flat(p, p.words("WHITE BOX", "thin", p.fit("WHITE BOX", "thin", 372, 50, 15), 240, 48, track=15), "#1a1a1a")
    flat(p, p.oval(463, 48, 13), "#ee6352")
    return tinned(p, 0.7, "#c9c4b6", 2.8, 0.02, 0.18, bleed=0.34)


@nameboard("name-cream")
def _():
    p = deal("name-cream", "#6f8f6d", "#d9c9a0", (48,))
    keyline(p, "#f0e4c2", 7, 1.6, 6, "#f0e4c2")
    p.lettering("CREAM HOUSE", "playfair", p.fit("CREAM HOUSE", "playfair", 356, 44, 5), 253, 47, "#f8efd2", shade=(2.8, 3.0, "#26402e"), ang=82, rag=0.6, track=5, stroke=0.5)
    for q in (-1, 1):
        x = 253 + q * 217
        for k in range(5):
            a = math.radians(-90 + (k - 2) * 34)
            p.paint(p.lines([[(x, 58, 2.0), (x + 9 * math.cos(a), 56 + 11 * math.sin(a), 6.4), (x + 17 * math.cos(a), 56 + 20 * math.sin(a), 0.8)]]), "#f0e4c2", 80, 0.93, 0.6)
    return salted(p, 0.9, 1.9)


@nameboard("name-sea-breeze")
def _():
    p = deal("name-sea-breeze", "#1d6fae", "#e9e0c4", (33, 64))
    p.paint(p.poly([(-5, 66)] + [(x, 74 - 5 * math.sin(x / 34)) for x in range(-5, 520, 8)] + [(515, 100), (-5, 100)]), "#114b80", 0, 0.94, 0.9)
    sun(p, 52, 70, 23, up=True)
    ripples(p, 4, 502, 80, "#dff0ee", 3.4, 25, 2.6, 2, 9)
    f = p.fit("Sea Breeze Gardens", "caveat", 384, 60, 0)
    p.lettering("Sea Breeze Gardens", "caveat", f, 292, 38, "#ffd23a", shade=(2.8, 3.0, "#0a2f55"), hi="#fff2b4", ang=78, rag=0.7, skew=0.06, loose=0.5)
    return salted(p, 0.95, 1.85)


@nameboard("name-deck-house")
def _():
    p = deal("name-deck-house", "#16284a", "#7f9aa8", (33, 64))
    p.lettering("DECK HOUSE", "slab", p.fit("DECK HOUSE", "slab", 396, 46, 5), 253, 48, "#f3efe2", shade=(3.2, 3.4, "#070f20"), ang=82, rag=0.6, track=5)
    p = salted(p, 0.85, 1.9, nails=())
    a, b, c, d = 8.5, 8.5, NW - 8.5, NH - 8.5
    for q in (((a, b), (c, b)), ((c, b), (c, d)), ((c, d), (a, d)), ((a, d), (a, b))):
        rope(p, *q, 8.4, "#d6bd8c")
    for x, y in ((a, b), (c, b), (a, d), (c, d)):                              # a knot at each corner
        e = p.oval(x, y, 7.4)
        p.glaze(nd.gaussian_filter(np.roll(e, (5, 4), (0, 1)), 2.5), "#000000", 0.5)
        r = np.hypot(p.X - x, p.Y - y)
        p.lay_over(e, rgb("#d6bd8c") * np.clip(0.80 + 0.28 * np.sin(r * 1.7 + np.arctan2(p.Y - y, p.X - x)) - 0.045 * ((p.X - x) + (p.Y - y)), 0.2, 1.2)[..., None])
    return p


@nameboard("name-coconut-yard")
def _():
    p = deal("name-coconut-yard", "#c5281f", "#d8cdb0", (32, 64))
    p.paint(p.rect(-9, 32, 520, 64), "#efb727", 1, 0.95, 0.6, vary=0.07)
    p.paint(p.rect(-9, 64, 520, 100), "#157043", 1, 0.95, 0.6, vary=0.07)
    p.lettering("COCONUT YARD", "bangers", p.fit("COCONUT YARD", "bangers", 372, 52, 4), 294, 49, "#fbf5e2", shade=(3.4, 3.6, "#14110d"), line=(2.4, "#14110d"), ang=80, rag=0.7, track=4, loose=0.6)
    palm(p, 58, 94, 58, 8, 42, "#14110d", "#14110d", "#1f3a22", 9, 6, 4.4)
    for dx, dy in ((0, 0), (8, 3), (3, 8)):
        p.paint(p.oval(63 + dx, 40 + dy, 4.6), "#14110d", 0, 0.97, 0.5)
        p.paint(p.oval(62 + dx, 39 + dy, 2.4), "#8a5a2a", 0, 0.9, 0.5)
    return salted(p, 0.95, 1.85)


@nameboard("name-yardkiosk")
def _():
    p = enamel("name-yardkiosk", NW, NH, "#f2c426", r=5)
    p.paint(all_over(p), "#f3c526", 0, 0.98, 0, vary=0.04)
    p.paint(p.rect(0, 73, NW, NH), "#1c4f9c", 0, 0.97, 0.7)
    p.lettering("YARD KIOSK", "archivo", p.fit("YARD KIOSK", "archivo", 456, 46, 3), 253, 38, "#1c4f9c", shade=(4.6, 4.8, "#c8261d"), line=(1.6, "#fbf6e6"), hi="#7fb0e0", ang=80, rag=0.5, track=3)
    p.lettering("COLD MINERALS", "anton", 17, 253, 85, "#fbf6e6", ang=80, rag=0.4, track=7)
    return tinned(p, 1.1, "#e2dfd2", 2.5, 0.16)


@nameboard("name-blue-crab")
def _():
    p = deal("name-blue-crab", "#3fb2a8", "#efe6cf", (24, 48, 72))
    crab(p, 62, 60, 62)
    p.lettering("BLUE CRAB", "marker", p.fit("BLUE CRAB", "marker", 340, 50, 4), 306, 48, "#fbf3dc", shade=(3.2, 3.4, "#123c66"), ang=78, rag=0.9, track=4, loose=0.9)
    return salted(p, 1.05, 1.75)


@nameboard("name-palm-line")
def _():
    p = Pic("name-palm-line", NW, NH, "#b9583a")
    p.paint(all_over(p), "#8d3f2a", 0, 0.9, 0, vary=0.1)
    p.paint(all_over(p), "#bf5d3c", 12, 0.92, 0, vary=0.10)
    m = p.lettering("PALM LINE", "bebas", p.fit("PALM LINE", "bebas", 268, 56, 14), 253, 49, "#f7ead0", shade=(1.8, 2.0, "#6d2a1b"), ang=84, rag=0.7, track=14)
    for k, (x, g) in enumerate(((20, 52), (44, 62), (68, 46), (438, 46), (462, 62), (486, 52))):
        palm(p, x, 92, g, (3, -2, 4, -4, 2, -3)[k], 20, "#f7ead0", "#f7ead0", "#f3dcb4", 8, k, 1.9)
    p.paint(p.rect(-9, 90.5, 520, 100), "#f7ead0", 0, 0.94, 0.8)
    p.relief(0.5)
    return wall_wear(p, 0.95, 1, 0.24, 0.12, m)


@nameboard("name-round-bar")
def _():
    p = varnished("name-round-bar", "#120904", "#4d2a14", 1.8, 0.10)
    e = np.minimum(np.minimum(p.X, NW - p.X) * 0.8, np.minimum(p.Y, NH - p.Y)) * all_over(p)
    n = p.noise(8, 90)
    p.glaze(np.clip(1.2 - (e + 5 * n) / 15, 0, 1), "#1d120b", 0.85)              # burnt from the edge in
    al = np.abs(np.sin(p.X / 5.2 + 1.6 * p.noise(6, 60)) * np.sin(p.Y / 3.6 + 1.6 * p.noise(6, 60)))
    p.lay_over(step(0.90, 0.98, 1 - al) * np.clip(1.3 - (e + 5 * n) / 17, 0, 1), "#000000", 0.7)  # its char, cracked in scales
    m = p.words("THE BIG THATCH", "slab", p.fit("THE BIG THATCH", "slab", 440, 46, 3), 253, 48, track=3)
    carved(p, m, "#e2a551", 0.62, 3.2, 0.92)
    p.glaze(m * np.clip(0.4 + 0.5 * p.noise(2, 24, 0.8), 0, 1), "#7d4a1e", 0.6)
    p.scratch(16, 0.3, "#c9a070")
    p.grime(0.12, 0.04)
    for x in (10, 496):
        p.screw(x, 48, 3.2)
    return p


@nameboard("name-golden-hour")
def _():
    p = enamel("name-golden-hour", NW, NH, "#0e3a34", r=3)
    p.paint(all_over(p), [(0, "#124a41"), (1, "#0a2c28")], 0, 0.99, 0, vary=0.05, hair=0.5)
    k = np.clip(p.rect(6, 6, NW - 6, NH - 6, 12) - p.rect(8, 8, NW - 8, NH - 8, 10.5), 0, 1)
    gilt(p, k, bevel=0.8, drop=0, leaf=False)
    m = p.words("GOLDEN HOUR", "playfair", p.fit("GOLDEN HOUR", "playfair", 384, 42, 4), 253, 39, track=4)
    gilt(p, m, line="#061815")
    m = p.words("BAR AND GRILL", "bebas", 19, 253, 78, track=9)
    gilt(p, m, bevel=0.7, drop=0.3)
    x0, x1 = (np.flatnonzero(m.max(0) > 0.5)[[0, -1]] / p.ss).tolist()
    s = p.lines([[(x0 - 74, 78, 0.4), (x0 - 10, 78, 1.8)], [(x1 + 10, 78, 1.8), (x1 + 74, 78, 0.4)]])
    gilt(p, s, bevel=0.6, drop=0, leaf=False)
    for q in (-1, 1):
        x = 253 + q * 224
        for i in range(9):
            a = math.pi + (i + 0.5) * math.pi / 9
            gilt(p, p.lines([[(x + 9 * math.cos(a), 44 + 9 * math.sin(a), 2.2), (x + 19 * math.cos(a), 44 + 19 * math.sin(a), 0.7)]]), bevel=0.6, drop=0, leaf=False)
        gilt(p, p.oval(x, 44, 7) * (p.Y < 44.5), bevel=1.0, drop=0, leaf=False)
        gilt(p, p.rect(x - 20, 46.5, x + 20, 48.2), bevel=0.6, drop=0, leaf=False)
    return tinned(p, 0.8, "#c9c4b0", 2.75, 0.05, 0.18)


@nameboard("name-beach-bar")
def _():
    p = deal("name-beach-bar", "#191716", "#b9541f", (48,))
    p.lettering("BEACH BAR", "anton", p.fit("BEACH BAR", "anton", 356, 53, 6), 206, 38, "#f6f1e2", shade=(4.2, 4.4, "#e8701c"), ang=82, rag=0.7, track=6)
    p.lettering("cold drinks, grilled fish", "caveat", 24, 206, 80, "#f08a2a", ang=78, rag=0.6, track=0.8, loose=0.4)
    # a bottle in its bucket, a fish on the fire
    p.paint(p.poly([(410, 34), (424, 34), (424, 46), (430, 56), (430, 90), (404, 90), (404, 56), (410, 46)]), "#2f7a4a", 88, 0.95, 0.6)
    p.paint(p.rect(405, 60, 429, 78), "#f6f1e2", 88, 0.95, 0.6)
    p.paint(p.star(417, 69, 6.5), "#e8701c", 0, 0.96, 0.4)
    p.paint(p.rect(409, 28, 425, 35, 1.5), "#e8b52a", 0, 0.96, 0.5)
    p.paint(p.lines([[(407.5, 58), (407.5, 88)]], 1.6), "#9fd6ae", 88, 0.8, 0.6)
    fish(p, 466, 46, 62, -8, 1, "snapper", "#050404")
    for k in range(5):
        x = 446 + 10 * k
        p.paint(p.lines([[(x - 3, 91, 5), (x + 2, 82, 5), (x - 1, 74 - 3 * (k % 2), 0.8)]]), "#e8701c", 88, 0.95, 0.7)
        p.paint(p.lines([[(x - 2, 92, 3), (x + 1, 85, 2.4), (x, 80, 0.6)]]), "#fbd04a", 88, 0.95, 0.6)
    return salted(p, 1.0, 1.85, sun=0.12)


@nameboard("name-greenhut")
def _():
    p = deal("name-greenhut", "#3f9142", "#d9d2ba", (24, 48, 72), 0.90)
    p.lettering("GREEN HUT", "caveat", p.fit("GREEN HUT", "caveat", 400, 62, 7), 253, 48, "#f8f3df", shade=(3.4, 3.6, "#12401f"), ang=70, rag=1.0, track=7, loose=1.0)
    return salted(p, 1.35, 1.55)


@nameboard("name-mamas-place")
def _():
    p = enamel("name-mamas-place", NW, NH, "#cf2a20", r=6)
    p.paint(all_over(p), "#d02b20", 0, 0.98, 0, vary=0.05)
    p.paint(np.clip(p.rect(0, 0, NW, NH) - p.rect(6, 6, NW - 6, NH - 6, 14), 0, 1), "#f6c62e", 0, 0.96, 0.8)
    bubble(p, "MAMA'S PLACE", p.fit("MAMA'S PLACE", "archivo", 404, 34, 4.5), 253, 38, [(0, "#ffe066"), (1, "#f4b21f")], "#7a0f10", "#4a0809", track=4.5)
    p.lettering("fufu, banku, love", "kalam", 21, 253, 77, "#fff3d6", ang=78, rag=0.5, track=1.0, loose=0.4)
    for x in (112, 394):
        h = np.maximum(np.maximum(p.oval(x - 4.4, 73, 5.4), p.oval(x + 4.4, 73, 5.4)), p.poly([(x - 9.4, 75), (x + 9.4, 75), (x, 87)]))
        p.paint(h, "#f6c62e", 30, 0.96, 0.6)
    return tinned(p, 1.0, "#e6dccb", 2.55, 0.18)


@nameboard("name-zinc")
def _():
    p = Pic("name-zinc", NW, NH)
    z = lay(scan("CorrugatedSteel005"), p.H, p.W, 1.0, p.seed())
    p.rgb[:] = np.clip(z * 1.02 + 0.04, 0, 1)
    old = p.noise(8, 110, 1.0)
    p.lay_over(step(0.4, 1.7, old), "#9c8468", 0.35)
    # (solid, white round it, black behind: it has to stand off the sheet's waves from 15 m)
    size = p.fit("STILT BAR", "archivo", 420, 54, 13)
    m = p.words("STILT BAR", "archivo", size, 252, 46, track=13)
    ring = p.words("STILT BAR", "archivo", size, 252, 46, track=13, stroke=4.6)
    p.lay_over(nd.gaussian_filter(p.words("STILT BAR", "archivo", size, 252, 46, track=13, stroke=5.6, extrude=(4.2, 4.6)), 0.7 * p.ss), "#160d08", 0.94)
    p.paint(ring, "#fbf6ea", 0, 0.99, 0.35, vary=0.02, hair=0.25)
    p.paint(m, [(0, "#f04a14"), (1, "#d22f0a")], 0, 0.99, 0.35, vary=0.04, hair=0.35)
    p.relief(0.2)
    p.fade(0.10)
    # its rust: off the foot, round the nails, along two crests where the zinc wore through
    n1, n2 = p.noise(2, 26, 0.9, 4, 90), p.noise(1.1, 7, 0.5)
    low = np.clip(1 - (NH - p.Y) / 15, 0, 1) ** 1.2
    c = step(0.75, 1.15, 1.55 * low + 0.36 * n1 + 0.16 * n2 + 0.25 * old - 0.1)
    nail = np.zeros_like(c)
    for x in range(21, 506, 56):
        for y in (13, 83):
            nail = np.maximum(nail, np.exp(-(np.hypot(p.X - x, (p.Y - y)) / 4.2) ** 2))
    c = np.maximum(c, step(0.55, 0.85, nail + 0.18 * n1 + 0.1 * n2))
    c = c * (1 - 0.94 * ring)
    p.chip(c, p.rust(), "#d9d6cc", 0.62)
    # the waves of the sheet itself
    u = 2 * math.pi * p.X / 14.0
    wave = 0.90 + 0.26 * np.cos(u - 0.75) - 0.13 * np.clip(-np.cos(u), 0, 1)
    p.rgb *= mix(wave * all_over(p), 0.98 + 0.34 * (wave - 0.88), ring)[..., None]
    p.glaze(np.exp(-((p.Y - 1.0) / 1.4) ** 2) * all_over(p), "#000000", 0.35)
    for x in range(21, 506, 56):
        for y in (13, 83):
            p.screw(x, y, 2.6)
    p.grime(0.22, 0.06)
    p.cut(step(-0.3, 0.3, NH - 0.9 + 0.9 * np.cos(u) - p.Y) * step(-0.3, 0.3, p.Y - 0.6))
    return p


@nameboard("name-the-canoe")
def _():
    p = strake("name-the-canoe", "#e7b22b", "#2c6a7a", NW, NH)
    p.seams = (32, 64)
    band(p, -4, 14, "#b9231d")
    tris(p, 0, NW, 0, 13, 26, ["#f3ead2", "#17140f"], 1)
    band(p, 14, 17, "#17140f")
    band(p, 80, 100, "#17478c")
    for k in range(17):
        diamond(p, 15 + k * 29.8, 88.4, 12, 6.4, ("#f3ead2", "#17140f", "#efb727" if k % 2 else "#c5281f"))
    band(p, 77.5, 80.4, "#17140f")
    p.lettering("THE CANOE", "slab", p.fit("THE CANOE", "slab", 320, 40, 4), 253, 48, "#f6efdc", shade=(3.2, 3.4, "#17140f"), line=(1.6, "#b9231d"), ang=82, rag=0.9, track=4, loose=0.6)
    for q in (-1, 1):
        x = 253 + q * 216
        p.paint(p.oval(x, 47, 25, 16), "#17140f", 0, 0.96, 0.8)
        p.paint(p.oval(x, 47, 22, 13), "#f4eedd", 0, 0.96, 0.8)
        p.paint(p.oval(x, 47, 11.5), "#0f6b45", 0, 0.96, 0.7)
        p.paint(p.oval(x, 47, 5.6), "#17140f", 0, 0.97, 0.5)
        p.paint(p.oval(x - 3.6, 43.4, 2.4), "#ffffff", 0, 0.97, 0.4)
    return beached(p, p.seams, 1.0, 1.75)


@nameboard("name-high-tide")
def _():
    t = np.linspace(0, 1, 26)
    g = np.random.default_rng(5)
    up, lo = 9 + 5 * np.sin(t * 7 + 1) + g.normal(0, 1.2, 26), 87 - 4 * np.sin(t * 6 + 2.4) + g.normal(0, 1.2, 26)
    pts = [(2, 52), (9, 30)] + [(18 + 462 * a, b) for a, b in zip(t, up)] + [(497, 34), (504, 48), (490, 57), (500, 70)] + [(480 - 460 * a, b) for a, b in zip(t, lo[::-1])] + [(10, 74)]
    p = drift("name-high-tide", "#a99a86", "#ece9df", pts, 1.3)
    p.lettering("High Tide", "marker", p.fit("High Tide", "marker", 330, 52, 4), 262, 46, "#1f6fa3", shade=(2.4, 2.6, "#9fc4cf"), ang=72, rag=1.0, track=4, loose=1.0, skew=0.05)
    ripples(p, 96, 432, 82, "#1f6fa3", 2.6, 21, 2.2)
    p.relief(0.5)
    n1, n2 = p.noise(1.6, 26, 0.8, 11, 0), p.noise(1.0, 6, 0.4, 3, 0)
    c = np.maximum(step(1.15, 1.45, n1 * 0.7 + 0.3 * n2 + 0.45 * p.noise(30, 300)), step(3.4, 2.4, p.edge + 1.2 * n1))
    p.chip(c, p.wood, "#f4f0e4", 0, 0.30)
    rounded(p)
    p.grime(0.14, 0.05)
    for x, y in ((24, 44), (482, 46)):
        p.screw(x, y, 2.8)
    return p


@nameboard("name-pavilion")
def _():
    p = enamel("name-pavilion", NW, NH, "#5b1218", r=2)
    p.paint(all_over(p), [(0, "#681720"), (1, "#4a0d13")], 0, 0.99, 0, vary=0.04, hair=0.5)
    m = p.words("THE PAVILION", "playfair", p.fit("THE PAVILION", "playfair", 384, 38, 9), 253, 48, track=9)
    p.paint(np.roll(m, (4, 3), (0, 1)), "#24050a", 0, 0.9, 0.5)
    p.paint(m, "#f5efe2", 82, 0.97, 0.35, hair=0.5)
    for y in (13, 83):
        p.paint(p.rect(26, y - 0.9, NW - 26, y + 0.9), "#f5efe2", 0, 0.95, 0.5)
        p.paint(p.poly([(253, y - 5), (260, y), (253, y + 5), (246, y)]), "#f5efe2", 0, 0.95, 0.4)
    return tinned(p, 0.85, "#d8cbbd", 2.7, 0.06, 0.16)


@nameboard("name-strip-top")
def _():
    p = enamel("name-strip-top", NW, NH, "#f0c022", r=5)
    p.paint(all_over(p), "#f1c123", 0, 0.98, 0, vary=0.05)
    p.paint(p.poly([(0, 85), (NW, 79), (NW, NH), (0, NH)]), "#137242", 0, 0.97, 0.7)
    p.paint(p.poly([(0, 0), (NW, 0), (NW, 8), (0, 12)]), "#cf2a20", 0, 0.97, 0.7)
    f = p.fit("TOP OF THE STRIP", "anton", 384, 52, 2)
    p.lettering("TOP OF THE STRIP", "anton", f, 206, 47, "#0f5f36", shade=(2.8, 3.0, "#fff3c0"), ang=82, rag=0.6, track=2, skew=0.12)
    arrow(p, 412, 494, 46, 18, "#cf2a20", "#5a0b0c")
    return tinned(p, 1.1, "#e6e0cc", 2.5, 0.20)


@nameboard("name-last-stop")
def _():
    """off the back of a tro-tro"""
    p = enamel("name-last-stop", NW, NH, "#1a1715", r=4)
    for k, c in enumerate(("#cd271e", "#f1bb24", "#13713f")):
        p.paint(p.poly([(-20 + 0, 6 + k * 9), (150, 6 + k * 9), (176, 15 + k * 9), (150, 15 + k * 9), (-20, 15 + k * 9)]), c, 0, 0.97, 0.6)
        p.paint(p.poly([(NW + 20, 6 + k * 9), (NW - 150, 6 + k * 9), (NW - 176, 15 + k * 9), (NW - 150, 15 + k * 9), (NW + 20, 15 + k * 9)]), c, 0, 0.97, 0.6)
    p.paint(p.rect(0, 78, NW, NH), "#f1bb24", 0, 0.97, 0.7)
    for k in range(26):
        p.paint(p.poly([(k * 20 - 4, 78), (k * 20 + 6, 78), (k * 20 - 2, NH), (k * 20 - 12, NH)]), "#1a1715", 80, 0.97, 0.5)
    m = p.words("LAST STOP", "bangers", p.fit("LAST STOP", "bangers", 330, 52, 5), 253, 33, track=5)
    p.paint(nd.maximum_filter(np.maximum(m, np.roll(m, (9, 8), (0, 1))), 13), "#0d0b0a", 0, 0.98, 0.5)
    p.paint(np.roll(m, (9, 8), (0, 1)), "#cd271e", 0, 0.97, 0.5)
    p.paint(m, [(0, "#fff3a8"), (0.5, "#f7c62c"), (1, "#ef8a1e")], 82, 0.97, 0.5)
    e = p.rect(140, 60, 366, 80, 9)
    p.paint(nd.maximum_filter(e, 7), "#0d0b0a", 0, 0.98, 0.5)
    p.paint(e, "#f6f0df", 0, 0.97, 0.5)
    p.lettering("one more, then home", "kalam", 17.5, 253, 69.5, "#cd271e", ang=80, rag=0.35, track=0.6)
    for x in (52, 454):
        p.paint(p.star(x, 54, 15), "#f1bb24", 30, 0.96, 0.6)
        p.paint(p.star(x, 54, 8), "#cd271e", 30, 0.96, 0.5)
    return tinned(p, 1.05, "#ddd6c4", 2.55, 0.14)


@nameboard("name-poolbar-t")
def _():
    p = varnished("name-poolbar-t", "#5b2d12", "#bd7a35", 1.6, 0.20)
    e = np.minimum(np.minimum(p.X, NW - p.X), np.minimum(p.Y, NH - p.Y)) * all_over(p)
    for a, c, k in ((9, "#1d0d04", 0.6), (10.4, "#ffdca0", 0.25), (1.0, "#1d0d04", 0.5)):   # a bead run round it
        p.lay_over(np.exp(-((e - a) / 0.8) ** 2), c, k)
    # (cream, with a dark edge and a dark drop behind: brass on brown could not be read from 15 m)
    size = p.fit("TERRACE BAR", "playfair", 418, 46, 8)
    back = p.words("TERRACE BAR", "playfair", size, 252, 47, track=8, stroke=4.6, extrude=(3.2, 3.4))
    p.lay_over(nd.gaussian_filter(back, 0.6 * p.ss), "#160803", 0.95)
    p.lettering("TERRACE BAR", "playfair", size, 252, 47, "#fff1cf", line=(1.6, "#c8913a"), ang=82, rag=0.35, track=8, stroke=1.3)
    p.scratch(18, 0.25, "#f0d8b0")
    p.lay_over(step(1.55, 2.0, p.noise(4, 50, 1.0, 6, 0)) * (1 - back), "#c9b08c", 0.35)       # where the varnish has gone white
    p.grime(0.14, 0.05)
    for x in (16, 490):
        p.lay_over(p.oval(x, 48, 4.6), "#7d5f22")
        p.lay_over(p.oval(x - 0.8, 47.2, 3.2), "#d9b862", 0.8)
        p.lay_over(p.lines([[(x - 2.6, 49), (x + 2.6, 47)]], 0.9), "#2a1c08")
    return p


def tube(p: Pic, a, b, wa, wb, c, light, line="#1a0f08"):
    """a drawn-out tube from a to b, light along its upper side"""
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    nx, ny = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
    if ny > 0:
        nx, ny = -nx, -ny
    q = lambda o, w, t: (o[0] + nx * w * t, o[1] + ny * w * t)
    outlined(p, p.poly([q(a, wa, 0.5), q(b, wb, 0.5), q(b, wb, -0.5), q(a, wa, -0.5)]), c, line, 0.9)
    p.paint(p.lines([[(*q(a, wa, 0.22), wa * 0.17), (*q(b, wb, 0.22), wb * 0.17)]]), light, 0, 0.85, 0.5)


def gull(p: Pic, x, y, s, flip=1, line="#1b2c4a"):
    """on the wind: grey above, white below, black tips"""
    X = lambda a: x + flip * s * a
    wing = lambda k: [[(X(-1.0), y - s * 0.30, 0.4 * k), (X(-0.62), y - s * 0.50, s * 0.10 * k), (X(-0.24), y - s * 0.20, s * 0.17 * k), (X(0.02), y, s * 0.15 * k)],
                      [(X(0.92), y - s * 0.46, 0.4 * k), (X(0.60), y - s * 0.56, s * 0.09 * k), (X(0.26), y - s * 0.22, s * 0.16 * k), (X(0.04), y, s * 0.15 * k)]]
    body = [[(X(-0.34), y + s * 0.13, s * 0.04), (X(-0.10), y + s * 0.07, s * 0.16), (X(0.14), y + s * 0.02, s * 0.19), (X(0.34), y - s * 0.02, s * 0.13)]]
    m = p.lines(wing(1) + body)
    outlined(p, m, "#f6f4ea", line, 1.0)
    p.paint(p.lines([[(X(-0.80), y - s * 0.43, s * 0.05), (X(-0.58), y - s * 0.50, s * 0.055), (X(-0.24), y - s * 0.23, s * 0.07)], [(X(0.76), y - s * 0.53, s * 0.045), (X(0.58), y - s * 0.55, s * 0.05), (X(0.28), y - s * 0.26, s * 0.065)]]), "#9fb2bf", 20, 0.9, 0.6)
    p.paint(p.lines([[(X(-1.0), y - s * 0.30, 0.6), (X(-0.80), y - s * 0.42, s * 0.055)], [(X(0.92), y - s * 0.46, 0.6), (X(0.76), y - s * 0.52, s * 0.05)]]), "#20262c", 20, 0.95, 0.5)
    p.paint(p.poly([(X(0.40), y - s * 0.06), (X(0.56), y), (X(0.40), y + s * 0.03)]), "#eca12c", 0, 0.96, 0.4)
    p.paint(p.oval(X(0.34), y - s * 0.045, s * 0.025), "#14181c", 0, 0.97, 0.3)


def anchor(p: Pic, x, y, s, c, line=None):
    """s: how tall"""
    t = np.linspace(math.radians(12), math.radians(168), 22)
    runs = [[(x, y - s * 0.30), (x, y + s * 0.44)], [(x - s * 0.21, y - s * 0.17), (x + s * 0.21, y - s * 0.17)]]
    m = np.maximum(p.lines(runs, s * 0.095), p.lines([[(x + s * 0.36 * math.cos(a), y + s * 0.10 + s * 0.36 * math.sin(a), s * (0.06 + 0.055 * math.sin(a))) for a in t]]))
    m = np.maximum(m, p.ring(x, y - s * 0.39, s * 0.085, s * 0.055))
    for q in (-1, 1):
        m = np.maximum(m, p.poly([(x + q * s * 0.36, y - s * 0.03), (x + q * s * 0.47, y + s * 0.20), (x + q * s * 0.22, y + s * 0.20)]))
        m = np.maximum(m, p.oval(x + q * s * 0.22, y - s * 0.17, s * 0.065))
    if line:
        p.paint(np.roll(m, (round(2.2 * p.ss), round(2.2 * p.ss)), (0, 1)), line, 0, 0.95, 0.6)
    p.paint(m, c, 60, 0.95, 0.7)
    return m


def turtle(p: Pic, x, y, s, turn=-12.0, line="#0c2b18"):
    """a green turtle from above, swimming; s: how long its shell is"""
    a = math.radians(turn)
    R = lambda u, v: (x + s * (u * math.cos(a) - v * math.sin(a)), y + s * (u * math.sin(a) + v * math.cos(a)))
    limb = [[(*R(0.30, -0.24), s * 0.16), (*R(0.46, -0.52), s * 0.17), (*R(0.26, -0.80), s * 0.03)], [(*R(0.30, 0.24), s * 0.16), (*R(0.40, 0.54), s * 0.17), (*R(0.14, 0.80), s * 0.03)],
            [(*R(-0.36, -0.20), s * 0.12), (*R(-0.56, -0.38), s * 0.13), (*R(-0.70, -0.42), s * 0.04)], [(*R(-0.36, 0.20), s * 0.12), (*R(-0.58, 0.34), s * 0.13), (*R(-0.72, 0.36), s * 0.04)],
            [(*R(0.44, 0), s * 0.18), (*R(0.66, 0), s * 0.21), (*R(0.74, 0), s * 0.13)], [(*R(-0.46, 0), s * 0.08), (*R(-0.60, 0), s * 0.02)]]
    m = p.lines(limb)
    outlined(p, m, "#cfae4e", line, 1.1)
    X, Y = p.X - x, p.Y - y
    u, v = (X * math.cos(a) + Y * math.sin(a)) / s, (-X * math.sin(a) + Y * math.cos(a)) / s
    # the skin's scales, the shell's plates
    n = np.sin(u * 62) * np.sin(v * 62 + 1.6 * np.sin(u * 31))
    p.lay_over(m * step(0.05, 0.4, n), "#6f7a2c", 0.75)
    r = np.hypot(u / 0.50, v / (0.40 - 0.10 * u))
    sh = np.clip((1 - r) * s * 0.38 * p.ss + 0.5, 0, 1)
    outlined(p, sh, "#3f7a34", line, 1.2)
    pts = [(k * 0.185 - 0.37, 0.0) for k in range(5)] + [(k * 0.21 - 0.31, q * 0.205) for k in range(4) for q in (-1, 1)] + [(0.53 * math.cos(b), 0.45 * math.sin(b)) for b in np.linspace(0, 2 * math.pi, 23)[:-1]]
    d = np.stack([np.hypot(u - px, (v - py) * 1.05) for px, py in pts])
    o = np.partition(d, 1, axis=0)
    w = o[1] - o[0]
    p.lay_over(sh * step(0.10, 0.02, w), "#d8c463", 0.85)
    p.lay_over(sh * step(0.10, 0.17, w), "#7fae45", 0.55)
    p.lay_over(sh * np.exp(-((r - 0.96) / 0.05) ** 2), line, 0.6)
    p.rgb *= (1 + 0.22 * sh * np.clip(-(u * 0.35 + v * 0.9), -0.5, 0.5))[..., None]
    for q in (-1, 1):
        p.paint(p.oval(*R(0.69, q * 0.075), s * 0.028), "#12100c", 0, 0.97, 0.3)


def heron(p: Pic, x, y, s, line="#000000"):
    """standing in the shallows; x, y its feet, s its height"""
    R = lambda pts: [(x + s * q[0], y + s * q[1], *(s * w for w in q[2:])) for q in pts]
    p.paint(p.lines([R([(-0.02, -0.40, 0.030), (0.00, -0.20, 0.024), (-0.02, 0.0, 0.028)]), R([(-0.10, -0.40, 0.030), (-0.05, -0.22, 0.024), (-0.13, -0.06, 0.022), (-0.07, 0.0, 0.022)])]), "#d8892a", 88, 0.96, 0.4)
    body = p.lines([R([(-0.40, -0.31, 0.02), (-0.24, -0.42, 0.14), (-0.06, -0.50, 0.21), (0.08, -0.56, 0.16), (0.15, -0.62, 0.10)])])
    neck = p.lines([R([(0.13, -0.60, 0.12), (0.20, -0.66, 0.085), (0.15, -0.74, 0.066), (0.10, -0.81, 0.062), (0.15, -0.89, 0.066), (0.21, -0.915, 0.078), (0.27, -0.905, 0.05)])])
    p.paint(neck, "#dfe3e0", 88, 0.96, 0.5)
    p.paint(body, "#8794a0", 25, 0.96, 0.6)
    p.paint(p.lines([R([(-0.44, -0.27, 0.008), (-0.28, -0.40, 0.055), (-0.08, -0.47, 0.075)]), R([(-0.36, -0.29, 0.008), (-0.20, -0.36, 0.04), (0.0, -0.44, 0.045)])]), "#46525e", 25, 0.93, 0.7)
    p.paint(p.lines([R([(0.06, -0.52, 0.010), (0.12, -0.45, 0.018), (0.12, -0.37, 0.004)]), R([(0.10, -0.54, 0.010), (0.17, -0.47, 0.016), (0.18, -0.40, 0.004)])]), "#eef0ea", 80, 0.9, 0.5)
    p.paint(p.lines([R([(0.24, -0.935, 0.030), (0.15, -0.945, 0.030), (0.03, -0.90, 0.006)])]), "#1d2a38", 10, 0.96, 0.4)
    p.paint(p.poly(R([(0.27, -0.932), (0.56, -0.868), (0.27, -0.880)])), "#f0a52c", 10, 0.97, 0.4)
    p.paint(p.oval(x + 0.235 * s, y - 0.918 * s, 0.013 * s), "#120c06", 0, 0.98, 0.2)


def cane(p: Pic, a, b, w, c="#d9b064", dark="#6d4a1c", seed=0):
    """a length of bamboo laid on the board: round, with its joints, its sawn ends"""
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    y0, y1 = int(max(0, (min(a[1], b[1]) - w * 1.5) * p.ss)), int(min(p.H, (max(a[1], b[1]) + w * 1.8) * p.ss))
    x0, x1 = int(max(0, (min(a[0], b[0]) - w * 1.5) * p.ss)), int(min(p.W, (max(a[0], b[0]) + w * 1.8) * p.ss))
    bx = (slice(y0, y1), slice(x0, x1))
    X, Y = p.X[:, bx[1]] - a[0], p.Y[bx[0], :] - a[1]
    s = X * ux + Y * uy
    v = -X * uy + Y * ux                                              # (across, down the page for a cane laid left to right)
    if ux < 0 or (abs(ux) < 1e-6 and uy > 0):
        v = -v
    g = np.random.default_rng(seed)
    joints = np.arange(g.uniform(4, 9), L, 13.5)
    j = np.min(np.abs(s[..., None] - joints), -1) if len(joints) else np.full(s.shape, 99.0)
    hw = w / 2 * (1 + 0.13 * np.exp(-(j / 1.0) ** 2))
    m = np.clip((hw - np.abs(v)) * p.ss + 0.5, 0, 1) * np.clip((s + 0.5) * p.ss, 0, 1) * np.clip((L + 0.5 - s) * p.ss, 0, 1)
    q = v / hw
    k = 0.34 + 0.72 * np.sqrt(np.clip(1 - (q * 0.96 + 0.12) ** 2, 0, 1)) + 0.42 * np.exp(-((q + 0.36) / 0.20) ** 2)
    col = rgb(c) * (1 + 0.05 * np.sin(v * 9 + 0.3 * s) + 0.06 * np.sin(s * 0.21 + seed))[..., None]
    col = mix(rgb(dark), col, np.clip(k, 0, 1)[..., None]) * (1 + 0.45 * np.clip(k - 1, 0, 1))[..., None]
    col = col * (1 - 0.55 * np.exp(-((j - 0.1) / 0.55) ** 2) + 0.16 * np.exp(-((j - 1.4) / 0.6) ** 2))[..., None]
    sh = np.zeros((p.H, p.W), F32)
    sh[bx] = m
    p.glaze(nd.gaussian_filter(np.roll(sh, (round(2.2 * p.ss), round(1.8 * p.ss)), (0, 1)), 0.9 * p.ss), "#0e0703", 0.72)
    p.rgb[bx] = mix(p.rgb[bx], np.clip(col, 0, 1), m[..., None])


CANES = {"B": [((0, 1), (0, 0)), ((0, 0.04), (0.86, 0.04)), ((0, 0.5), (0.86, 0.5)), ((0, 0.96), (0.95, 0.96)), ((0.80, 0.02), (0.80, 0.46)), ((0.90, 0.52), (0.90, 0.98))],
         "A": [((0, 1), (0.5, 0)), ((1, 1), (0.5, 0)), ((0.20, 0.64), (0.80, 0.64))], "M": [((0, 1), (0.02, 0)), ((1, 1), (0.98, 0)), ((0.04, 0.02), (0.5, 0.66)), ((0.96, 0.02), (0.5, 0.66))],
         "O": [((0, 0.98), (0, 0.02)), ((1, 0.98), (1, 0.02)), ((0, 0.04), (1, 0.04)), ((0, 0.96), (1, 0.96))], "H": [((0, 1), (0, 0)), ((1, 1), (1, 0)), ((0, 0.5), (1, 0.5))],
         "U": [((0, 0.98), (0, 0)), ((1, 0.98), (1, 0)), ((0, 0.95), (1, 0.95))], "T": [((0.5, 1), (0.5, 0.05)), ((0, 0.04), (1, 0.04))]}


def slats(name, scale=0.62, turn=0, tone="#ffffff", k=0.75) -> Pic:
    """split bamboo side by side, from the scan"""
    p = Pic(name, NW, NH)
    sd = p.seed()
    c, o = lay(scan("Bamboo001C"), p.H, p.W, scale, sd, turn), lay(scan("Bamboo001C", "AmbientOcclusion"), p.H, p.W, scale, sd, turn)
    h = lay(scan("Bamboo001C", "Displacement"), p.H, p.W, scale, sd, turn)
    gy, gx = np.gradient(nd.gaussian_filter(h, 0.6))
    p.rgb[:] = np.clip(c * 1.35 * rgb(tone) * ((1 - k) + k * o ** 1.6)[..., None] * (1 - np.clip((gx * 0.55 + gy * 0.8) * 9, -0.45, 0.45))[..., None], 0, 1)
    p.seams = ()
    return p


@nameboard("name-the-lookout")
def _():
    p = varnished("name-the-lookout", "#1c110a", "#4a2f1d", 1.7, 0.06)
    p.lettering("THE LOOKOUT", "anton", p.fit("THE LOOKOUT", "anton", 356, 54, 6), 304, 48, "#d9601f", shade=(3.0, 3.2, "#0a0502"), hi="#f6a56a", ang=82, rag=0.8, track=6)
    x, y = 66, 50
    for q in (-15, 3, 19):
        p.paint(p.lines([[(x - 1, y, 3.4), (x + q, 93, 2.4)]]), "#8a5a2c", 85, 0.96, 0.5)
    tube(p, (x - 40, y + 13), (x - 16, y + 5.4), 9, 9, "#8f2f16", "#e2824e")
    tube(p, (x - 18, y + 6), (x + 8, y - 2.2), 13, 13, "#b98a2e", "#f8e29a")
    tube(p, (x + 6, y - 1.6), (x + 38, y - 11.8), 18, 20, "#d9601f", "#f8b98a")
    tube(p, (x + 37, y - 11.5), (x + 42, y - 13.1), 24, 24, "#b98a2e", "#f8e29a")
    p.paint(p.oval(x, y + 3, 5), "#b98a2e", 0, 0.96, 0.5)
    p.relief(0.5)
    p.fade(0.10)
    p.wood = p.rgb * 0 + rgb("#6a5442")
    flaked(p, 0.55, "#c98a5a", 1.95)
    p.scratch(20, 0.3, "#d8b48c")
    p.grime(0.15, 0.05)
    for a in (9, 497):
        p.screw(a, 48, 2.8)
    return p


@nameboard("name-pink")
def _():
    p = enamel("name-pink", NW, NH, "#e8307c", r=14)
    p.paint(all_over(p), [(0, "#ee3f88"), (1, "#d81f6a")], 0, 0.98, 0, vary=0.05)
    keyline(p, "#fbd0de", 6, 2.0, 11)
    bubble(p, "PINK BAR", p.fit("PINK BAR", "archivo", 340, 42, 7), 253, 46, [(0, "#ffffff"), (1, "#fbdfe8")], "#8a0f45", "#5d0830", fat=2.6, track=7, r=2.2, shine="#ffffff", drop=(3.6, 4.0))
    for x, y, r in ((44, 36, 9), (62, 58, 5.5), (38, 64, 4), (462, 36, 6), (444, 60, 9.5), (470, 62, 4)):
        p.paint(p.ring(x, y, r, 2.0), "#ffe6ef", 0, 0.93, 0.5)
        p.paint(p.oval(x - r * 0.35, y - r * 0.4, r * 0.2), "#ffffff", 0, 0.95, 0.3)
    return tinned(p, 0.95, "#f1d3dc", 2.6, 0.16)


@nameboard("name-cream-corner")
def _():
    p = enamel("name-cream-corner", NW, NH, "#f0e3c0", r=5)
    p.paint(all_over(p), "#f1e4c2", 0, 0.98, 0, vary=0.04)
    p.paint(np.clip(p.rect(0, 0, NW, NH) - p.rect(5, 5, NW - 5, NH - 5, 8), 0, 1), "#5a2c17", 0, 0.96, 0.7)
    p.lettering("Cream Corner", "kalam", p.fit("Cream Corner", "kalam", 372, 50, 1), 253, 42, "#55260f", shade=(2.2, 2.4, "#d9b98a"), ang=74, rag=0.7, track=1, skew=0.10)
    swash(p, 96, 420, 80, "#55260f", 5.0, 3.0)
    return tinned(p, 1.0, "#d8c8a0", 2.6, 0.08, 0.24)


@nameboard("name-purple")
def _():
    p = slats("name-purple", 0.62, 0, "#fff0d6", 0.6)
    p.rgb = np.clip(p.rgb * 1.28 + 0.03, 0, 1)
    for y in (12, 84):                                                    # the battens it is tied to
        cane(p, (-4, y), (NW + 4, y), 8, "#a37a3c", "#3b2510", int(y))
        for x in range(26, 500, 64):
            p.paint(p.lines([[(x - 3, y - 6), (x + 3, y + 6)], [(x + 3, y - 6), (x - 3, y + 6)]], 1.8), "#2e1d10", 60, 0.95, 0.4)
    m = p.words("THATCH HUT", "slab", p.fit("THATCH HUT", "slab", 436, 47, 6), 253, 48, track=6)
    p.paint(m, "#1e0d33", 85, 0.96, 0.6)
    p.relief(0.3)
    p.glaze(m * step(0.6, 1.5, p.noise(1.4, 26, 0.6, 9, 90)), "#ffffff", 0.0)
    gr = step(0.9, 1.6, p.noise(1.0, 9, 0.5, 14, 90))
    p.lay_over(m * gr, "#9a7440", 0.35)
    p.grime(0.22, 0.06)
    return p


@nameboard("name-blue-round")
def _():
    """an old longboard hung on two hooks"""
    p = Pic("name-blue-round", NW, NH, "#efe9d6")
    t = np.linspace(0, 1, 260)
    w = nd.gaussian_filter1d(np.interp(t, (0, 0.012, 0.05, 0.12, 0.25, 0.42, 0.58, 0.75, 0.89, 0.965, 0.99, 1.0), (0.22, 0.36, 0.56, 0.76, 0.93, 1.0, 0.99, 0.90, 0.68, 0.40, 0.22, 0.0)), 2.5, mode="nearest") * 45
    w[-1] = 0
    x = 3 + 500 * t
    p.cut(p.poly(list(zip(x, 48 - w)) + list(zip(x[::-1], 48 + w[::-1]))))
    d = (nd.distance_transform_edt(np.pad(p.a > 0.5, 1))[1:-1, 1:-1] / p.ss).astype(F32)
    for y, h, c in ((9, 8, "#1c5fa8"), (18.5, 4, "#69aee0"), (87, 8, "#1c5fa8"), (77.5, 4, "#69aee0")):
        p.paint(p.rect(-9, y - h / 2, 520, y + h / 2), c, 0, 0.98, 0.4, vary=0.03, hair=0.4)
    p.lettering("THE BLUE ROUND", "bangers", p.fit("THE BLUE ROUND", "bangers", 356, 34, 3), 250, 42, "#123f7c", shade=(2.2, 2.4, "#8cc3e6"), ang=80, rag=0.4, track=3)
    p.lettering("surf, sip, sleep", "caveat", 17.5, 250, 68, "#1c5fa8", ang=78, rag=0.4, track=1.2)
    for q in (-1, 1):
        ripples(p, 250 + q * 92 - 24, 250 + q * 92 + 24, 70, "#1c5fa8", 2.2, 12, 1.8)
    p.lay_over(np.exp(-((p.Y - 48) / 0.6) ** 2) * all_over(p), "#7a5230", 0.40)
    gy, gx = np.gradient(nd.gaussian_filter(d, 1.5 * p.ss))
    f = (gx * 0.55 + gy * 0.8) * p.ss
    p.glaze(all_over(p) * (0.12 + 0.05 * p.noise(20, 200)), "#d9c48a")
    p.rgb *= (1 + 0.34 * f * np.exp(-np.clip(d, 0, None) / 5.5) - 0.26 * np.exp(-np.clip(d, 0, None) / 1.4))[..., None]
    n1, n2 = p.noise(2, 14, 0.7), p.noise(1.1, 5, 0.4)
    p.chip(step(0.5, -0.4, d - 1.9 * np.clip(p.noise(16, 110), -0.3, 3) - 0.8 * n1 + 0.4 * n2), rgb("#b08a4a") * (1 + 0.12 * n2)[..., None], "#fbf7ea", 0, 0.3)
    p.scratch(26, 0.4, "#fbf7ea", 0.25)
    p.scratch(12, 0.3, "#5a4630", 0.15)
    p.grime(0.16, 0.05)
    for a in (92, 408):
        p.screw(a, 48, 3.0)
    return p


@nameboard("name-west2")
def _():
    """a mat of palm leaf, bound at its edges, the name put on with a wide brush"""
    p = Pic("name-west2", NW, NH)
    sd = p.seed()
    c, o, h = (lay(scan("Wicker010A", k), p.H, p.W, 0.46, sd) for k in ("Color", "AmbientOcclusion", "Displacement"))
    gy, gx = np.gradient(nd.gaussian_filter(h, 0.6))
    p.rgb[:] = np.clip(c * 1.50 * rgb("#fff0cf") * (0.25 + 0.75 * o)[..., None] * (1 - np.clip((gx * 0.55 + gy * 0.8) * 7, -0.4, 0.4))[..., None] * (1 + 0.07 * p.noise(12, 160))[..., None], 0, 1)
    x = p.X - 253
    for q in (-1, 1):                                                                # two dyed stripes at each end
        for a, b, k in ((206, 214, "#7a1f1a"), (220, 224, "#1d1a16")):
            p.glaze(step(-0.4, 0.4, q * x - a) * step(0.4, -0.4, q * x - b) * all_over(p), k, 0.80)
    p.lettering("WEST HUT", "caveat", p.fit("WEST HUT", "caveat", 340, 64, 8), 253, 48, "#17130f", ang=10, load=0.90, rag=1.3, track=8, loose=1.4)
    p.relief(0.4)
    d = p.rough_edge(p.rect(3, 4, 503, 92, 3), 0.9, 2, 22)
    p.cut(step(-0.3, 0.3, d))
    e = np.clip(5.5 - d, 0, 5.5) / 5.5
    b = step(5.6, 5.0, d)
    tw = np.sin((p.X * 1.0 + p.Y * 0.9) * 1.5)
    p.lay_over(b, rgb("#a98247") * (0.55 + 0.55 * np.sqrt(np.clip(1 - (2 * e - 1) ** 2, 0, 1)) + 0.16 * tw)[..., None])
    p.glaze(np.exp(-((d - 6.6) / 1.0) ** 2), "#1d1208", 0.7)
    p.grime(0.25, 0.08)
    return p


@nameboard("name-salt-air")
def _():
    p = deal("name-salt-air", "#b8d7de", "#f0e8d2", (33, 64), 0.90)
    p.lettering("Salt Air", "flow", p.fit("Salt Air", "flow", 304, 60, 3), 286, 46, "#112a55", ang=74, rag=0.6, track=3, stroke=0.9, loose=0.3)
    gull(p, 82, 54, 56)
    swash(p, 176, 420, 84, "#16305a", 3.6, 2.6)
    return salted(p, 1.2, 1.95)


@nameboard("name-bamboo-hut")
def _():
    p = slats("name-bamboo-hut", 0.86, 1, "#cfa878", 0.8)
    p.rgb = p.rgb * 0.62
    text, wide, gap, y0, y1, k = "BAMBOO HUT", {"M": 42, "A": 35, " ": 16}, 14.5, 18, 78, 0
    run = [wide.get(c, 29) for c in text]
    x = 253 - (sum(run) + gap * (len(text) - 1)) / 2
    for c, q in zip(text, run):
        for a, b in CANES.get(c, ()):
            k += 1
            j = lambda: p.r.normal() * 0.7
            cane(p, (x + a[0] * q + j(), y0 + a[1] * (y1 - y0) + j()), (x + b[0] * q + j(), y0 + b[1] * (y1 - y0) + j()), 7.6, "#f0cf80", "#7a5420", k)
        x += q + gap
    for a in (14, 492):                                                              # lashed to its posts
        for i in range(5):
            rope(p, (a - 5 + 2.4 * i, -3), (a - 6 + 2.4 * i, NH + 3), 2.3, "#b99a62")
    p.grime(0.16, 0.06)
    return p


@nameboard("name-net-loft")
def _():
    t = np.linspace(0, 1, 26)
    g = np.random.default_rng(11)
    up, lo = 12 - 6 * np.sin(t * 5) + g.normal(0, 1.4, 26), 86 + 4 * np.sin(t * 8) + g.normal(0, 1.2, 26)
    pts = [(3, 40), (14, 24)] + [(24 + 458 * a, b) for a, b in zip(t, up)] + [(492, 22), (503, 40), (494, 52), (502, 66)] + [(486 - 466 * a, b) for a, b in zip(t, lo[::-1])] + [(4, 66)]
    p = drift("name-net-loft", "#8f8577", None, pts, 1.6)
    m = p.words("THE NET LOFT", "anton", p.fit("THE NET LOFT", "anton", 326, 48, 6), 294, 49, track=6)
    p.paint(m, "#f3ecd8", 82, 0.95, 0.9)
    p.relief(0.5)
    n1, n2 = p.noise(1.6, 26, 0.8, 11, 0), p.noise(1.0, 6, 0.4, 3, 0)
    p.chip(m * step(1.2, 1.5, 0.8 * n1 + 0.3 * n2 + 0.3), p.wood * 0.9, "#ffffff", 0, 0.25)
    rounded(p)
    # an orange float on its line, a rag of net behind it
    x, y, r = 66, 50, 27
    net = np.zeros((p.H, p.W), F32)
    for k in range(-9, 16):
        for s in (-1, 1):
            net = np.maximum(net, p.lines([[(k * 11 + s * q * 60 + 3 * math.sin(q * 6 + k), q * 100 + 2 * math.sin(k * 2 + q * 5)) for q in np.linspace(-0.1, 1.1, 14)]], 1.3))
    lim = step(0, -14, np.hypot((p.X - 58) / 1.15, p.Y - 48) - 52 + 5 * p.noise(12, 60))
    p.glaze(np.roll(net * lim, (5, 4), (0, 1)) * p.a, "#000000", 0.45)
    p.lay_over(net * lim * p.a, "#2f7d6d", 0.95)
    b = p.oval(x, y, r)
    p.glaze(nd.gaussian_filter(np.roll(b, (12, 10), (0, 1)), 6) * p.a, "#000000", 0.6)
    u, v = (p.X - x) / r, (p.Y - y) / r
    z = np.sqrt(np.clip(1 - u * u - v * v, 0, 1))
    lam = np.clip(-0.45 * u - 0.62 * v + 0.64 * z, 0, 1)
    p.lay_over(b, rgb("#e85f1a") * (0.30 + 0.85 * lam)[..., None] + (0.55 * np.clip(lam - 0.90, 0, 1) ** 1 * 4)[..., None])
    p.lay_over(b * np.exp(-((v * 0.96 + 0.28 * u) / 0.045) ** 2), "#7a2a08", 0.7)
    p.lay_over(b * step(0.9, 1.7, p.noise(2, 16, 0.7)), "#e9c9a8", 0.35)
    for q in (0.92, -0.92):
        e = p.oval(x + r * 0.30 * q, y - r * 0.92 * (1 if q > 0 else -1), 5.4, 4.4)
        p.lay_over(e, "#8a2f0a")
        p.lay_over(p.oval(x + r * 0.30 * q, y - r * 0.92 * (1 if q > 0 else -1), 2.6, 2.0), "#1a0a04")
    p.grime(0.14, 0.05)
    for a, c in ((132, 24), (482, 48)):
        p.screw(a, c, 2.8)
    return p


@nameboard("name-anchor-house")
def _():
    p = enamel("name-anchor-house", NW, NH, "#17305a", r=2)
    p.paint(all_over(p), "#18315c", 0, 0.98, 0, vary=0.06, hair=0.6)
    stencil(p, "ANCHOR HOUSE", "archivo", p.fit("ANCHOR HOUSE", "archivo", 366, 40, 4), 296, 48, "#eef0ea", 4, bar=0.10, spray=0.22)
    anchor(p, 60, 49, 78, "#eef0ea", "#0a1730")
    p.relief(0.4)
    p = tinned(p, 1.05, "#8fa0b4", 2.45, 0.10, 0.22, 0.0)
    for a in np.arange(30, 490, 31.8):                                               # riveted to its frame
        for b in (7, 89):
            q = np.hypot(p.X - a, p.Y - b)
            p.glaze(np.exp(-((q - 3.0) / 0.9) ** 2), "#050b18", 0.6)
            p.lay_over(p.oval(a, b, 2.7), rgb("#38527e") * np.clip(1.0 - 0.18 * ((p.X - a) * 0.55 + (p.Y - b) * 0.8), 0.4, 1.8)[..., None])
    return p


@nameboard("name-the-yard")
def _():
    p = Pic("name-the-yard", NW, NH, "#e58aa0")
    p.paint(all_over(p), "#8fb7b0", 0, 0.9, 0, vary=0.1)
    p.paint(all_over(p), "#e88ba2", 10, 0.93, 0, vary=0.08)
    m = p.lettering("THE YARD", "archivo", p.fit("THE YARD", "archivo", 430, 56, 5), 250, 46, "#ffc414", shade=(6.0, 6.2, "#1b1512"), line=(1.8, "#1b1512"), hi="#ffeb9a", ang=82, rag=0.7, track=5)
    p.relief(0.5)
    return wall_wear(p, 0.95, 1, 0.26, 0.12, m)


@nameboard("name-moonrise")
def _():
    p = enamel("name-moonrise", NW, NH, "#2b1a52", r=4)
    p.paint(all_over(p), [(0, "#1a1038"), (0.6, "#37206a"), (1, "#5b2f86")], 0, 0.99, 0, vary=0.04, hair=0.6)
    for _ in range(46):
        a, b, q = p.r.uniform(8, 498), p.r.uniform(6, 60), p.r.uniform(0.5, 1.2)
        p.lay_over(p.oval(a, b, q), "#e9e6f6", 0.85)
    x, y, r = 74, 48, 34
    p.lay_over(np.exp(-(np.hypot(p.X - x, p.Y - y) / (r * 1.55)) ** 2), "#b9a8e6", 0.42)
    u, v = (p.X - x) / r, (p.Y - y) / r
    n = 0.6 * p.noise(6, 46, 1.0) + 0.4 * p.noise(2, 12, 0.8)
    disc = p.oval(x, y, r)
    p.lay_over(disc, rgb("#d5d8e0") * (0.97 - 0.10 * step(0.2, 1.2, n) - 0.16 * np.clip(u * 0.55 + v * 0.8, -0.6, 1))[..., None])
    for a, b, q in ((-0.42, -0.30, 0.17), (0.18, -0.52, 0.24), (0.50, 0.02, 0.10), (-0.05, 0.02, 0.09), (-0.52, 0.34, 0.12), (0.30, 0.55, 0.15), (-0.12, 0.70, 0.07)):
        e = np.hypot(u - a, v - b) / q
        p.lay_over(disc * step(1.05, 0.85, e), "#aab0be", 0.5)
        p.lay_over(disc * np.exp(-((e - 1.05) / 0.12) ** 2), "#eef0f6", 0.28)
    m = p.words("MOONRISE", "playfair", p.fit("MOONRISE", "playfair", 330, 42, 5), 306, 40, track=5)
    gilt(p, m, "silver", 1.6, line="#120a2a", leaf=False)
    p.lettering("food, drinks, music", "flow", 18, 306, 78, "#e3d9f7", ang=80, rag=0.35, track=1.4)
    return tinned(p, 0.9, "#a79fc0", 2.7, 0.04, 0.16, 0.3)


@nameboard("name-bigkiosk")
def _():
    p = deal("name-bigkiosk", "#5b3a20", "#8c6a44", (48,), 0.90, 0.8)
    p.lettering("THATCH KIOSK", "bebas", p.fit("THATCH KIOSK", "bebas", 420, 58, 7), 253, 56, "#e7c25f", shade=(3.0, 3.2, "#1f1007"), ang=84, load=0.95, rag=1.1, track=7, loose=0.6)
    p = salted(p, 1.05, 1.8, 0.12, 0.26, "#c9a87a", (9, 497))
    # a fringe of the same grass as the roof, nailed along the top
    for lay_, c0, c1, n, L in ((0, "#5c421c", "#7f5f2a", 420, 27), (1, "#8d6c31", "#b8924a", 460, 22), (2, "#c2a05a", "#e0c27c", 300, 17)):
        runs = {0: [], 1: []}
        for _ in range(n):
            x = p.r.uniform(-4, 510)
            q = L * p.r.uniform(0.55, 1.15)
            runs[int(p.r.integers(2))].append([(x, -3, 1.5), (x + p.r.normal() * 2.0, q * 0.55, 1.2), (x + p.r.normal() * 4.2, q, 0.3)])
        for k, c in ((0, c0), (1, c1)):
            m = p.lines(runs[k])
            p.glaze(np.roll(m, (5, 4), (0, 1)), "#0d0703", 0.42)
            p.lay_over(m, rgb(c) * (1 + 0.10 * p.noise(1.0, 12, 0.5, 9, 90))[..., None])
    rope(p, (-4, 6), (NW + 4, 5), 4.0, "#a98a52")
    return p


@nameboard("name-night-heron")
def _():
    p = enamel("name-night-heron", NW, NH, "#12110f", r=3)
    p.paint(all_over(p), [(0, "#0f1216"), (0.7, "#15191c"), (1, "#23201a")], 0, 0.99, 0, vary=0.06, hair=0.6)
    p.lay_over(np.exp(-(np.hypot(p.X - 62, p.Y - 34) / 26) ** 2), "#c9791a", 0.30)
    p.paint(p.oval(62, 34, 21), [(0, "#f7c65a"), (1, "#e08a1e")], 0, 0.96, 0.7)
    for k in range(5):                                                               # its light on the water
        q = 26 - 3 * k
        p.paint(p.lines([[(62 - q + 4 * math.sin(k * 2.3), 80 + 3.4 * k, 0.5), (62 + 2 * math.sin(k * 3), 80 + 3.4 * k, 1.7), (62 + q, 80 + 3.4 * k, 0.5)]]), "#e08a1e", 0, 0.9, 0.7)
    heron(p, 66, 88, 78)
    p.paint(p.lines([[(120 + 3 * k + 4 * math.sin(k), 94, 2.0), (118 + 5 * k, 74 - 7 * (k % 3), 1.4), (113 + 8 * k, 58 - 9 * (k % 2), 0.4)] for k in range(4)]), "#5f6b3a", 80, 0.93, 0.7)
    p.lettering("NIGHT HERON", "playfair", p.fit("NIGHT HERON", "playfair", 330, 42, 4), 316, 48, "#f0a326", shade=(2.6, 2.8, "#5a2c08"), hi="#ffe09a", ang=82, rag=0.6, track=4)
    return tinned(p, 0.95, "#8f8a7c", 2.55, 0.04, 0.14)


@nameboard("name-tan7")
def _():
    """the side of a crate that came up the beach"""
    p = Pic("name-tan7", NW, NH)
    c = lay(scan("Planks023A"), p.H, p.W, 1.35, p.seed())
    g = (c.mean(-1) - c.mean()) / c.mean(-1).std()
    row = np.where(p.Y < 32, 0, np.where(p.Y < 64, 1, 2)) * np.ones((1, p.W), int)
    f = 0.5 * g + 0.6 * p.noise(1.3, 10, 0.7, 30, 0) + 0.4 * p.noise(4, 40, 1.0, 12, 0)
    p.wood = np.clip(mix(rgb("#96683a"), rgb("#dcb884"), step(-2.2, 2.2, f)[..., None]) * np.array([1.0, 0.92, 1.05], F32)[row][..., None], 0, 1)
    p.rgb[:] = p.wood
    p.seams = (32, 64)
    for x, y, q in ((132, 50, 3.4), (402, 16, 2.8), (300, 82, 3.0)):                  # knots
        r = np.hypot((p.X - x) / 1.7, p.Y - y) + 0.6 * p.noise(2, 12)
        p.lay_over(np.clip(0.5 + 0.5 * np.sin(r * 2.0), 0, 1) * np.exp(-(r / (q * 2.4)) ** 2), "#5e3517", 0.75)
        p.lay_over(step(q, q * 0.6, r), "#3c1f0c", 0.85)
    ink = "#1b1712"
    stencil(p, "TAN BAR", "slab", p.fit("TAN BAR", "slab", 330, 56, 7), 238, 48, ink, 7, spray=0.20, load=0.86)
    # the packer's marks: this way up, a glass, a number
    for x in (438, 454):
        p.paint(np.maximum(p.poly([(x - 6.5, 28), (x + 6.5, 28), (x, 15)]), p.rect(x - 2.2, 27, x + 2.2, 42)), ink, 0, 0.84, 0.5, hair=0.3)
    p.paint(p.rect(430, 45, 462, 47.6), ink, 0, 0.84, 0.5, hair=0.3)
    p.paint(np.maximum(np.maximum(p.poly([(470, 16), (490, 16), (485, 30), (475, 30)]), p.rect(479, 29, 481.4, 42)), p.rect(473, 41, 487, 44)), ink, 0, 0.84, 0.5, hair=0.3)
    stencil(p, "7-233", "bebas", 23, 461, 68, "#8e1d14", 2, bar=0.09, spray=0.14)
    p.glaze(p.ring(48, 48, 27, 1.2) * 0.0, "#000000")
    p.relief(0.25)
    p.lay_over(step(1.1, 1.8, p.noise(1.2, 20, 0.7, 16, 0)), p.wood, 0.62)             # rubbed off along the grain
    p.fade(0.08)
    gaps(p, 0.95)
    e = np.minimum(p.Y, NH - p.Y) * all_over(p)
    p.glaze(np.exp(-(e / 1.3) ** 2), "#1a0f07", 0.7)
    p.scratch(26, 0.3, "#f3dcb2")
    p.grime(0.25, 0.09)
    for x in (9, 82, 424, 497):
        for y in (9, 24, 41, 56, 73, 88):
            a, b = x + p.r.normal() * 0.8, y + p.r.normal() * 0.8
            p.glaze(np.exp(-((p.X - a) / 1.1) ** 2) * np.exp(-np.clip(p.Y - b, 0, None) / 4.5) * (p.Y > b), "#5d3316", 0.6)
            p.lay_over(p.oval(a, b, 1.5), "#2b1d14")
    return p


@nameboard("name-seagrape")
def _():
    p = deal("name-seagrape", "#1f5b3d", "#c9b98d", (48,))
    # its round leaves, red in the vein, the green grapes turning
    for x, y, r, a in ((40, 66, 25, 200), (74, 36, 27, 300), (100, 70, 22, 350), (30, 26, 19, 230), (478, 28, 23, 20), (456, 66, 24, 330), (490, 76, 18, 60)):
        c = math.radians(a)
        m = p.oval(x, y, r, r * 0.88)
        outlined(p, m, [(0, "#8dbb4e"), (1, "#4d8a35")], "#0b2616", 1.1, a)
        bx, by = x - r * 0.86 * math.cos(c), y - r * 0.80 * math.sin(c)
        v = [[(bx, by, 2.2), (x + r * 0.74 * math.cos(c), y + r * 0.68 * math.sin(c), 0.6)]]
        for q in (-1, 1):
            for t in (0.18, 0.42, 0.66):
                sx, sy = mix(bx, x + r * 0.74 * math.cos(c), t), mix(by, y + r * 0.68 * math.sin(c), t)
                d = c + q * 0.95
                L = r * (0.72 - 0.42 * abs(t - 0.36))
                v.append([(sx, sy, 1.3), (sx + L * math.cos(d), sy + L * math.sin(d) * 0.9, 0.4)])
        p.paint(p.lines(v) * m, "#c4452c", a, 0.92, 0.4)
    for k in range(15):
        x, y = 66 + 6.4 * (k % 3) + 3.2 * (k // 3 % 2) + p.r.normal() * 0.6, 58 + 6.0 * (k // 3) + p.r.normal() * 0.6
        outlined(p, p.oval(x, y, 4.1), ("#9fbf5a", "#7b4a78", "#a86a8a")[k * 7 % 3], "#0b2616", 0.7, 0)
        p.paint(p.oval(x - 1.3, y - 1.4, 1.1), "#eef0d8", 0, 0.9, 0.3)
    p.lettering("Seagrape", "flow", p.fit("Seagrape", "flow", 286, 54, 3), 282, 45, "#f6ecd0", shade=(2.8, 3.0, "#0a2615"), ang=76, rag=0.6, track=3)
    return salted(p, 0.95, 1.85)


@nameboard("name-hut8")
def _():
    p = varnished("name-hut8", "#b68d58", "#eacb93", 1.6, 0.10)
    p.lettering("CANE HUT", "anton", p.fit("CANE HUT", "anton", 392, 56, 12), 253, 47, "#c4241c", shade=(3.4, 3.6, "#6b1410"), hi="#f39a80", ang=84, rag=0.8, track=12)
    p.relief(0.5)
    p.wood = rgb("#9a7a50") * (1 + 0.1 * p.noise(1.4, 16, 0.7, 14, 0))[..., None]
    flaked(p, 0.8, "#f6e6c4", 2.0)
    for y in (5, 91):
        cane(p, (-6, y), (NW + 6, y), 8.4, "#d9b065", "#5a3a16", int(y) + 3)
    for x in (20, 253, 486):
        for q in (-3.4, 0, 3.4):
            for y in (5, 91):
                rope(p, (x + q, y - 6.0), (x + q + 1, y + 6.0), 2.7, "#7d5a30")
    p.scratch(16, 0.3, "#fff0d0")
    p.grime(0.22, 0.07)
    return p


@nameboard("name-green-turtle")
def _():
    p = enamel("name-green-turtle", NW, NH, "#1a7a52", r=8)
    p.paint(all_over(p), [(0, "#208a5e"), (1, "#0f5f45")], 0, 0.98, 0, vary=0.06)
    w = step(0.955, 1.0, np.sin(1.9 * p.noise(18, 90, 1.2, 1.8, 0) + p.Y / 16))
    p.lay_over(w, "#9fd8b0", 0.30)
    turtle(p, 74, 50, 66)
    p.lettering("GREEN TURTLE", "slab", p.fit("GREEN TURTLE", "slab", 334, 42, 2), 314, 48, "#f8d23c", shade=(3.2, 3.4, "#0a3323"), hi="#fff1a8", ang=82, rag=0.7, track=2, loose=0.4)
    return tinned(p, 1.05, "#cfd8c4", 2.5, 0.12)


@nameboard("name-red-roof")
def _():
    p = deal("name-red-roof", "#f1ece0", "#8fa7a2", (33, 64))
    # the roof itself: two pitches of red sheets
    p.paint(p.poly([(-5, 36), (90, 3), (416, 3), (511, 36)]), "#c3271f", 86, 0.96, 0.8)
    p.paint(p.lines([[(253 + (x - 253) * 0.64, 4), (x, 35)] for x in range(-1, 512, 14)], 1.5), "#7e1210", 86, 0.88, 0.7)
    p.paint(p.lines([[(-5, 36), (511, 36)]], 3.4), "#6d0f0e", 0, 0.96, 0.7)
    p.lettering("RED ROOF", "archivo", p.fit("RED ROOF", "archivo", 400, 38, 10), 253, 65, "#c3271f", shade=(3.0, 3.2, "#2a1311"), ang=82, rag=0.7, track=10)
    for q in (-1, 1):
        x = 253 + q * 224
        p.paint(p.rect(x - 11, 48, x + 11, 92), "#c3271f", 88, 0.95, 0.7)
        p.paint(p.rect(x - 7.5, 52, x + 7.5, 92), "#f3b63a", 88, 0.95, 0.7)
        p.paint(p.oval(x + q * -4, 73, 1.6), "#2a1311", 0, 0.97, 0.3)
    return salted(p, 1.0, 1.8)


@nameboard("name-poolbar-l")
def _():
    """what was left of the tiles when the pool was done"""
    p = Pic("name-poolbar-l", NW, NH, "#cfd6cf")
    k = 9.6
    j, i = np.floor(p.X / k).astype(int), np.floor(p.Y / k).astype(int)
    u, v = (p.X / k) % 1 - 0.5, (p.Y / k) % 1 - 0.5
    pal = np.stack([rgb(c) for c in ("#2fb3b8", "#48c4c4", "#1f9aa8", "#7cd6d0", "#2fa7b4", "#3bbcbc")])
    pick = p.r.integers(0, 6, (11, 54))
    tone = p.r.normal(1, 0.045, (11, 54)).astype(F32)
    ii, jj = np.broadcast_to(i, (p.H, p.W)), np.broadcast_to(j, (p.H, p.W))
    c = pal[pick[ii % 11, jj % 54]] * tone[ii % 11, jj % 54][..., None]
    tilt = p.r.normal(0, 1, (2, 11, 54)).astype(F32)
    c = c * (1 + 0.10 * (tilt[0][ii % 11, jj % 54] * u + tilt[1][ii % 11, jj % 54] * v))[..., None]
    e = np.minimum(0.5 - np.abs(u), 0.5 - np.abs(v)) * k * all_over(p)
    m = step(0.35, 0.75, e + 0.06 * p.noise(2, 12))
    gone = np.isin(ii * 60 + jj, p.r.choice(660, 13, replace=False))
    grout = rgb("#b9bdb2") * (1 + 0.10 * p.noise(1.2, 9))[..., None]
    p.rgb[:] = mix(grout, c * (1 + 0.16 * step(1.6, 0.6, e) * np.sign(-(u * 0.55 + v * 0.8)))[..., None], (m * ~gone)[..., None])
    p.lay_over(step(0.94, 1.0, np.sin(2.2 * p.noise(20, 100, 1.2) + p.X / 40)) * m, "#e6fbf6", 0.35)
    p.lettering("Pool Bar", "caveat", p.fit("Pool Bar", "caveat", 330, 72, 4), 253, 43, "#fbfaf2", shade=(3.0, 3.2, "#0c4a5e"), ang=76, rag=0.7, track=4, skew=0.08, loose=0.4)
    swash(p, 150, 372, 84, "#fbfaf2", 5.0, 3.0)
    p.relief(0.5)
    n1, n2 = p.noise(2, 26, 0.9), p.noise(1.1, 6, 0.4)
    p.glaze(np.exp(-((e - 0.1) / 0.5) ** 2) * np.clip(0.5 + 0.6 * p.noise(5, 80), 0, 1), "#6a5b40", 0.55)
    p.chip(step(2.35, 2.5, 0.75 * n1 + 0.35 * n2 + 0.75 * p.noise(30, 200)), grout * 0.8, "#eef6f2", 0, 0.3)
    p.scratch(16, 0.3, "#f0faf6")
    p.grime(0.26, 0.07)
    return p


@nameboard("name-kiosk-1")
def _():
    p = enamel("name-kiosk-1", NW, NH, "#d22a1f", r=5)
    p.paint(all_over(p), "#d42b20", 0, 0.98, 0, vary=0.05)
    n, w = 20, NW / 20
    for k in range(n):                                                               # the awning she always wanted
        m = np.maximum(p.rect(k * w, -4, (k + 1) * w + 0.3, 15), p.oval((k + 0.5) * w, 15, w / 2, 8) * (p.Y > 14.5))
        p.paint(m, "#f7c52b" if k % 2 else "#f6f0df", 88, 0.96, 0.6)
    p.paint(p.lines([[(0, 1.5), (NW, 1.5)]], 3), "#7d1410", 0, 0.95, 0.5)
    p.lettering("AUNTIE ESI'S", "marker", p.fit("AUNTIE ESI'S", "marker", 384, 46, 3), 278, 59, "#ffd02e", shade=(3.2, 3.4, "#5d0d0b"), hi="#fff1a0", ang=78, rag=0.8, track=3, loose=0.8)
    x, y = 48, 66                                                                    # her pot, its steam
    p.paint(p.lines([[(x - 27, y - 4), (x + 27, y - 4)]], 5), "#1c1815", 0, 0.97, 0.5)
    m = p.oval(x, y - 4, 22, 25) * (p.Y > y - 5)
    p.paint(m, "#1c1815", 0, 0.97, 0.6)
    p.paint(p.lines([[(x - 13, y + 1, 1), (x - 12, y + 10, 4), (x - 7, y + 16, 1)]]), "#6d645a", 80, 0.8, 0.6)
    p.paint(p.oval(x, y - 6, 21, 4.4), "#e8842a", 0, 0.97, 0.5)
    for q in (-9, 0, 9):
        p.paint(p.lines([[(x + q + 3 * math.sin(t * 6 + q), y - 12 - 20 * t, 0.6 + 2.6 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 12)]]), "#f6e6d2", 90, 0.75, 0.8)
    return tinned(p, 1.1, "#e6dccb", 2.5, 0.18)


@nameboard("name-kiosk-2")
def _():
    p = deal("name-kiosk-2", "#f3f0e6", "#5c86a8", (48,), 0.94)
    p.paint(p.rect(-9, 66, 520, 100), "#1d5da8", 1, 0.95, 0.7, vary=0.07)
    p.lettering("SISTER AKU", "slab", p.fit("SISTER AKU", "slab", 420, 44, 6), 253, 34, "#1d5da8", shade=(2.8, 3.0, "#a9c6dd"), ang=82, rag=0.7, track=6)
    p.lettering("SPECIAL", "caveat", 32, 253, 80, "#fdfbf2", ang=78, rag=0.6, track=9, loose=0.5)
    for q in (-1, 1):                                                                # two flowers she drew herself
        for d, r in ((132, 9.5), (176, 8), (216, 9.5)):
            x = 253 + q * d
            for k in range(5):
                a = k * 2 * math.pi / 5 + d
                p.paint(p.oval(x + r * 0.62 * math.cos(a), 81 + r * 0.62 * math.sin(a), r * 0.48), "#fdfbf2", 30 * k, 0.95, 0.6)
            p.paint(p.oval(x, 81, r * 0.34), "#f3bd2c", 0, 0.96, 0.5)
    return salted(p, 1.0, 1.8)


def flake(p: Pic, x, y, r, c, w=2.0):
    runs = []
    for k in range(6):
        a = k * math.pi / 3 + 0.2
        runs.append([(x, y), (x + r * math.cos(a), y + r * math.sin(a))])
        for q in (-1, 1):
            b = (x + 0.58 * r * math.cos(a), y + 0.58 * r * math.sin(a))
            runs.append([b, (b[0] + 0.30 * r * math.cos(a + q * 0.8), b[1] + 0.30 * r * math.sin(a + q * 0.8))])
    p.paint(p.lines(runs, w), c, 0, 0.94, 0.6)


@nameboard("name-kiosk-3")
def _():
    p = deal("name-kiosk-3", "#187246", "#e0d7bc", (24, 48, 72), 0.93)
    p.paint(p.poly([(0, 0), (92, 0), (70, NH), (0, NH)]), "#ee7f22", 1, 0.95, 0.8, vary=0.07)
    flake(p, 40, 48, 30, "#f8f3e2", 3.4)
    p.lettering("KOFI'S COLD STORE", "anton", p.fit("KOFI'S COLD STORE", "anton", 388, 50, 3.4), 292, 48, "#f58a26", shade=(3.0, 3.2, "#08301c"), hi="#ffd09a", ang=82, rag=0.7, track=3.4)
    return salted(p, 1.05, 1.75)


@nameboard("name-kiosk-4")
def _():
    p = Pic("name-kiosk-4", NW, NH, "#2cb0a8")
    p.paint(all_over(p), "#e9dfc4", 0, 0.9, 0, vary=0.08)
    p.paint(all_over(p), "#2fb3ab", 14, 0.93, 0, vary=0.08)
    p.paint(p.poly([(-5, 80)] + [(x, 83 + 4 * math.sin(x / 16)) for x in range(-5, 516, 5)] + [(515, 100), (-5, 100)]), "#ec4a8b", 0, 0.94, 0.8)
    p.paint(p.poly([(-5, 14)] + [(x, 11 + 4 * math.sin(x / 16 + 2)) for x in range(-5, 516, 5)] + [(515, -5), (-5, -5)]), "#ec4a8b", 0, 0.94, 0.8)
    m = bubble(p, "NO WAHALA SPOT", p.fit("NO WAHALA SPOT", "bangers", 438, 45, 5), 253, 47, [(0, "#ff8dba"), (1, "#ea3f84")], "#fdf7ea", "#0c4a4c", face="bangers", fat=1.0, track=5, r=1.0, out=2.0, shine="#ffe3ee")
    p.relief(0.5)
    return wall_wear(p, 0.95, 1, 0.24, 0.14, m)


@nameboard("name-the-lattice")
def _():
    p = Pic("name-the-lattice", NW, NH, "#0b0b0c")
    k = 17.0
    y = (p.Y - 48) * 1.25
    d1, d2 = (p.X + y) / k, (p.X - y) / k
    a, b = np.abs((d1 % 1) - 0.5) * k / 1.41, np.abs((d2 % 1) - 0.5) * k / 1.41
    p.rgb[:] = rgb("#050506")
    for d, s, under in ((a, d1, True), (b, d2, False)):                              # flat bars, one set over the other
        m = step(2.7, 2.2, d)
        q = ((s % 1) - 0.5) * k / 1.41
        c = rgb("#2b2d30") * (1 + 0.10 * p.noise(2, 24))[..., None] * (1 - 0.40 * np.clip(q * (1 if under else 1) / 2.4, -1, 1) * step(1.3, 2.3, np.abs(q)))[..., None]
        p.glaze(nd.gaussian_filter(np.roll(m, (4, 3), (0, 1)), 2.0), "#000000", 0.7)
        p.lay_over(m, c)
    f = np.clip(p.rect(0, 0, NW, NH) - p.rect(7, 7, NW - 7, NH - 7), 0, 1)
    p.lay_over(f, rgb("#303236") * (1 + 0.10 * p.noise(2, 30))[..., None])
    for q, s in ((7, -1), (0.6, 1)):
        e = np.minimum(np.minimum(p.X, NW - p.X), np.minimum(p.Y, NH - p.Y)) * all_over(p)
        p.lay_over(np.exp(-((e - q) / 0.8) ** 2), "#000000" if s < 0 else "#6a6d72", 0.6)
    m = p.words("THE LATTICE", "anton", p.fit("THE LATTICE", "anton", 410, 54, 9), 253, 48, track=9)
    p.glaze(nd.gaussian_filter(np.roll(nd.maximum_filter(m, 5), (9, 7), (0, 1)), 3.4), "#000000", 0.92)
    t = nd.maximum_filter(m, 3)
    p.lay_over(np.roll(t, (4, 4), (0, 1)), "#5c6a0a")
    p.lay_over(m, rgb("#d9f01e") * (1 + 0.03 * p.noise(4, 60))[..., None])
    p.lay_over(np.clip(m - np.roll(m, (3, 3), (0, 1)), 0, 1), "#f7ffb0", 0.8)
    r = step(1.75, 1.95, 0.75 * p.noise(2, 26, 0.9) + 0.35 * p.noise(1.1, 6, 0.4) + 0.6 * p.noise(30, 200)) * (p.rgb.max(-1) > 0.09)
    p.chip(r, p.rust(), "#8d8f8a", 0.55)
    p.scratch(18, 0.25, "#a9acb0")
    p.grime(0.12, 0.05)
    for x, y in TACKS:
        p.screw(x - 4 if x < 99 else x + 4, 48 if y < 40 else 48, 2.6) if y < 40 else None
    return p


@nameboard("name-cold-water")
def _():
    p = enamel("name-cold-water", NW, NH, "#f3c21f", r=5)
    p.paint(all_over(p), "#f4c420", 0, 0.98, 0, vary=0.05)
    size = p.fit("COLD WATER", "archivo", 440, 44, 5)
    m = p.lettering("COLD WATER", "archivo", size, 253, 42, [(0, "#eefaff"), (0.45, "#8fd3ee"), (1, "#2f93cc")], shade=(4.0, 4.2, "#0c3c66"), line=(2.4, "#0f4f86"), ang=82, rag=0.5, track=5)
    top = np.clip(m - np.roll(m, (round(6.5 * p.ss), 0), (0, 1)), 0, 1)
    top = step(0.42, 0.62, nd.gaussian_filter(top, 1.4 * p.ss) + 0.10 * p.noise(5, 30))
    p.paint(top, [(0, "#ffffff"), (1, "#d5ecf6")], 0, 0.97, 0.6, thick=1.4)
    low = np.flatnonzero(m.max(1) > 0.5)[-1]
    foot, cols = low / p.ss - 1, np.flatnonzero(m[low - 3 * p.ss] > 0.5) / p.ss
    p.paint(p.lines([[(x, foot, 3.0), (x + 0.4, foot + q * 0.5, 1.9), (x, foot + q, 0.4)] for x, q in ((cols[p.r.integers(len(cols))], p.r.uniform(6, 21)) for _ in range(44))]), "#f2fbff", 90, 0.96, 0.5)
    sp = step(0.4, 1.5, p.noise(1.0, 5, 0.3)) * step(0.0, 1.0, p.noise(6, 50))
    p.lay_over(m * sp, "#ffffff", 0.65)
    for x, y, r in ((22, 74, 9), (484, 22, 9), (30, 24, 6), (478, 76, 7)):
        flake(p, x, y, r, "#0f4f86", 1.5)
    return tinned(p, 1.05, "#e6e0cc", 2.55, 0.14)


@nameboard("name-tilt2")
def _():
    g = np.random.default_rng(23)
    t = np.linspace(0, 1, 22)
    up, lo = 17 + 2.5 * np.sin(t * 7) + g.normal(0, 0.9, 22), 79 + 2.5 * np.sin(t * 6 + 1) + g.normal(0, 0.9, 22)
    pts = [(12, 50), (3, 34), (10, 20)] + [(18 + 404 * a, b) for a, b in zip(t, up)] + [(421, 4), (503, 47), (423, 92)] + [(424 - 410 * a, b) for a, b in zip(t, lo[::-1])] + [(4, 66)]
    p = drift("name-tilt2", "#a2917a", "#e9e2cf", pts, 0.9)
    p.paint(p.poly([(428, 14), (490, 47), (429, 82), (436, 47)]), "#e2641b", 0, 0.92, 1.0)
    p.lettering("ROUND THE CORNER", "caveat", p.fit("ROUND THE CORNER", "caveat", 384, 46, 2), 218, 48, "#17405f", shade=(2.0, 2.2, "#b9cdd0"), ang=74, rag=0.8, track=2, loose=0.8)
    p.relief(0.5)
    n1, n2 = p.noise(1.6, 26, 0.8, 11, 0), p.noise(1.0, 6, 0.4, 3, 0)
    p.chip(np.maximum(step(1.25, 1.5, n1 * 0.7 + 0.3 * n2 + 0.45 * p.noise(30, 300)), step(2.6, 1.7, p.edge + 1.0 * n1)), p.wood, "#f4f0e4", 0, 0.30)
    rounded(p)
    p.grime(0.16, 0.06)
    for x, y in ((28, 36), (28, 62), (408, 30), (408, 66)):
        p.screw(x, y, 2.5)
    return p


@nameboard("name-palm-court")
def _():
    p = enamel("name-palm-court", NW, NH, "#f2efe4", r=2)
    p.paint(all_over(p), "#f3f0e6", 0, 0.99, 0, vary=0.015, hair=0.4)
    g = "#0c4a36"
    for d, w in ((5, 2.6), (10, 1.0)):                                               # stepped corners, two lines
        for q in (0, 1):
            a, b, c, e = d, d, NW - d, NH - d
            s = 9
            path = [(a + s, b), (c - s, b), (c - s, b + s), (c, b + s), (c, e - s), (c - s, e - s), (c - s, e), (a + s, e), (a + s, e - s), (a, e - s), (a, b + s), (a + s, b + s), (a + s, b)]
        flat(p, p.lines([path], w), g)
    m = p.words("PALM COURT", "anton", p.fit("PALM COURT", "anton", 306, 52, 9), 253, 48, track=9)
    flat(p, m, g)
    e = (nd.distance_transform_edt(m > 0.5) / p.ss).astype(F32)                      # an inline down each stroke
    top = nd.maximum_filter(e, int(2 * 3 * p.ss) + 1)
    flat(p, step(0.0, 0.35, e - top + 0.55) * (e > 2.6), "#f3f0e6", 0.95)
    for q in (-1, 1):
        x, y = 253 + q * 193, 84
        for k in range(9):
            a = -math.pi / 2 + (k - 4) * 0.36
            L = 42 - 2.4 * abs(k - 4)
            mid = (x + L * 0.55 * math.cos(a), 52 + L * 0.40 * math.sin(a) - 6)
            tip = (x + L * math.cos(a), 50 + L * 0.72 * math.sin(a) + 10 * abs(math.cos(a)) ** 2)
            flat(p, p.lines([[(x, 50, 1.4), (*mid, 4.6), (*tip, 0.6)]]), g)
        flat(p, p.poly([(x - 2.0, 50), (x + 2.0, 50), (x + 4.0, y), (x - 4.0, y)]), g)
        for k in range(5):
            flat(p, p.rect(x - 4, 55 + 6 * k, x + 4, 56.2 + 6 * k), "#f3f0e6")
        flat(p, p.rect(x - 16, y - 1.4, x + 16, y + 1.0), g)
    return tinned(p, 0.8, "#cbc6b6", 2.75, 0.03, 0.18, bleed=0.36)


@nameboard("name-tan13")
def _():
    """the sun comes up on this side first"""
    p = deal("name-tan13", "#f3b13a", "#7e8f86", (33, 64))
    cx, cy = 253, 104
    cols = ("#cf3a22", "#f7e6b8", "#ef7d22", "#f7e6b8")
    n = 26
    for k in range(n):
        a, b = math.pi + math.pi * k / n, math.pi + math.pi * (k + 1) / n
        p.paint(p.poly([(cx, cy), (cx + 420 * math.cos(a), cy + 420 * math.sin(a)), (cx + 420 * math.cos(b), cy + 420 * math.sin(b))]), cols[k % 4], round(math.degrees((a + b) / 2)) % 180, 0.95, 0.8, vary=0.07)
    p.paint(p.oval(cx, cy, 70), "#f7e6b8", 0, 0.96, 0.8)
    p.paint(p.oval(cx, cy, 63), [(0, "#fbd34a"), (1, "#f0941f")], 0, 0.96, 0.8)
    p.lettering("EAST BAR", "slab", p.fit("EAST BAR", "slab", 420, 54, 9), 253, 45, "#fbf4e0", shade=(3.8, 4.0, "#3a120d"), line=(2.8, "#3a120d"), ang=82, rag=0.7, track=9)
    return salted(p, 1.0, 1.8)


def star4(p: Pic, x, y, r, m=0.22, turn=0.0):
    return p.star(x, y, r, 4, m, -90 + turn)


@nameboard("name-clubnorth")
def _():
    p = enamel("name-clubnorth", NW, NH, "#0d3b26", r=4)
    p.paint(all_over(p), [(0, "#114a30"), (1, "#0a2c1d")], 0, 0.99, 0, vary=0.05, hair=0.5)
    # the pole star, a compass under it
    x, y = 62, 48
    ring = np.maximum(p.ring(x, y, 33, 2.4), p.ring(x, y, 28, 1.0))
    gilt(p, ring, bevel=0.8, drop=0.3, leaf=False)
    gilt(p, star4(p, x, y, 23, 0.26, 45), bevel=1.2, drop=0.3, leaf=False)
    s = star4(p, x, y, 38, 0.20)
    p.lay_over(nd.maximum_filter(s, 9), "#0a2c1d")
    gilt(p, s, bevel=4.0, drop=0.3, leaf=False)
    m = p.words("CLUB NORTH", "slab", p.fit("CLUB NORTH", "slab", 350, 44, 5), 302, 46, track=5)
    gilt(p, m, line="#06170e")
    gilt(p, p.rect(128, 80, 476, 82.4), bevel=0.8, drop=0, leaf=False)
    return tinned(p, 0.9, "#c9c4b0", 2.65, 0.05, 0.16)


@nameboard("name-clubeast")
def _():
    p = Pic("name-clubeast", NW, NH, "#efe5c8")
    k = NH / 6                                                                      # tiles of 10 cm, six up
    n = int(round(NW / k))
    kx = NW / n
    i, j = np.broadcast_to(np.floor(p.Y / k).astype(int), (p.H, p.W)), np.broadcast_to(np.floor(p.X / kx).astype(int), (p.H, p.W))
    u, v = np.broadcast_to((p.X / kx) % 1 - 0.5, (p.H, p.W)), np.broadcast_to((p.Y / k) % 1 - 0.5, (p.H, p.W))
    rim = (i == 0) | (i == 5) | (j == 0) | (j == n - 1)
    tone = p.r.normal(1, 0.022, (6, n)).astype(F32)[i, j]
    cream, cob, pale = rgb("#f3ead0"), rgb("#1b3f97"), rgb("#6f95cf")
    # the border's tile: a flower of four petals in a ring, quarter rings at its corners
    a = np.arctan2(v, u)
    r = np.hypot(u, v)
    pet = step(0.02, -0.02, r - 0.30 * np.abs(np.cos(2 * a)) - 0.05)
    q = np.hypot(np.abs(u) - 0.5, np.abs(v) - 0.5)
    edge = np.clip(step(0.16, 0.13, np.abs(q - 0.24) * 2.2), 0, 1)
    b = np.maximum(pet, edge)
    t = mix(np.broadcast_to(cream, (p.H, p.W, 3)), cob, b[..., None])
    t = mix(t, pale, (step(0.11, 0.08, r) + step(0.17, 0.14, q))[..., None].clip(0, 1))
    c = np.where(rim[..., None], t, cream)
    e = np.minimum((0.5 - np.abs(u)) * kx, (0.5 - np.abs(v)) * k)
    c = c * (tone * (1 + 0.012 * p.noise(6, 70)))[..., None]
    c = c * (1 + 0.10 * step(1.2, 0.5, e) * np.sign(-(u * 0.55 + v * 0.8)))[..., None]
    p.rgb[:] = mix(rgb("#b7a98a"), c, step(0.15, 0.55, e)[..., None])
    size = p.fit("CLUB EAST", "playfair", 392, 46, 10)
    m = p.words("CLUB EAST", "playfair", size, 253, 48, track=10)
    p.paint(m, "#1b3f97", 0, 0.97, 0.35, vary=0.05, hair=0.4)
    p.glaze(step(0.45, 0.15, e) * m, "#8a8a90", 0.55)
    n1, n2 = p.noise(2, 26, 0.9), p.noise(1.1, 6, 0.4)
    p.chip(step(2.25, 2.4, 0.75 * n1 + 0.35 * n2 + 0.7 * p.noise(30, 200) + 0.4 * step(1.2, 0, e)), "#b98a62", "#fbf6e6", 0, 0.3)
    cr = np.abs(p.noise(14, 120, 1.2))
    p.lay_over(step(0.012, 0.0, cr) * step(0.2, 1.0, p.noise(40, 300)), "#5a4a36", 0.6)
    p.glaze(np.exp(-((e - 0.1) / 0.5) ** 2) * np.clip(0.4 + 0.6 * p.noise(5, 80), 0, 1), "#6a5b40", 0.5)
    p.grime(0.22, 0.05)
    return p


@nameboard("name-clubwest")
def _():
    p = varnished("name-clubwest", "#0a1428", "#1b3158", 1.7, 0.10)
    e = np.minimum(np.minimum(p.X, NW - p.X), np.minimum(p.Y, NH - p.Y)) * all_over(p)
    gilt(p, step(7.4, 7.0, e) * step(4.6, 5.0, e), "brass", 1.2, drop=0.4, leaf=False)
    # the sun going down on that side
    x, y = 66, 58
    keep = (p.Y < y).astype(F32)
    gilt(p, p.oval(x, y, 19) * keep, "brass", 2.2, drop=0.4, leaf=False)
    for k in range(9):
        a = math.pi + (k + 0.5) * math.pi / 9
        gilt(p, p.poly([(x + 23 * math.cos(a - 0.07), y + 23 * math.sin(a - 0.07)), (x + 38 * math.cos(a - 0.045), y + 38 * math.sin(a - 0.045)), (x + 38 * math.cos(a + 0.045), y + 38 * math.sin(a + 0.045)), (x + 23 * math.cos(a + 0.07), y + 23 * math.sin(a + 0.07))]) * keep, "brass", 1.0, drop=0.4, leaf=False)
    for k in range(4):
        gilt(p, p.rect(x - 38 + 6 * k, y + 2.5 + 5.6 * k, x + 38 - 6 * k, y + 5.0 + 5.6 * k, 1.2), "brass", 1.0, drop=0.4, leaf=False)
    m = p.words("CLUB WEST", "anton", p.fit("CLUB WEST", "anton", 340, 52, 10), 302, 48, track=10)
    p.glaze(nd.gaussian_filter(nd.maximum_filter(m, 7), 1.6 * p.ss), "#02060f", 0.7)
    gilt(p, m, "brass", 1.8, drop=0.7, leaf=False)
    p.lay_over(step(1.4, 2.0, p.noise(2, 24, 0.8)) * m, "#3f6a5c", 0.45)              # a little green in the brass
    p.scratch(18, 0.25, "#9fb4d4")
    p.grime(0.12, 0.05)
    return p


@nameboard("name-clubhall")
def _():
    p = enamel("name-clubhall", NW, NH, "#0d0b0f", r=3)
    p.paint(all_over(p), "#0f0c12", 0, 0.99, 0, vary=0.06, hair=0.5)
    x, y, r = 62, 49, 33
    for k in range(18):                                                              # its lights going round the hall
        a, L, w = p.r.uniform(-0.75, 0.75), p.r.uniform(150, 460), p.r.uniform(1.4, 4.0)
        ex, ey = x + L * math.cos(a), y + L * math.sin(a)
        c = ("#e0218a", "#e0218a", "#7fd6ee", "#f0c23a")[k % 4]
        p.lay_over(nd.gaussian_filter(p.oval(ex, ey, w * 1.7, w), 1.2) * np.clip(p.rect(0, 0, NW, NH), 0, 1), c, 0.55)
    p.lay_over(np.exp(-(np.hypot(p.X - x, p.Y - y) / (r * 1.5)) ** 2), "#e0218a", 0.30)
    p.paint(p.lines([[(x, -2), (x, y - r)]], 1.6), "#8a8a90", 90, 0.95, 0.4)
    u, v = (p.X - x) / r, (p.Y - y) / r
    z = np.sqrt(np.clip(1 - u * u - v * v, 0, 1))
    lat, lon = np.arcsin(np.clip(v * np.ones_like(z), -1, 1)), np.arctan2(u * np.ones_like(z), np.maximum(z, 1e-4))
    li = np.floor((lat + math.pi / 2) / math.pi * 15)
    nl = np.maximum(3, np.round(30 * np.cos((li + 0.5) / 15 * math.pi - math.pi / 2)))
    lo = (lon + math.pi) / (2 * math.pi) * nl
    fi = np.floor(lo)
    h = np.abs(np.sin(li * 12.9898 + fi * 78.233) * 43758.5453) % 1
    lam = np.clip(-0.5 * u - 0.6 * v + 0.62 * z, 0, 1)
    c = rgb("#aeb4c2") * (0.18 + 0.62 * lam + 0.62 * (h - 0.4))[..., None]
    c = np.where((h > 0.80)[..., None], rgb("#f05aa8") * (0.55 + 0.6 * lam)[..., None], c)
    c = np.where((h > 0.93)[..., None], rgb("#ffffff"), c)
    c = np.where((h < 0.10)[..., None], rgb("#4a86b8") * (0.5 + 0.6 * lam)[..., None], c)
    jl, jo = np.abs(((lat + math.pi / 2) / math.pi * 15) % 1 - 0.5), np.abs(lo % 1 - 0.5)
    c = c * (1 - 0.65 * np.maximum(step(0.40, 0.48, jl), step(0.40, 0.48, jo)))[..., None]
    p.lay_over(p.oval(x, y, r), np.clip(c, 0, 1).astype(F32))
    for a, b, q in ((-13, -14, 13), (12, 5, 8), (-3, 18, 6)):
        p.lay_over(star4(p, x + a, y + b, q, 0.10), "#ffffff", 0.95)
    m = p.lettering("CLUB HALL", "archivo", p.fit("CLUB HALL", "archivo", 350, 44, 8), 304, 40, "#ea2590", shade=(3.4, 3.6, "#5a0a3a"), line=(1.4, "#ffd3ea"), hi="#ffb0da", ang=82, rag=0.5, track=8)
    p.lettering("dance till daybreak", "caveat", 21, 304, 80, "#f6eef4", ang=78, rag=0.4, track=1.6, loose=0.4)
    return tinned(p, 0.95, "#a89fa8", 2.6, 0.05, 0.14, 0.4)


# the small ones: a metre long
@nameboard("sign-kitchen", (1.0, 0.19))
def _():
    p = slate("sign-kitchen", NW, NH, "#26282a", ("#9a7a50", None), 8)
    ghost(p, "chop bar", "caveat", 40, 300, 50, 0.12, -2)
    chalk(p, p.words("KITCHEN", "marker", p.fit("KITCHEN", "marker", 272, 48, 5), 292, 46, track=5, loose=1.0), "w")
    underline(p, 166, 420, 80, "o", False, 3.0)
    # a pan with fire under it
    m = p.lines([[(46, 40), (52, 58), (92, 58), (98, 40)], [(98, 44), (130, 34)], [(42, 40), (102, 40)]], 3.4)
    chalk(p, m, "w")
    for k, x in enumerate((54, 66, 78, 90)):
        chalk(p, p.lines([[(x - 3, 84, 2.6), (x + 3, 76, 3.2), (x - 1, 67 - 2 * (k % 2), 1.4)], [(x + 4, 84, 2.4), (x + 6, 77, 1.4)]]), "o")
    for x in (62, 73, 84):
        chalk(p, p.lines([[(x + 2.6 * math.sin(t * 6 + x), 34 - 18 * t) for t in np.linspace(0, 1, 9)]], 2.0), "b", 0.8)
    return framed(p)


@nameboard("sign-toilet", (1.0, 0.19))
def _():
    p = enamel("sign-toilet", NW, NH, "#1d5fa6", r=9)
    p.paint(all_over(p), "#1e61a9", 0, 0.99, 0, vary=0.04, hair=0.4)
    keyline(p, "#f3f1e8", 7, 2.6, 7)
    p.lettering("TOILET", "archivo", p.fit("TOILET", "archivo", 262, 50, 7), 176, 48, "#f6f4ea", shade=(2.6, 2.8, "#0c2f5a"), ang=82, rag=0.4, track=7)
    arrow(p, 334, 474, 48, 19, "#f6f4ea", "#0c2f5a", 2.0)
    return tinned(p, 1.3, "#dfe0d8", 2.35, 0.10, 0.26)


@nameboard("sign-open", (1.0, 0.19))
def _():
    p = deal("sign-open", "#2f8f4e", "#e6dcc0", (48,), 0.92)
    p.lettering("OPEN", "bangers", p.fit("OPEN", "bangers", 220, 62, 9), 150, 48, "#fdf3cf", shade=(3.8, 4.0, "#0d3a1d"), ang=80, rag=0.8, track=9, loose=0.8)
    p.lettering("till the last", "caveat", 32, 384, 32, "#ffd23a", ang=78, rag=0.6, track=1, loose=0.5)
    p.lettering("customer falls", "caveat", 32, 384, 66, "#ffd23a", ang=78, rag=0.6, track=1, loose=0.5)
    return salted(p, 1.2, 1.7)


@nameboard("sign-cashhere", (1.0, 0.19))
def _():
    p = enamel("sign-cashhere", NW, NH, "#f4c41f", r=6)
    p.paint(all_over(p), "#f5c521", 0, 0.98, 0, vary=0.05)
    p.paint(p.rect(0, 0, NW, NH), "#f5c521", 0, 0.5, 0)
    keyline(p, "#1b1714", 6, 3.0, 4)
    p.lettering("CASH HERE", "anton", p.fit("CASH HERE", "anton", 296, 56, 7), 182, 48, "#1b1714", ang=82, rag=0.6, track=7)
    p.paint(p.rect(356, 17, 484, 79, 4), "#1b1714", 0, 0.97, 0.6)
    p.lettering("MOMO TOO", "bebas", 25, 420, 33, "#f5c521", ang=82, rag=0.5, track=2.0)
    p.lettering("NO CREDIT", "bebas", 25, 420, 62, "#f6f1e2", ang=82, rag=0.5, track=1.6)
    return tinned(p, 1.3, "#e2dfd2", 2.35, 0.14, 0.28)


@nameboard("sign-nosmoking", (1.0, 0.19))
def _():
    p = enamel("sign-nosmoking", NW, NH, "#f1eee4", r=7)
    p.paint(all_over(p), "#f3f0e6", 0, 0.99, 0, vary=0.02, hair=0.4)
    p.lettering("NO SMOKING", "archivo", p.fit("NO SMOKING", "archivo", 350, 40, 4), 300, 38, "#c4201c", ang=82, rag=0.35, track=4)
    p.lettering("UNDER THE THATCH, PLEASE", "bebas", 23, 300, 76, "#1c1a18", ang=82, rag=0.3, track=3.0)
    x, y = 58, 48
    t = lambda a, b: p.poly([(a, y - 5), (b, y - 5), (b, y + 5), (a, y + 5)])
    flat(p, t(x - 26, x + 10), "#1c1a18")
    flat(p, t(x - 24, x + 9) * p.rect(0, y - 3, NW, y + 3), "#f3f0e6")
    flat(p, t(x + 12, x + 24), "#1c1a18")
    flat(p, p.lines([[(x - 28 + 3.4 * math.sin(q * 6), y - 6 - 17 * q, 2.4) for q in np.linspace(0, 1, 12)]]), "#1c1a18")
    flat(p, np.maximum(p.ring(x, y, 34, 7), p.lines([[(x - 23, y - 23), (x + 23, y + 23)]], 6.4)), "#c4201c")
    return tinned(p, 1.2, "#cfcabc", 2.4, 0.06, 0.24, bleed=0.5)


# ---------------------------------------------------------------------- art8: what the televisions show, the hours
def screen(show) -> np.ndarray:
    """a picture off a television (bartv.py): 640 x 360 made 640 x 335, the three of them on one sheet"""
    im = Image.fromarray((show() * 255 + 0.5).astype(np.uint8)).resize((640, 335), Image.LANCZOS)
    return np.dstack([np.asarray(im), np.full((335, 640), 255, np.uint8)])


picture("tv-match-1", 8, 3, 3, 640, 335, (1.0, 0.5625))(lambda: screen(bartv.match_1))
picture("tv-match-2", 8, 3, 344, 640, 335, (1.0, 0.5625))(lambda: screen(bartv.match_2))
picture("tv-music", 8, 3, 685, 640, 335, (1.0, 0.5625))(lambda: screen(bartv.music))


@picture("sticker-hours", 8, 649, 3, 366, 275, (0.4, 0.3))
def _():
    p = plank("sticker-hours", 366, 275, 0.95)
    p.seams = (66, 137, 204)
    ends = ((3, 362), (6, 359), (1, 364), (5, 361))                                     # four boards, none cut to the same length
    tops = (0.8, *p.seams, 274.2)
    p.cut(np.max([p.rect(a, tops[i] - (0 if i == 0 else 0.4), b, tops[i + 1] + (0 if i == 3 else 0.4), 2.2) for i, (a, b) in enumerate(ends)], 0))
    p.paint(all_over(p), "#3f8fa6", 0, 0.84, 0, vary=0.12)
    p.paint(all_over(p), "#efe5c9", 1, 0.93, 0, vary=0.08)
    p.paint(p.rough_edge(p.rect(-9, 176, 380, 290), 1.6), "#16305f", 1, 0.93, 0.8, vary=0.08)
    p.paint(p.lines([[(8, 173.4), (120, 172.6), (250, 174.2), (359, 173.0)]], 4.2), "#c8201c", 0, 0.92, 1.0, dry=0.15)
    p.lettering("OPEN", "slab", p.fit("OPEN", "slab", 300, 62, 6), 181, 46, "#c8201c", shade=(4.2, 4.4, "#16305f"), hi="#f2a08c", ang=80, rag=0.9, track=6, loose=0.8)
    p.lettering("10 AM", "anton", p.fit("10 AM", "anton", 170, 44, 3), 183, 110, "#16305f", ang=80, rag=0.9, track=3, loose=0.7, turn=-0.8)
    for s in (-1, 1):
        p.paint(p.star(183 + s * 127, 109, 14, turn=-90 + 7 * s), "#e39a16", 40, 0.93, 0.9)
    p.lettering("till the", "script", 37, 183, 152, "#c8201c", ang=75, rag=0.7, loose=0.5, turn=-1.2)
    for s in (-1, 1):
        p.paint(p.lines([[(183 + s * 70, 156, 1.0), (183 + s * 100, 152, 3.0), (183 + s * 142, 155, 0.8)]], 3), "#c8201c", 4, 0.9, 0.8, dry=0.2)
    p.lettering("LAST MAN", "slab", p.fit("LAST MAN", "slab", 312, 58, 3), 183, 225, "#ffd23a", shade=(3.8, 4.0, "#8f1512"), hi="#fff3b4", ang=80, rag=0.9, track=3, loose=0.8)
    p.relief(0.5)
    gaps(p)
    p.fade(0.18)
    flaked(p, 1.25, spots=1.72, seams=p.seams)
    p.scratch(12, 0.35)
    p.grime(0.34, 0.09)
    for i, y in enumerate((33, 102, 170, 240)):                                          # nailed to its two battens
        for x in (27, 339):
            p.screw(x + (i % 2) * 2 - 1, y, 2.4)
    return p


# ---------------------------------------------------------------------- a rice bag's print
@picture("sack-rice", 8, 652, 287, 354, 234, (0.62, 0.41))
def _():
    """25 kg of rice in woven plastic, lying down: its print as it lies on top (blender/lib/bar_styles.py, `sack`)"""
    p = Pic("sack-rice", 354, 234, "#e9e5d8")
    # the weave: flat tapes 3 mm wide over and under one another, the light catching every other one
    q = 1.75
    w = np.sin(p.X * math.pi / q) * np.sin(p.Y * math.pi / q)
    p.rgb *= (1 + 0.055 * w + 0.03 * p.noise(2, 14, 0.5, 6))[..., None]
    G, R, Y, B = "#14613a", "#c4281f", "#e2a51d", "#183a78"
    for y0, y1, c in ((0, 25, G), (209, 234, G), (29, 33.5, Y), (200.5, 205, Y)):
        p.paint(p.rect(-9, y0, 363, y1), c, 0, 0.93, 0.35, vary=0.05, rim=0.0)
    p.paint(p.oval(177, 106, 132, 47), R, 0, 0.94, 0.35, vary=0.05, rim=0.0)
    p.paint(np.clip(p.oval(177, 106, 127, 42.5) - p.oval(177, 106, 124.5, 40.5), 0, 1), Y, 0, 0.94, 0.3, rim=0.0)
    p.lettering("LABADI PEARL", "slab", p.fit("LABADI PEARL", "slab", 206, 31, 1), 177, 100, "#fbf6e8", shade=(1.6, 1.8, "#5b0f0c"), rag=0.3, track=1)
    p.lettering("PERFUMED RICE", "archivo", p.fit("PERFUMED RICE", "archivo", 128, 11, 1.4), 177, 127, Y, rag=0.3, track=1.4)
    # two ears of rice about the oval, the weight in a corner, the small print
    for s_ in (-1, 1):
        for i in range(9):
            a = math.radians(-62 + 15.5 * i)
            x, y = 177 + s_ * (142 + 4 * math.cos(a)) * math.cos(a), 106 + 57 * math.sin(a)
            for d in (-0.55, 0.55):
                u = a + math.pi / 2 + d
                p.paint(p.lines([[(x, y, 1.6), (x + s_ * 4.4 * math.cos(u), y + 4.4 * math.sin(u), 3.6), (x + s_ * 9 * math.cos(u), y + 9 * math.sin(u), 0.6)]]), Y, 0, 0.93, 0.3, rim=0.0)
    p.lettering("25 KG", "archivo", 21, 55, 184, B, rag=0.3, track=0.5)
    p.lettering("LONG GRAIN", "archivo", p.fit("LONG GRAIN", "archivo", 92, 12, 1), 177, 184, G, rag=0.3, track=1)
    p.lettering("5% BROKEN", "archivo", p.fit("5% BROKEN", "archivo", 72, 10, 1), 296, 184, B, rag=0.3, track=1)
    p.lettering("KEEP DRY   -   STORE OFF THE FLOOR", "archivo", 8.5, 177, 49, B, rag=0.3, track=1)
    # carried on shoulders: the print rubbed off its high places, creases, dust along its foot
    n, m = p.noise(3, 60, 0.9, 1), p.noise(1.2, 7, 0.4, 1)
    p.glaze(np.clip(step(1.15, 2.1, n + 0.5 * m), 0, 1), "#e2ddcf", 0.55)
    for i in range(7):
        y, a = p.r.uniform(20, 214), p.r.uniform(-0.25, 0.25)
        d = (p.Y - y) - a * (p.X - 177) - 5 * np.sin(p.X / p.r.uniform(26, 60) + i)
        p.glaze(np.exp(-(d / 1.1) ** 2), "#6b6456", 0.16)
        p.glaze(np.exp(-((d + 2.4) / 1.3) ** 2), "#ffffff", 0.14)
    p.grime(0.16, 0.12)
    return p


# ---------------------------------------------------------------------- the signs on the counters
# (the same board stood on every bar's counter: Kobina, 22 Dec 2026, "they all look alike". Thirteen, 0.3 m wide, 600 px a
# metre, in what was left of sheets 7 and 8; who has which: blender/lib/bar_styles.py CARDS)
CW, CH, CM = 181, 119, (0.30, 0.197)
SW, SH, SM = 198, 94, (0.33, 0.157)
card = lambda name, i: picture(name, 8, 649 + 187 * (i % 2), 527 + 125 * (i // 2), CW, CH, CM)
slip = lambda name, i: picture(name, 7, 3 + 204 * i, 923, SW, SH, SM)


def edge(p: Pic, c, d=4.0, w=2.4, r=3.0):
    """a painted line round it"""
    p.paint(np.clip(p.rect(d, d, p.w - d, p.h - d, r) - p.rect(d + w, d + w, p.w - d - w, p.h - d - w, max(0, r - w)), 0, 1), c, 0, 0.93, 0.8)


def ply(name, w, h, c, old=None) -> Pic:
    p = plank(name, w, h, 0.95)
    p.seams = ()
    if old:
        p.paint(all_over(p), old, 0, 0.82, 0, vary=0.12)
    p.paint(all_over(p), c, 1, 0.94, 0, vary=0.07)
    return p


def handled(p: Pic, k=0.8, spots=1.95, foot=0.22) -> Pic:
    """what a counter does to a painted board: rubbed at its rim, rings, fingers"""
    p.relief(0.45)
    flaked(p, k, spots=spots)
    p.scratch(7, 0.3)
    p.grime(foot, 0.06)
    return p


@card("card-nocredit", 0)
def _():
    p = ply("card-nocredit", CW, CH, "#efe8d3", "#5f8f9c")
    edge(p, "#1c4a8c", 5, 3)
    p.lettering("NO CREDIT", "slab", p.fit("NO CREDIT", "slab", 150, 31, 1), CW / 2, 33, "#c1241b", shade=(2.2, 2.4, "#1b1714"), ang=80, rag=0.7, track=1, loose=0.7)
    p.lettering("today.", "script", 20, 50, 65, "#1c4a8c", ang=78, rag=0.6, loose=0.4, turn=-2)
    p.lettering("Come", "marker", 20, 128, 64, "#1b1714", ang=78, rag=0.6, loose=0.5, turn=-2)
    p.lettering("TOMORROW", "anton", p.fit("TOMORROW", "anton", 138, 23, 2), CW / 2, 93, "#1c4a8c", ang=80, rag=0.7, track=2, loose=0.6, turn=-0.8)
    return handled(p)


@card("card-pay", 1)
def _():
    p = slate("card-pay", CW, CH, "#23282b", ("#7d6343", "#2f7d43"), 8)
    ghost(p, "FULL", "marker", 40, 96, 66, 0.10, 5)
    chalk(p, p.words("Pay", "marker", 33, 45, 38, turn=-3, loose=0.8), "y")
    chalk(p, p.words("before", "marker", 21, 122, 40, turn=-2, loose=0.6), "w")
    chalk(p, p.words("you DRINK", "marker", 27, 90, 71, turn=-1.5, loose=0.7), "w")
    underline(p, 72, 158, 87, "p", False, 2.0)
    chalk(p, p.words("(yes, you too)", "caveat", 17, 98, 100, turn=-1), "b")
    return framed(p)


@card("card-coconut", 2)
def _():
    p = ply("card-coconut", CW, CH, "#1f7344", "#d8b23a")
    edge(p, "#f2c832", 4, 2.2)
    # a green nut with its top cut and a straw in it
    x, y = 38, 71
    p.paint(p.oval(x, y, 24, 27), "#3f8f35", 60, 0.95, 0.6)
    p.paint(np.clip(p.oval(x, y, 24, 27) - p.oval(x - 7, y - 5, 21, 25), 0, 1), "#23611f", 60, 0.9, 0.6)
    p.paint(p.oval(x, y - 20, 15, 6.5), "#f6f0dd", 0, 0.96, 0.4)
    p.paint(p.oval(x + 1, y - 20, 9.5, 3.8), "#cfe0d0", 0, 0.95, 0.3)
    p.paint(p.lines([[(x + 3, y - 20), (x + 15, y - 46), (x + 26, y - 50)]], 3.0), "#d8362a", 70, 0.95, 0.3)
    p.lettering("FRESH", "bangers", 23, 118, 26, "#fdf3cf", ang=80, rag=0.7, track=2, loose=0.6)
    p.lettering("COCONUT", "slab", p.fit("COCONUT", "slab", 101, 24, 0), 122, 54, "#f7d23c", shade=(1.8, 2.0, "#0c3a1f"), ang=80, rag=0.7, loose=0.6)
    p.paint(p.star(122, 89, 27, 11, 0.76), "#c9281c", 30, 0.95, 0.7)
    p.lettering("\u20b515", "archivo", 21, 122, 90, "#fff6dc", ang=80, rag=0.5)
    return handled(p, 0.9)


@card("card-momo", 3)
def _():
    p = Pic("card-momo", CW, CH, "#1246a8")
    p.cut(p.rect(0.4, 0.4, CW - 0.4, CH - 0.4, 6))
    g = (p.Y / CH)[..., None]
    p.rgb[:] = mix(p.rgb * 0 + rgb("#0d3f9c"), rgb("#1b66c9"), (1 - g) * 0.8)
    flat(p, p.poly([(118, CH + 2), (150, 74), (CW + 2, 48), (CW + 2, CH + 2)]), "#f7bd12")
    im = np.asarray(art("bb_chaletel.jpeg", (68, 80, 562, 222)), F32).min(-1) / 255                 # (its white, off its blue)
    flat(p, stamp_at(p, step(0.45, 0.85, im).astype(F32), 56, 21, 94), "#ffffff")
    flat(p, p.words("PAY BY", "archivo", 15, 9, 49, "l"), "#ffffff")
    flat(p, p.words("PHONE HERE", "archivo", p.fit("PHONE HERE", "archivo", 103, 17, 0), 9, 67, "l"), "#f7c21a")
    flat(p, p.words("TILL", "bebas", 13, 9, 88, "l", track=1), "#ffffff")
    flat(p, p.words("204 185", "bebas", 23, 33, 87, "l", track=1.4), "#ffffff")
    flat(p, p.words("Ask for the name first", "thin", 8, 9, 106, "l"), "#dbe6fb")
    # the square a phone reads (no code in it: blocks dealt from a seed)
    q, n, x0, y0 = 2.55, 21, 119.5, 9.5
    flat(p, p.rect(x0 - 4, y0 - 4, x0 + n * q + 4, y0 + n * q + 4, 2), "#ffffff")
    on = p.r.random((n, n)) < 0.47
    for a, b in ((0, 0), (0, n - 7), (n - 7, 0)):
        on[max(0, a - 1):a + 8, max(0, b - 1):b + 8] = False
        on[a:a + 7, b:b + 7] = True
        on[a + 1:a + 6, b + 1:b + 6] = False
        on[a + 2:a + 5, b + 2:b + 5] = True
    i, j = np.clip(((p.Y - y0) / q).astype(int), 0, n - 1), np.clip(((p.X - x0) / q).astype(int), 0, n - 1)
    flat(p, on[i, j] * (p.X > x0) * (p.X < x0 + n * q) * (p.Y > y0) * (p.Y < y0 + n * q) * 1.0, "#14161c")
    # the film over it: bubbles, a scratch, the sun
    p.scratch(6, 0.25, "#ffffff", 0.3)
    sunk(p, 0.10)
    p.grime(0.10, 0.03)
    return p


@card("card-cocktails", 4)
def _():
    p = Pic("card-cocktails", CW, CH, "#c9a677")
    p.rgb *= (1 + 0.05 * p.noise(1.2, 8, 0.5, 5) + 0.05 * p.noise(12, 120))[..., None]
    ink = "#2a1c12"
    hand(p, "COCKTAILS", "slab", p.fit("COCKTAILS", "slab", 120, 19, 1), CW / 2, 20, ink, track=1)
    p.glaze(p.lines([[(24, 34, 1.0), (90, 33.4, 2.0), (157, 34, 1.0)]]), ink, 0.9)
    for k, (a, b) in enumerate((("Sobolo mojito", "45"), ("Palm wine punch", "40"), ("Old Brother sour", "45"), ("Ginger fizz", "35"), ("Coconut, no alcohol", "25"))):
        y = 47 + 14.4 * k
        hand(p, a, "kalam", 12.5, 15, y, ink, anchor="l")
        hand(p, b, "kalam", 13, 166, y, "#8a1f16", anchor="r")
    for x, y, r in ((139, 92, 17), (141, 90, 16)):                              # a glass stood on it
        p.glaze(p.ring(x, y, r, 1.6) * np.clip(0.4 + 0.7 * p.noise(8, 60), 0, 1), "#6b3d1c", 0.35)
    p.relief(0.12)
    p.grime(0.16, 0.05)
    return p


@card("card-fish", 5)
def _():
    p = enamel("card-fish", CW, CH, "#f1eee2", r=6)
    p.paint(np.clip(p.rect(0, 0, CW, CH) - p.rect(8, 8, CW - 8, CH - 8, 6), 0, 1), "#1d5fa6", 0, 0.99, 0.3, vary=0.03, hair=0.4)
    fish(p, 90, 44, 104, 3)
    p.lettering("TILAPIA", "anton", p.fit("TILAPIA", "anton", 74, 25, 1), 52, 82, "#c4201c", ang=82, rag=0.4, track=1)
    p.lettering("& banku", "script", 16.5, 130, 82, "#1a3f78", ang=80, rag=0.4)
    p.lettering("FROM THE FIRE  \u20b5120", "bebas", 14, CW / 2, 102, "#1b1714", ang=82, rag=0.3, track=1.2)
    p.relief(0.4)
    return aged(p, (), 0.8, "#dfe0d8", 0.5, 2.75, 0.08, 0.18, 0.05, 0.03, False, 2.0)


@card("card-wifi", 6)
def _():
    p = Pic("card-wifi", CW, CH, "#f3f1ea")
    p.cut(p.rect(0.4, 0.4, CW - 0.4, CH - 0.4, 5))
    c = "#15745f"
    flat(p, p.rect(-9, -9, CW + 9, 9), c)
    x, y = 36, 74
    fan = p.poly([(x, y + 1), (x - 60, y - 60), (x + 60, y - 60)])
    for r, w in ((13, 6.5), (24.5, 6.5), (36, 6.5)):
        flat(p, p.ring(x, y, r, w) * fan, c)
    flat(p, p.oval(x, y - 1, 4.6), c)
    flat(p, p.words("FREE WI-FI", "archivo", p.fit("FREE WI-FI", "archivo", 96, 17, 0), 78, 36, "l"), "#1b1b1b")
    flat(p, p.words("Password", "thin", 11, 78, 57, "l"), "#55595c")
    hand(p, "buy1drink", "kalam", 19, 125, 76, "#173f9a", -2.5)
    flat(p, p.words("Slow when it rains. Fast when you order.", "thin", 7.6, CW / 2, 104), "#55595c")
    sunk(p, 0.08)
    p.scratch(4, 0.2, "#ffffff", 0.3)
    p.grime(0.10, 0.03)
    return p


@card("card-shots", 7)
def _():
    p = Pic("card-shots", CW, CH, "#14110d")
    p.cut(p.rect(0.4, 0.4, CW - 0.4, CH - 0.4, 3))
    p.rgb *= (1 + 0.10 * p.noise(2, 30))[..., None]
    gold = [(0, "#f6dc93"), (0.5, "#cf9d3a"), (1, "#8f6420")]
    for d, w in ((4, 1.6), (7.5, 0.8)):
        flat(p, np.clip(p.rect(d, d, CW - d, CH - d, 2) - p.rect(d + w, d + w, CW - d - w, CH - d - w, 1.4), 0, 1), gold)
    flat(p, p.words("HAPPYBROTHER", "slab", p.fit("HAPPYBROTHER", "slab", 146, 20, 0.5), CW / 2, 27, track=0.5), gold)
    flat(p, p.words("HERBAL BITTERS", "bebas", 11.5, CW / 2, 44, track=3), "#e9ddc0")
    for x, a, b in ((50, "TOT", "\u20b55"), (131, "DOUBLE", "\u20b59")):
        flat(p, p.words(a, "bebas", 16, x, 63, track=1.5), "#e9ddc0")
        flat(p, p.words(b, "archivo", 26, x, 84), gold)
    flat(p, p.lines([[(CW / 2, 57), (CW / 2, 95)]], 1.0), gold)
    flat(p, p.words("DRINK HAPPY. STAY STRONG, BROTHER!", "bebas", 8.6, CW / 2, 105, track=0.9), "#c9b27a")
    p.scratch(6, 0.3, "#8a7a5a", 0.3)
    p.grime(0.10, 0.03)
    return p


@slip("card-tips", 0)
def _():
    p = Pic("card-tips", SW, SH, "#b98f5e")
    p.rgb *= (1 + 0.05 * np.sin(p.X * 2.1) * 0.5 + 0.05 * p.noise(1.4, 10, 0.5, 6) + 0.05 * p.noise(14, 120))[..., None]
    hand(p, "TIPS", "marker", 35, 48, 42, "#17120e", -4)
    p.glaze(p.lines([[(93, 40, 2.0), (118, 38, 2.6)], [(110, 32, 2.2), (119, 38, 2.6), (111, 45, 2.0)]]), "#a3201a", 0.95)
    hand(p, "school", "marker", 21, 158, 31, "#17120e", -2)
    hand(p, "fees", "marker", 21, 154, 53, "#17120e", -2)
    hand(p, "God bless you", "caveat", 21, 104, 78, "#a3201a", -1.5)
    tape(p, 99, 4, 2, 60, 15)
    p.relief(0.12)
    p.grime(0.2, 0.06)
    return p


@slip("card-khebab", 1)
def _():
    p = ply("card-khebab", SW, SH, "#b5261c", "#e8dcc0")
    edge(p, "#f4c21f", 4, 2)
    p.lettering("KHEBAB", "slab", p.fit("KHEBAB", "slab", 132, 31, 1), 78, 31, "#f7cf33", shade=(2.4, 2.6, "#4a0c08"), ang=80, rag=0.8, track=1, loose=0.7)
    for k, (x, c) in enumerate(((22, "#7a3a1c"), (45, "#c9c2a0"), (66, "#7a3a1c"), (88, "#3f8a35"), (109, "#7a3a1c"))):
        p.paint(p.oval(x + 12, 68 - 0.10 * x, 11.5, 9), c, 20 * k, 0.95, 0.6)
    p.paint(p.lines([[(8, 69), (152, 55)]], 2.2), "#ead9b0", 0, 0.95, 0.3)
    p.paint(p.oval(166, 54, 23, 23), "#f7cf33", 0, 0.95, 0.6)
    p.lettering("\u20b520", "archivo", 19, 166, 55, "#8a1710", ang=80, rag=0.5)
    p.lettering("PEPPER DEY INSIDE", "bebas", 12.5, 78, 84, "#fdf3cf", ang=80, rag=0.4, track=1.2)
    return handled(p, 1.0, 1.85)


@slip("card-sobolo", 2)
def _():
    p = ply("card-sobolo", SW, SH, "#2b98a0", "#e9dfc6")
    edge(p, "#fdf3dc", 4, 2)
    p.lettering("SOBOLO", "bangers", p.fit("SOBOLO", "bangers", 112, 33, 3), 72, 31, "#7a1230", shade=(2.2, 2.4, "#fdf3dc"), ang=80, rag=0.7, track=3, loose=0.7)
    p.lettering("ginger", "marker", 18, 50, 65, "#fdf3dc", ang=78, rag=0.5, loose=0.5, turn=-1)
    p.lettering("pineapple", "marker", 16.5, 136, 66, "#f7dc4a", ang=78, rag=0.5, loose=0.5, turn=-1)
    for x, y in ((158, 26), (176, 34)):                                         # two hibiscus flowers
        for k in range(5):
            a = math.radians(72 * k - 90)
            p.paint(p.oval(x + 7 * math.cos(a), y + 7 * math.sin(a), 6), "#b3173f", 72 * k, 0.95, 0.5)
        p.paint(p.oval(x, y, 2.6), "#f7d23c", 0, 0.95, 0.4)
    p.lettering("ICE COLD", "bebas", 12.5, SW / 2, 84, "#fdf3dc", ang=80, rag=0.4, track=3)
    return handled(p, 1.0)


@slip("card-music", 3)
def _():
    p = ply("card-music", SW, SH, "#1d1b20", "#7a5a8f")
    for k, c in enumerate(("#c8201c", "#f2c21f", "#1f8a45")):
        p.paint(p.rect(-9, 74 + 6.5 * k, SW + 9, 79.6 + 6.5 * k), c, 0, 0.94, 0.8)
    p.lettering("LIVE BAND", "bangers", p.fit("LIVE BAND", "bangers", 132, 33, 3), 80, 28, "#f7d23c", shade=(2.4, 2.6, "#b8281c"), ang=80, rag=0.7, track=3, loose=0.8)
    p.lettering("Saturday", "script", 19, 54, 57, "#fdf3dc", ang=78, rag=0.5, loose=0.4, turn=-1.5)
    p.lettering("8 PM", "anton", 21, 140, 56, "#fdf3dc", ang=80, rag=0.5, track=1, loose=0.5)
    x, y = 178, 38                                                              # a guitar, stood up
    p.paint(np.maximum(p.oval(x, y + 14, 10.5, 9.5), p.oval(x, y + 1, 7.8, 7.4)), "#b86a26", 80, 0.95, 0.5)
    p.paint(p.oval(x, y + 6, 3.0), "#2a1408", 0, 0.95, 0.3)
    p.paint(p.lines([[(x, y + 14), (x, y - 27)]], 2.8), "#e2c08a", 90, 0.95, 0.3)
    return handled(p, 1.0)


@slip("card-nosand", 4)
def _():
    p = ply("card-nosand", SW, SH, "#f0ead8", "#8fb8c4")
    p.paint(p.rough_edge(p.rect(-9, 57, SW + 9, SH + 9), 1.4), "#1f63a8", 1, 0.94, 0.8, vary=0.06)
    p.lettering("NO SAND", "anton", p.fit("NO SAND", "anton", 116, 34, 3), 68, 30, "#c1241b", ang=80, rag=0.7, track=3, loose=0.6)
    p.lettering("ON THE STOOLS", "bebas", 23, SW / 2, 74, "#fbf5e4", ang=80, rag=0.5, track=2.6, loose=0.4)
    # two bare feet, the reason for it
    for x, t in ((150, -10), (174, 8)):
        c, q = math.cos(math.radians(t)), math.sin(math.radians(t))
        at = lambda a, b: (x + a * c - b * q, 30 + a * q + b * c)
        m = np.maximum(p.poly([at(-5.4, -7), at(5.0, -8), at(5.4, -1), at(3.4, 7), at(3.6, 14), at(0, 17), at(-3.4, 14), at(-3.0, 6), at(-5.4, 0)]), 0)
        for k in range(5):
            m = np.maximum(m, p.oval(*at(-5.4 + 2.7 * k, -12.4 + 0.5 * k * k * 0.4), 2.3 - 0.28 * k))
        p.paint(m, "#c9a05a", 80, 0.95, 0.5)
    return handled(p, 1.0)


# ---------------------------------------------------------------------- the sheets
def assemble(done: dict[str, np.ndarray]):
    """the pictures on their sheets: each one's rim runs on 3 px past it (a cloth's goes round to its other side), so neither
    the filter nor a mip finds a gap at a picture's edge; past a cut-out there is its own colour with no alpha"""
    OUT.mkdir(parents=True, exist_ok=True)
    index = {}
    for k in sorted({v[0] for v in PLACE.values()}):
        sheet, have = np.zeros((SHEET, SHEET, 4), np.uint8), np.zeros((SHEET, SHEET), bool)
        for name, (s, x, y, w, h, metres, tiles) in PLACE.items():
            if s != k or name not in done:
                continue
            a = done[name]
            assert a.shape == (h, w, 4), (name, a.shape)
            assert x >= 3 and y >= 3 and x + w <= SHEET - 3 and y + h <= SHEET - 3, name
            assert not have[y - 3:y + h + 3, x - 3:x + w + 3].any(), f"{name} is nearer than 6 px to its neighbour"
            sheet[y - 3:y + h + 3, x - 3:x + w + 3] = np.pad(a, ((3, 3), (3, 3), (0, 0)), mode="wrap" if tiles else "edge")
            have[y - 3:y + h + 3, x - 3:x + w + 3] = True
            hm = metres[1] if isinstance(metres, tuple) else metres * h / w
            index[name] = {"sheet": k, "px": [x, y, x + w, y + h], "w": metres[0] if isinstance(metres, tuple) else metres, "h": round(hm, 3), "tiles": tiles}
        if not have.any():
            continue
        i = nd.distance_transform_edt(~have, return_distances=False, return_indices=True)
        sheet[..., :3] = sheet[i[0], i[1], :3]
        Image.fromarray(sheet).save(OUT / f"art{k}.png")
    (OUT / "art.json").write_text(json.dumps(index, indent=1))
    ims = [Image.open(OUT / f"art{k}.png") for k in range(9) if (OUT / f"art{k}.png").exists()]
    proof = Image.new("RGB", ((SHEET + 12) * min(4, len(ims)) - 12, (SHEET + 12) * ((len(ims) + 3) // 4) - 12), (96, 98, 102))
    for k, im in enumerate(ims):                            # (four across)
        proof.paste(im, (k % 4 * (SHEET + 12), k // 4 * (SHEET + 12)), im)
    proof.save(OUT / "art_proof.jpg", quality=90)


def main(only: list[str]):
    old, done = {}, {}
    if (OUT / "art.json").exists():
        old = json.loads((OUT / "art.json").read_text())
    for name, pl in PLACE.items():
        rect = [pl[1], pl[2], pl[1] + pl[3], pl[2] + pl[4]]
        if only and name not in only and f"art{pl[0]}" not in only:
            if name in old and old[name]["sheet"] == pl[0] and old[name]["px"] == rect:
                done[name] = np.asarray(Image.open(OUT / f"art{pl[0]}.png").crop(rect))
            continue
        t = time.time()
        p = DRAW[name]()
        done[name] = p.done() if isinstance(p, Pic) else p
        print(f"{name:22s} {time.time() - t:5.1f} s", flush=True)
    assemble(done)


if __name__ == "__main__":
    main(sys.argv[1:])
