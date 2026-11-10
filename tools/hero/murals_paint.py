"""The Flower Pot Interchange's murals as one texture atlas (Kobina, 8 Nov 2026: "will be nice if we have the beautiful
ornaments and murals too"; 10 Nov: the first murals, figures as coloured cells of geometry, read as 8-bit sprites).

Painted here, in the spirit of what is there (docs/hero/interchanges/flowerpot-notes.md section 3: scenes of daily life
and children's games on one strong colour each, the caps in wax-print and kente patterns), not copied from the photos:
flat illustration with soft shading, figures posed on a skeleton, drawn four times over and filtered down.

  pipeline/.venv/bin/python tools/hero/murals_paint.py [OUT.png]

Writes a 2048 x 2048 atlas of 4 x 4 tiles (512 px):
- tiles 0-11: a column's wrap, u round the column (0..1 = the whole way round), v up its painted height; a figure faces
  each way across the viaduct at u 0.25 and 0.75, motifs between them;
- tiles 12-15: cap patterns that repeat (wax print swirls, a flower print, a red swirl, kente zig-zags).
Then public/textures/murals-flowerpot.ktx2 (basisu, UASTC, mipmapped), which the game loads (src/render/heroMaterial.ts
loadMurals). A gutter of 8 px round each column tile keeps mip levels from bleeding between tiles.
"""
from __future__ import annotations

import math
import random
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SS = 4                       # supersampling
T = 512                      # tile size in the atlas
W = T * SS                   # a tile while painting
GUT = 8 * SS                 # gutter inside a column tile

SKINS = [(122, 74, 46), (96, 58, 36), (142, 90, 58), (80, 48, 30), (110, 66, 40)]
INK = (34, 24, 20)


def rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def shade(c, k):
    return tuple(max(0, min(255, int(c[i] * k))) for i in range(3))


# ------------------------------------------------------------------------------------------------ drawing
class Canvas:
    def __init__(self, bg):
        self.im = Image.new("RGB", (W, W), bg)
        self.d = ImageDraw.Draw(self.im)

    def P(self, u, v):
        """u 0..1 across, v 0..1 up -> pixels"""
        return (u * W, (1.0 - v) * W)

    def disc(self, u, v, r, c):
        x, y = self.P(u, v)
        r *= W
        self.d.ellipse([x - r, y - r, x + r, y + r], fill=c)

    def ell(self, u, v, rx, ry, c, ang=0.0):
        if ang == 0.0:
            x, y = self.P(u, v)
            self.d.ellipse([x - rx * W, y - ry * W, x + rx * W, y + ry * W], fill=c)
            return
        pts = [(u + rx * math.cos(a) * math.cos(ang) - ry * math.sin(a) * math.sin(ang),
                v + rx * math.cos(a) * math.sin(ang) + ry * math.sin(a) * math.cos(ang)) for a in (2 * math.pi * k / 40 for k in range(40))]
        self.poly(pts, c)

    def poly(self, pts, c):
        self.d.polygon([self.P(u, v) for u, v in pts], fill=c)

    def line(self, pts, w, c):
        """a stroke of width w (in tile units) through pts, round joints and ends"""
        q = [self.P(u, v) for u, v in pts]
        ww = max(1, int(w * W))
        self.d.line(q, fill=c, width=ww, joint="curve")
        for x, y in (q[0], q[-1]):
            self.d.ellipse([x - ww / 2, y - ww / 2, x + ww / 2, y + ww / 2], fill=c)

    def rect(self, u0, v0, u1, v1, c):
        x0, y0 = self.P(u0, v1)
        x1, y1 = self.P(u1, v0)
        self.d.rectangle([x0, y0, x1, y1], fill=c)

    def text(self, u, v, s, size, c):
        from PIL import ImageFont
        try:
            f = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", int(size * W))
        except OSError:
            f = ImageFont.load_default()
        x, y = self.P(u, v)
        self.d.text((x, y), s, fill=c, font=f, anchor="mm")


def bez(p0, p1, p2, n=10):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])
            for t in (k / n for k in range(n + 1))]


# ------------------------------------------------------------------------------------------------ figures
# A pose: joints in figure units (x right, y up; feet at 0, the top of the head at 1), for the figure's right (R) and
# left (L) as the viewer sees them.
POSES = {
    "stand": {"hip": 0.50, "sh": 0.80, "lean": 0.0, "R": {"el": (0.17, 0.64), "wr": (0.19, 0.49), "kn": (0.07, 0.26), "an": (0.07, 0.03)},
              "L": {"el": (-0.17, 0.64), "wr": (-0.19, 0.49), "kn": (-0.07, 0.26), "an": (-0.07, 0.03)}},
    "fists": {"hip": 0.50, "sh": 0.80, "lean": 0.0, "R": {"el": (0.24, 0.92), "wr": (0.22, 1.08), "kn": (0.08, 0.26), "an": (0.10, 0.03)},
              "L": {"el": (-0.24, 0.92), "wr": (-0.22, 1.08), "kn": (-0.08, 0.26), "an": (-0.10, 0.03)}},
    "jump": {"hip": 0.52, "sh": 0.82, "lean": 0.0, "R": {"el": (0.24, 0.80), "wr": (0.34, 0.90), "kn": (0.20, 0.40), "an": (0.12, 0.18)},
             "L": {"el": (-0.24, 0.80), "wr": (-0.34, 0.90), "kn": (-0.20, 0.40), "an": (-0.12, 0.18)}},
    "dance": {"hip": 0.50, "sh": 0.80, "lean": 0.04, "R": {"el": (0.20, 0.96), "wr": (0.14, 1.12), "kn": (0.12, 0.28), "an": (0.16, 0.03)},
              "L": {"el": (-0.22, 0.70), "wr": (-0.34, 0.74), "kn": (-0.05, 0.26), "an": (-0.08, 0.03)}},
    "hold": {"hip": 0.50, "sh": 0.80, "lean": 0.0, "R": {"el": (0.16, 0.64), "wr": (0.06, 0.62), "kn": (0.07, 0.26), "an": (0.07, 0.03)},
             "L": {"el": (-0.16, 0.64), "wr": (-0.06, 0.62), "kn": (-0.07, 0.26), "an": (-0.07, 0.03)}},
    "ball": {"hip": 0.50, "sh": 0.80, "lean": 0.0, "R": {"el": (0.20, 0.64), "wr": (0.16, 0.54), "kn": (0.07, 0.26), "an": (0.07, 0.03)},
             "L": {"el": (-0.17, 0.64), "wr": (-0.19, 0.49), "kn": (-0.07, 0.26), "an": (-0.07, 0.03)}},
    "crouch": {"hip": 0.28, "sh": 0.56, "lean": 0.10, "R": {"el": (0.16, 0.40), "wr": (0.24, 0.20), "kn": (0.20, 0.30), "an": (0.10, 0.02)},
               "L": {"el": (-0.06, 0.40), "wr": (0.10, 0.22), "kn": (0.04, 0.32), "an": (-0.08, 0.02)}},
    "bend": {"hip": 0.46, "sh": 0.52, "lean": 0.42, "R": {"el": (0.30, 0.40), "wr": (0.22, 0.28), "kn": (0.08, 0.24), "an": (0.06, 0.02)},
             "L": {"el": (0.26, 0.40), "wr": (0.16, 0.28), "kn": (-0.04, 0.24), "an": (-0.06, 0.02)}},
    "leap": {"hip": 0.80, "sh": 1.08, "lean": 0.05, "R": {"el": (0.20, 0.98), "wr": (0.30, 0.86), "kn": (0.26, 0.74), "an": (0.36, 0.56)},
             "L": {"el": (-0.16, 1.00), "wr": (-0.02, 0.86), "kn": (-0.24, 0.72), "an": (-0.34, 0.54)}},
    "sit": {"hip": 0.36, "sh": 0.66, "lean": 0.08, "R": {"el": (0.18, 0.50), "wr": (0.30, 0.54), "kn": (0.26, 0.36), "an": (0.24, 0.03)},
            "L": {"el": (0.10, 0.50), "wr": (0.26, 0.56), "kn": (0.22, 0.38), "an": (0.20, 0.03)}},
    "drum": {"hip": 0.36, "sh": 0.66, "lean": 0.0, "R": {"el": (0.20, 0.52), "wr": (0.10, 0.46), "kn": (0.18, 0.36), "an": (0.20, 0.03)},
             "L": {"el": (-0.20, 0.52), "wr": (-0.10, 0.46), "kn": (-0.18, 0.36), "an": (-0.20, 0.03)}},
}


VARY = {"#d6342c": "#2f6fd0", "#2c6fd6": "#2e9b48", "#d0312d": "#f2c12e", "#1f8a4c": "#7d3fa0", "#6a2c91": "#1f8a4c",
        "#2e9b48": "#d0312d", "#f07c22": "#e2408c", "#2f6fd0": "#2e9b48", "#f6d04d": "#59b6e6", "#f08a24": "#2fa0a0",
        "#e2408c": "#f08a24", "#fafafa": "#f6d04d", "#2a8a8a": "#d0312d", "#3d7fd8": "#f08a24", "#1aa39a": "#7d3fa0"}


def vary(col):
    h = "#%02x%02x%02x" % col
    return rgb(VARY[h]) if h in VARY else col


def figure(c: Canvas, cx: float, base: float, H: float, pose: str, skin, top, bottom, hair="short", dress=False,
           wrapper=False, face_paint=None, shoes=INK, sleeve=True, profile=0.0):
    """a person: cx the middle across (tile u), base the feet (tile v), H the height (tile units); the one on the
    column's far side (u past 0.5) in another skin and other colours"""
    if cx > 0.5:
        skin = SKINS[(SKINS.index(skin) + 2) % len(SKINS)] if skin in SKINS else skin
        top, bottom = vary(top), vary(bottom)
    p = POSES[pose]
    lean = p["lean"]
    S = lambda x, y: (cx + x * H, base + y * H)
    sh_y, hip_y = p["sh"], p["hip"]
    neck = (lean * 0.5, sh_y + 0.03)
    hd = (lean * 0.9 + profile * 0.02, sh_y + 0.12)
    shR, shL = (0.11 + lean * 0.4, sh_y), (-0.11 + lean * 0.4, sh_y)
    hpR, hpL = (0.06, hip_y), (-0.06, hip_y)
    dark = shade(skin, 0.72)
    limb_w = {"arm": 0.050, "fore": 0.044, "thigh": 0.075, "shin": 0.058}

    def limb(a, b, w, col):
        c.line([S(*a), S(*b)], w * H, shade(col, 0.78))
        c.line([S(a[0] - 0.006, a[1] + 0.004), S(b[0] - 0.006, b[1] + 0.004)], w * H * 0.62, col)

    def leg(side):
        j = p[side]
        hp = hpR if side == "R" else hpL
        limb(hp, j["kn"], limb_w["thigh"], skin)
        limb(j["kn"], j["an"], limb_w["shin"], skin)
        ax_, ay_ = j["an"]
        c.ell(*S(ax_ + (0.03 if side == "R" else -0.03), ay_ - 0.005), 0.05 * H, 0.022 * H, shoes)

    def arm(side, clothed):
        j = p[side]
        s0 = shR if side == "R" else shL
        limb(s0, j["el"], limb_w["arm"], top if clothed else skin)
        limb(j["el"], j["wr"], limb_w["fore"], skin)
        c.disc(*S(*j["wr"]), 0.03 * H, skin)

    # back limbs, then the body, then the front limbs
    leg("L")
    arm("L", sleeve)
    leg("R")
    # trousers / shorts / skirt / wrapper
    if wrapper:
        c.poly([S(-0.14, hip_y + 0.04), S(0.14 + lean * 0.3, hip_y + 0.04), S(0.18, 0.06), S(-0.18, 0.06)], bottom)
        c.poly([S(-0.14, hip_y + 0.02), S(0.14 + lean * 0.3, hip_y + 0.02), S(0.12, hip_y - 0.04), S(-0.12, hip_y - 0.04)], shade(bottom, 0.8))
    elif dress:
        c.poly([S(-0.13 + lean * 0.4, sh_y - 0.02), S(0.13 + lean * 0.4, sh_y - 0.02), S(0.22, hip_y - 0.18), S(-0.22, hip_y - 0.18)], bottom)
    else:
        for side in ("L", "R"):
            j = p[side]
            hp = hpR if side == "R" else hpL
            k = (hp[0] + (j["kn"][0] - hp[0]) * 0.55, hp[1] + (j["kn"][1] - hp[1]) * 0.55)
            c.line([S(*hp), S(*k)], limb_w["thigh"] * H * 1.25, bottom)
        c.poly([S(-0.12, hip_y + 0.05), S(0.12, hip_y + 0.05), S(0.11, hip_y - 0.04), S(-0.11, hip_y - 0.04)], bottom)
    # the torso
    if not dress:
        c.poly([S(shL[0] - 0.02, sh_y + 0.01), S(shR[0] + 0.02, sh_y + 0.01), S(0.12, hip_y + 0.04), S(-0.12, hip_y + 0.04)], top)
        c.poly([S(shL[0] - 0.02, sh_y + 0.01), S(shL[0] + 0.05, sh_y + 0.01), S(-0.07, hip_y + 0.04), S(-0.12, hip_y + 0.04)], shade(top, 0.86))
    else:
        c.poly([S(shL[0] - 0.02, sh_y + 0.01), S(shR[0] + 0.02, sh_y + 0.01), S(0.10, hip_y + 0.06), S(-0.10, hip_y + 0.06)], top)
    arm("R", sleeve)
    # the neck and head
    c.line([S(*neck), S(neck[0], neck[1] + 0.05)], 0.05 * H, dark)
    hx, hy = hd
    if hair == "afro":
        c.ell(*S(hx, hy + 0.03), 0.095 * H, 0.085 * H, INK)
    elif hair == "puffs":
        for dx in (-0.07, 0.07):
            c.disc(*S(hx + dx, hy + 0.07), 0.04 * H, INK)
    elif hair == "threaded":
        for k in range(5):
            a = math.pi * (0.15 + 0.7 * k / 4)
            tip = (hx + 0.11 * math.cos(a), hy + 0.02 + 0.13 * math.sin(a))
            c.line([S(hx, hy + 0.03), S(*tip)], 0.012 * H, INK)
            c.disc(*S(*tip), 0.016 * H, INK)
    elif hair == "wrap":
        c.ell(*S(hx, hy + 0.05), 0.085 * H, 0.06 * H, bottom)
        c.ell(*S(hx + 0.05, hy + 0.08), 0.04 * H, 0.03 * H, shade(bottom, 0.85))
    c.ell(*S(hx, hy), 0.068 * H, 0.08 * H, skin)
    c.ell(*S(hx - 0.022, hy), 0.03 * H, 0.07 * H, shade(skin, 0.88))     # the shadowed cheek
    if hair in ("short", "afro", "braids"):
        c.ell(*S(hx, hy + 0.045), 0.07 * H, 0.04 * H, INK)
    if hair == "braids":
        for dx in (-0.06, -0.03, 0.03, 0.06):
            c.line([S(hx + dx, hy + 0.04), S(hx + dx * 1.3, hy - 0.08)], 0.012 * H, INK)
    if face_paint:
        for k, col in enumerate(face_paint):
            c.rect(*S(hx - 0.06, hy + 0.012 - k * 0.018), *S(hx + 0.06, hy + 0.03 - k * 0.018), col)
    # the face: eyes, a smile (turned a little when in profile)
    ex = hx + profile * 0.025
    for dx in ((-0.024, 0.024) if abs(profile) < 0.5 else (0.03 * math.copysign(1, profile),)):
        c.ell(*S(ex + dx, hy + 0.01), 0.010 * H, 0.008 * H, (245, 240, 230))
        c.disc(*S(ex + dx + profile * 0.003, hy + 0.009), 0.0055 * H, INK)
    c.line(bez(S(ex - 0.02, hy - 0.035), S(ex, hy - 0.05), S(ex + 0.02, hy - 0.035), 6), 0.008 * H, (120, 40, 36))
    return S, p


# ------------------------------------------------------------------------------------------------ grounds and motifs
def ground(c: Canvas, base, second=None, band=None, rnd=None):
    c.rect(0, 0, 1, 1, base)
    if band:
        # a wavy band at the foot: water, a field
        pts = [(0, 0)] + [(u, 0.17 + 0.03 * math.sin(u * 2 * math.pi * 3 + 1.0)) for u in (k / 60 for k in range(61))] + [(1, 0)]
        c.poly(pts, band)
        pts2 = [(0, 0)] + [(u, 0.10 + 0.025 * math.sin(u * 2 * math.pi * 4 + 2.0)) for u in (k / 60 for k in range(61))] + [(1, 0)]
        c.poly(pts2, shade(band, 0.85))


def bubbles(c, rnd, col, n=26, avoid=()):
    for _ in range(n):
        u, v, r = rnd.random(), 0.2 + 0.75 * rnd.random(), rnd.choice((0.008, 0.012, 0.018, 0.026))
        if any(abs(((u - a + 0.5) % 1.0) - 0.5) < 0.12 for a in avoid):
            continue
        c.disc(u, v, r, col)
        c.disc(u - r * 0.3, v + r * 0.3, r * 0.35, mix(col, (255, 255, 255), 0.6))


def dots(c, rnd, col, n=60, avoid=()):
    for _ in range(n):
        u, v = rnd.random(), 0.22 + 0.74 * rnd.random()
        if any(abs(((u - a + 0.5) % 1.0) - 0.5) < 0.11 for a in avoid):
            continue
        c.disc(u, v, 0.0045, col)


def flowers(c, rnd, petal, centre, n=10, v0=0.04, v1=0.22, avoid=()):
    for _ in range(n):
        u, v = rnd.random(), v0 + (v1 - v0) * rnd.random()
        if any(abs(((u - a + 0.5) % 1.0) - 0.5) < 0.10 for a in avoid):
            continue
        r = rnd.choice((0.014, 0.02, 0.026))
        for k in range(5):
            a = 2 * math.pi * k / 5 + rnd.random()
            c.ell(u + r * 0.9 * math.cos(a), v + r * 0.9 * math.sin(a), r * 0.75, r * 0.55, petal, a)
        c.disc(u, v, r * 0.42, centre)


def stripes(c, cols, u0, u1, w=0.02):
    k = 0
    u = u0
    while u < u1:
        c.rect(u, 0, min(u1, u + w), 1, cols[k % len(cols)])
        u += w
        k += 1


def leaves(c, rnd, col, n=14, avoid=()):
    for _ in range(n):
        u, v = rnd.random(), 0.25 + 0.7 * rnd.random()
        if any(abs(((u - a + 0.5) % 1.0) - 0.5) < 0.12 for a in avoid):
            continue
        a = rnd.uniform(0, math.pi)
        c.ell(u, v, 0.035, 0.012, col, a)
        c.line([(u - 0.03 * math.cos(a), v - 0.03 * math.sin(a)), (u + 0.03 * math.cos(a), v + 0.03 * math.sin(a))], 0.002, shade(col, 0.7))


# ------------------------------------------------------------------------------------------------ the column murals
SIDES = (0.25, 0.75)


def m_water(c, rnd):
    """'Water is life': a boy in a red T-shirt raising his fists over a wavy water band, another climbing on a friend"""
    ground(c, rgb("#f39a2b"), band=rgb("#2f86b8"))
    c.rect(0, 0.6, 1, 1, rgb("#f6c33b"))
    for u in SIDES:
        S, _ = figure(c, u, 0.2, 0.62, "fists", SKINS[0], rgb("#d6342c"), rgb("#3b4fa8"))
        c.text(u, 0.2 + 0.62 * 0.66, "WATER IS LIFE", 0.016, (250, 246, 236))
    for u in (0.5, 0.0, 1.0):
        figure(c, u, 0.06, 0.18, "jump", SKINS[2], rgb("#7d3fa0"), rgb("#7d3fa0"), sleeve=False)
    bubbles(c, rnd, rgb("#ffe7a8"), 18, SIDES)


def m_jump(c, rnd):
    """ampe: a boy in a blue T-shirt jumping, knees up"""
    ground(c, rgb("#ee7a22"))
    stripes(c, [rgb("#ee7a22"), rgb("#f08c35")], 0.0, 1.0, 0.04)
    for u, sk in zip(SIDES, (SKINS[1], SKINS[4])):
        figure(c, u, 0.18, 0.62, "jump", sk, rgb("#2c6fd6"), rgb("#d0312d"))
    dots(c, rnd, rgb("#fff1d0"), 70, SIDES)
    c.rect(0, 0, 1, 0.08, rgb("#7a4a2a"))


def m_ball(c, rnd):
    """a girl in a patterned dress with a football, her face painted in the national colours"""
    ground(c, rgb("#f2c12e"))
    for k in range(12):
        u = k / 12 + 0.04
        c.disc(u, 0.86, 0.03, (250, 250, 250))
        c.disc(u, 0.86, 0.012, INK)
    for u in SIDES:
        S, p = figure(c, u, 0.1, 0.66, "ball", SKINS[0], rgb("#1f8a4c"), rgb("#1f8a4c"), hair="puffs", dress=True,
                      face_paint=[rgb("#ce1126"), rgb("#fcd116"), rgb("#006b3f")])
        bx, by = S(0.24, 0.50)
        c.disc(bx, by, 0.055, (250, 250, 250))
        for a in range(5):
            c.disc(bx + 0.03 * math.cos(a * 1.256), by + 0.03 * math.sin(a * 1.256), 0.012, INK)
        c.disc(bx, by, 0.014, INK)
    bubbles(c, rnd, rgb("#fbe08a"), 14, SIDES)


def m_dance(c, rnd):
    """a woman dancing, one arm raised, in a white top and a purple wrapper; hibiscus at her feet"""
    ground(c, rgb("#e2408c"))
    for u in SIDES:
        figure(c, u, 0.12, 0.70, "dance", SKINS[3], (246, 243, 236), rgb("#6a2c91"), hair="wrap", wrapper=True)
    flowers(c, rnd, rgb("#d81e2a"), rgb("#f6d04d"), 26, 0.02, 0.2)
    for u in (0.0, 0.5):
        for k in range(14):
            a = k * 0.55
            c.disc(u + 0.012 * k * math.cos(a) * 0.4, 0.72 + 0.012 * k * math.sin(a) * 0.4, 0.008, rgb("#7fc241"))


def m_cradle(c, rnd):
    """a boy in a green vest holding up a cat's cradle"""
    ground(c, rgb("#f6b52e"))
    stripes(c, [rgb("#3ea05a"), rgb("#8a55b8")], 0.44, 0.56, 0.03)
    stripes(c, [rgb("#3ea05a"), rgb("#8a55b8")], 0.94, 1.0, 0.03)
    stripes(c, [rgb("#3ea05a"), rgb("#8a55b8")], 0.0, 0.06, 0.03)
    for u in SIDES:
        S, p = figure(c, u, 0.16, 0.64, "hold", SKINS[2], rgb("#2e9b48"), rgb("#2b3a70"), sleeve=False)
        a, b = S(-0.06, 0.62), S(0.06, 0.62)
        pts = [a, (a[0] + 0.015, a[1] + 0.03), (b[0] - 0.015, b[1] - 0.02), b, (b[0] - 0.015, b[1] + 0.03), (a[0] + 0.015, a[1] - 0.02), a]
        c.line(pts, 0.003, (250, 250, 250))
    dots(c, rnd, rgb("#fff3c4"), 50, SIDES)


def m_leapfrog(c, rnd):
    """leapfrog: a laughing boy leaping over a girl bent down"""
    ground(c, rgb("#f6c33b"))
    bubbles(c, rnd, rgb("#f19a33"), 30, SIDES)
    for u in SIDES:
        figure(c, u + 0.01, 0.12, 0.44, "bend", SKINS[4], rgb("#3d7fd8"), rgb("#3d7fd8"), hair="puffs", dress=True)
        figure(c, u - 0.02, 0.24, 0.42, "leap", SKINS[1], rgb("#f07c22"), rgb("#1aa39a"))
    c.rect(0, 0, 1, 0.1, rgb("#c5853c"))


def m_oware(c, rnd):
    """oware: the board painted on the column, two rows of pits with their seeds, and a girl crouching to play"""
    ground(c, rgb("#d9a12a"))
    for u in SIDES:
        x0, x1 = u - 0.13, u + 0.13
        c.rect(x0, 0.5, x1, 0.74, rgb("#6b3a1e"))
        c.rect(x0 + 0.01, 0.51, x1 - 0.01, 0.73, rgb("#8a4f28"))
        for row in (0.56, 0.68):
            for k in range(6):
                px = x0 + 0.025 + k * (x1 - x0 - 0.05) / 5
                c.ell(px, row, 0.017, 0.022, rgb("#4a2412"))
                for s in range(3):
                    c.disc(px - 0.006 + 0.006 * s, row - 0.004 + 0.005 * (s % 2), 0.0045, rgb("#9fb3c8"))
        figure(c, u + 0.02, 0.08, 0.5, "crouch", SKINS[0], rgb("#fafafa"), rgb("#2b2b6e"), hair="braids")
    leaves(c, rnd, rgb("#5a8f2e"), 12, SIDES)


def m_study(c, rnd):
    """a man at a wooden desk, writing"""
    ground(c, rgb("#f2c12e"))
    c.rect(0.46, 0, 0.54, 1, rgb("#d0312d"))
    c.rect(0.0, 0, 0.04, 1, rgb("#d0312d"))
    c.rect(0.96, 0, 1.0, 1, rgb("#d0312d"))
    for u in SIDES:
        S, p = figure(c, u - 0.06, 0.14, 0.62, "sit", SKINS[1], rgb("#2f6fd0"), rgb("#3a3a3a"))
        c.rect(*S(0.24, 0.50), *S(0.52, 0.55), rgb("#7a4a24"))
        c.rect(*S(0.44, 0.0), *S(0.48, 0.50), rgb("#6a3e1e"))
        c.rect(*S(0.28, 0.55), *S(0.40, 0.57), (248, 248, 240))
        c.rect(*S(0.00, 0.0), *S(0.04, 0.36), rgb("#6a3e1e"))
    c.rect(0.08, 0.22, 0.14, 0.4, rgb("#3ea05a"))
    c.rect(0.58, 0.22, 0.64, 0.4, rgb("#ee7a22"))


def m_bubble(c, rnd):
    """a young woman in profile, eyes closed, her hair threaded in knots, blowing a bubble"""
    ground(c, rgb("#f4c430"))
    bubbles(c, rnd, rgb("#f08a24"), 40, ())
    for u in SIDES:
        S, p = figure(c, u, 0.08, 0.72, "hold", SKINS[3], (246, 243, 236), rgb("#2a8a8a"), hair="threaded", profile=1.0)
        bx, by = S(0.20, 0.95)
        c.disc(bx, by, 0.045, mix(rgb("#f4c430"), (255, 255, 255), 0.45))
        c.disc(bx, by, 0.038, mix(rgb("#f4c430"), (255, 255, 255), 0.2))
        c.disc(bx - 0.012, by + 0.012, 0.01, (255, 255, 255))


def m_drum(c, rnd):
    """a drummer: a man seated with a drum between his knees"""
    ground(c, rgb("#2747a8"))
    flowers(c, rnd, rgb("#f6d04d"), rgb("#e2408c"), 16, 0.82, 0.98)
    for u in SIDES:
        S, p = figure(c, u, 0.14, 0.64, "drum", SKINS[1], rgb("#f6d04d"), rgb("#1b1b1b"), hair="afro", sleeve=False)
        x0, y0 = S(-0.10, 0.08)
        x1, y1 = S(0.10, 0.46)
        c.poly([(x0, y0), (x1, y0), (x1 + 0.01, y1), (x0 - 0.01, y1)], rgb("#8a4f28"))
        c.ell((x0 + x1) / 2, y1, (x1 - x0) / 2 + 0.01, 0.014, rgb("#efe2c4"))
        for k in range(5):
            xx = x0 + (x1 - x0) * k / 4
            c.line([(xx, y0 + 0.02), (xx + 0.003, y1 - 0.01)], 0.003, rgb("#e8c26a"))
    c.rect(0, 0, 1, 0.07, rgb("#59b6e6"))


def m_fan(c, rnd):
    """a football fan, waist up and large: a red top, his face painted black and white"""
    ground(c, rgb("#f2c12e"))
    stripes(c, [rgb("#ce1126"), rgb("#fcd116"), rgb("#006b3f")], 0.44, 0.56, 0.04)
    stripes(c, [rgb("#ce1126"), rgb("#fcd116"), rgb("#006b3f")], 0.94, 1.0, 0.02)
    stripes(c, [rgb("#006b3f")], 0.0, 0.06, 0.06)
    for u, sk in zip(SIDES, (SKINS[4], SKINS[1])):
        figure(c, u, -0.12, 0.92, "fists", sk, rgb("#d6342c"), rgb("#d6342c"), face_paint=[INK, (250, 250, 250), INK])


def m_market(c, rnd):
    """a market woman with a basin of oranges on her head"""
    ground(c, rgb("#59b6e6"))
    c.rect(0, 0, 1, 0.12, rgb("#7a1f2b"))
    for u in SIDES:
        S, p = figure(c, u, 0.12, 0.66, "fists", SKINS[0], rgb("#f08a24"), rgb("#1f8a4c"), hair="wrap", wrapper=True)
        bx, by = S(0.0, 1.06)
        c.ell(bx, by, 0.09, 0.022, rgb("#c0c4c8"))
        for k in range(7):
            c.disc(bx - 0.06 + 0.02 * k, by + 0.02 + 0.008 * (k % 2), 0.013, rgb("#f39a2b"))
    leaves(c, rnd, rgb("#2e8b3e"), 16, SIDES)


def m_kids(c, rnd):
    """three children skipping, a rope arcing over them"""
    ground(c, rgb("#9fdcc0"))
    c.rect(0, 0, 1, 0.1, rgb("#4fa23a"))
    for u in SIDES:
        figure(c, u, 0.14, 0.5, "jump", SKINS[2], rgb("#e2408c"), rgb("#2b3a70"), hair="puffs")
        for dx, col in ((-0.12, rgb("#f2c12e")), (0.12, rgb("#2f6fd0"))):
            figure(c, u + dx, 0.1, 0.44, "stand", SKINS[0], col, rgb("#1b1b1b"))
        c.line(bez((u - 0.12, 0.33), (u, 0.92), (u + 0.12, 0.33), 16), 0.004, rgb("#d0312d"))
    flowers(c, rnd, (250, 250, 250), rgb("#f2c12e"), 18, 0.76, 0.98, SIDES)


COLUMNS = [m_water, m_jump, m_ball, m_dance, m_cradle, m_leapfrog, m_oware, m_study, m_bubble, m_drum, m_fan, m_kids]


# ------------------------------------------------------------------------------------------------ cap patterns
def p_wax(c, rnd):
    """Dutch wax print: a yellow ground, blue swirls, black dotted circles, wavy stripes"""
    c.rect(0, 0, 1, 1, rgb("#f2c12e"))
    for v in (0.1, 0.5, 0.9):
        c.line([(u, v + 0.04 * math.sin(u * 4 * math.pi)) for u in (k / 40 for k in range(41))], 0.03, rgb("#e9a91e"))
    for cx, cy in ((0.25, 0.3), (0.75, 0.7), (0.75, 0.3 - 1.0), (0.25, 1.3)):
        for i in range(3):
            pts = [(cx + (0.03 + 0.05 * t) * math.cos(t * 6.0 + i * 2.1), cy + (0.03 + 0.05 * t) * math.sin(t * 6.0 + i * 2.1)) for t in (k / 30 for k in range(31))]
            c.line(pts, 0.022, rgb("#2747a8"))
    for cx, cy in ((0.75, 0.3), (0.25, 0.7)):
        for k in range(12):
            a = 2 * math.pi * k / 12
            c.disc(cx + 0.11 * math.cos(a), cy + 0.11 * math.sin(a), 0.014, INK)
        c.disc(cx, cy, 0.05, INK)
        c.disc(cx, cy, 0.03, rgb("#f2c12e"))


def p_flower(c, rnd):
    """lilac with big yellow-and-white flowers and orange-blue swirls"""
    c.rect(0, 0, 1, 1, rgb("#b48ad6"))
    for cx, cy, r in ((0.25, 0.25, 0.14), (0.75, 0.75, 0.14), (0.75, 0.2, 0.08), (0.2, 0.75, 0.08)):
        for k in range(8):
            a = 2 * math.pi * k / 8
            c.ell(cx + r * 0.6 * math.cos(a), cy + r * 0.6 * math.sin(a), r * 0.5, r * 0.3, (250, 248, 240), a)
        c.disc(cx, cy, r * 0.35, rgb("#f6c33b"))
    for cx, cy in ((0.5, 0.5), (0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 1.0)):
        pts = [(cx + 0.06 * t * math.cos(t * 7), cy + 0.06 * t * math.sin(t * 7)) for t in (k / 24 for k in range(25))]
        c.line(pts, 0.016, rgb("#f08a24"))
        c.line([(x + 0.01, y) for x, y in pts], 0.008, rgb("#2f6fd0"))


def p_red(c, rnd):
    """a red swirl print on pink"""
    c.rect(0, 0, 1, 1, rgb("#f08bb4"))
    for cx in (0.0, 0.5, 1.0):
        for cy in (0.0, 0.5, 1.0):
            if (round(cx * 2) + round(cy * 2)) % 2:
                continue
            pts = [(cx + 0.16 * (1 - t) * math.cos(t * 9), cy + 0.16 * (1 - t) * math.sin(t * 9)) for t in (k / 40 for k in range(41))]
            c.line(pts, 0.03, rgb("#c81d3a"))
    for cx, cy in ((0.5, 0.0), (0.0, 0.5), (1.0, 0.5), (0.5, 1.0)):
        for k in range(6):
            a = 2 * math.pi * k / 6
            c.disc(cx + 0.06 * math.cos(a), cy + 0.06 * math.sin(a), 0.02, rgb("#7a1f2b"))


def p_kente(c, rnd):
    """kente: teal and yellow blocks with black zig-zags and red bars"""
    cols = [rgb("#1fa3a0"), rgb("#f2c12e"), rgb("#1fa3a0"), rgb("#2e8b3e")]
    for k in range(4):
        c.rect(0, k * 0.25, 1, (k + 1) * 0.25, cols[k])
        n = 8
        pts = []
        for i in range(n + 1):
            pts.append((i / n, k * 0.25 + (0.07 if i % 2 else 0.18)))
        c.line(pts, 0.025, INK)
        for i in range(4):
            c.rect(i * 0.25 + 0.02, k * 0.25 + 0.01, i * 0.25 + 0.06, k * 0.25 + 0.05, rgb("#d0312d"))


PATTERNS = [p_wax, p_flower, p_red, p_kente]


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/murals-flowerpot.png")
    atlas = Image.new("RGB", (4 * T, 4 * T), (200, 200, 200))
    for k, f in enumerate(COLUMNS + PATTERNS):
        rnd = random.Random(1000 + k)
        bg = (0, 0, 0)
        c = Canvas(bg)
        f(c, rnd)
        im = c.im
        if k < len(COLUMNS):
            # (a gutter: the painting squeezed in, its edge colours run out to the tile's edge)
            inner = im.resize((W - 2 * GUT, W - 2 * GUT), Image.LANCZOS)
            pad = Image.new("RGB", (W, W))
            pad.paste(inner.resize((W, W), Image.NEAREST), (0, 0))
            pad.paste(inner, (GUT, GUT))
            im = pad
        tile = im.resize((T, T), Image.LANCZOS)
        atlas.paste(tile, ((k % 4) * T, (k // 4) * T))
        print("tile", k, f.__name__)
    out.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(out)
    print("wrote", out)
    # the game's copy: UASTC (the paintings' hard edges), rate-distortion tuned, zstd, mipmapped
    ktx = ROOT / "public/textures/murals-flowerpot.ktx2"
    basisu = ROOT / "pipeline/cache/tools/basis_universal/bin/basisu"
    subprocess.run([str(basisu), "-ktx2", "-uastc", "-uastc_level", "2", "-uastc_rdo_l", "1.0", "-mipmap", "-srgb",
                    "-output_file", str(ktx), str(out)], check=True, capture_output=True)
    print("wrote", ktx, f"({ktx.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
