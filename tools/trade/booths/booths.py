"""The booths, kiosks, container shops and what stands in them, near and middle meshes (docs/worklog/markets-booths.md),
19 Dec 2026. MoCa's two booths are rebuilt from the measures of Kobina's `MTN Kiosk 1m X 1m` and `momo-Kiosk Option 2`
(their shape and parts; no mesh, mark, yellow or word of theirs), the food kiosks after his two pictures.

  uv run --no-project --with numpy --with pillow --with opencv-python-headless --with fonttools --with mapbox-earcut python tools/trade/booths/booths.py
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import BED, CLEAR, GLOW, PLAIN, TEX, B, atlas, brand, face, part, top, under  # noqa: E402
from common import CACHE, check, read, trp1  # noqa: E402
import lettering  # noqa: E402

D = CACHE / 'booths'
PIECES = {}
ALU, DARK, GREY = '#d9dbda', '#23282a', '#8d9092'
KIT1, KIT2 = 'MTN Kiosk 1m X 1m.zip (measures only)', 'momo-Kiosk Option 2.zip (measures only)'
OWN = 'own'


def piece(name, source=OWN, shadow=True, mid=True):
    def d(fn):
        PIECES[name] = (fn, source, shadow, mid)
        return fn
    return d


# ================================================================== parts
def ledge(m, f, x0, x1, y, deep, thick=0.05, colour='#ffffff', paint=1, gloss=110, chart=None):
    """a counter's shelf outside a window, its underside raked back to the wall"""
    g = (m.at(f, 0, y, 0), -f[1], np.cross(f[1], f[2]))
    if chart:
        m.rect(g, -x1, 0, -x0, deep, chart, part(chart, min(x1 - x0, 2.4), min(deep, 0.35)))
    else:
        m.rect(g, -x1, 0, -x0, deep, kind=PLAIN, colour=colour, paint=paint, gloss=gloss)
    k = dict(kind=PLAIN, colour=colour if not chart else '#7d5a36', paint=paint if not chart else 0, gloss=gloss if not chart else 70)
    m.profile(f, x0, x1, [(y - thick * 2.2, 0), (y - thick, deep), (y, deep)], caps='lr', **k)
    for x, s in ((x0, 1), (x1, -1)):                    # the ends' other half, up to the wall
        P = [m.at(f, x, y - thick * 2.2, 0), m.at(f, x, y, deep), m.at(f, x, y, 0)]
        m.fan(P if s > 0 else P[::-1], f[1] * -s, **k)


def hatch(m, f, x0, x1, y, deep, sign=True, chart='steel'):
    """a shutter hinged up as an awning: two struts, its lip with CASH IN, CASH OUT"""
    n = np.cross(f[1], f[2])
    t = math.radians(5)
    g = (m.at(f, 0, y, 0.01), -f[1], n * math.cos(t) + f[2] * math.sin(t))
    if m.lo:
        m.rect(g, -x1, 0, -x0, deep, kind=PLAIN, colour='#d0d0d0', paint=1, z=0.02)
        m.rect((g[0], -g[1], g[2]), x0, 0, x1, deep, kind=PLAIN, colour='#9a9a9a', paint=1)
    else:
        m.slab(g, -x1, 0, -x0, deep, 0, 0.022, chart, part(chart, x1 - x0, deep, 0.35, 1.1), gloss=90)
    e = m.at(f, 0, y + deep * math.sin(t), deep * math.cos(t) + 0.01)
    if sign:
        h = (e, f[1], f[2])
        if not m.lo:
            m.slab(h, x0 + 0.05, -0.15, x1 - 0.05, 0.0, -0.03, 0.0, kind=PLAIN, colour='#e6e6e6', paint=1, gloss=90)
        m.rect(h, x0 + 0.07, -0.142, x1 - 0.07, -0.006, 'cico', paint=3, z=0.004)
    if not m.lo:
        for x in (x0 + 0.03, x1 - 0.03):
            m.bar(m.at(f, x, y - 0.5, 0.01), m.at(f, x, y + deep * 0.6 * math.sin(t), deep * 0.6), 0.009, colour='#c2c6c6')


def shutter(m, f, x0, x1, y0, y1, chart='steel', logo=True, off=0.3, out=0.0):
    """the same hatch let down and locked; `out` how far a window's frame stands it off"""
    f = (f[0] + np.cross(f[1], f[2]) * out, f[1], f[2])
    m.slab(f, x0 - 0.04, y0 - 0.02, x1 + 0.04, y1 + 0.03, 0.02, 0.045, chart, part(chart, x1 - x0 + .08, y1 - y0, off, 0.9), back=not m.lo)
    if logo:
        m.moca(f, (x0 + x1) / 2, y0 + (y1 - y0) * 0.42, (x1 - x0) * 0.155, z=0.051)
    if not m.lo:
        for x in (x0 + 0.1, x1 - 0.1):
            m.slab(f, x - 0.02, y0 - 0.03, x + 0.02, y0 + 0.07, 0.045, 0.053, kind=PLAIN, colour='#6b5a4c', gloss=60)
            m.slab(f, x - 0.02, y0 - 0.055, x + 0.02, y0 - 0.01, 0.045, 0.07, kind=PLAIN, colour='#b08a3c', gloss=150)


def drum(m, f, cx, y, w, h=0.26, z=-0.06, lit=True):
    """the lit sign over a window: a box with a bowed front, the mark and the word glowing at night (`lit`: not once it is shut)"""
    p = [(y, z), (y + 0.035, z + 0.085), (y + h - 0.035, z + 0.085), (y + h, z)]
    m.profile(f, cx - w / 2, cx + w / 2, p, caps='lr', colour='#ffffff', paint=1, gloss=140)
    b = (f[0], -f[1], f[2])
    m.rect(b, -cx - w / 2, y, -cx + w / 2, y + h, z=-z, kind=PLAIN, colour='#b8b8b8', paint=1, gloss=80)
    H = min(0.62 * h, (w - 0.08) / 4.75)
    m.moca(f, cx, y + (h - H) / 2, H, z=z + 0.09, glow=lit)


def solar(m, cx, y, cz, w=0.85, d=0.95, rise=0.14):
    t = math.atan2(rise, d)
    up = np.array((0, math.sin(t), math.cos(t)))
    f = (np.array((cx, y, cz - d / 2 * math.cos(t)), float), np.array((-1., 0, 0)), up)
    m.slab(f, -w / 2, 0, w / 2, d, 0, 0.035, 'solar', (0.005, 0.005, 0.995, 0.995), edge='#c3c7c9', back=False, gloss=120)
    m.rect((f[0], -f[1], up), -w / 2, 0, w / 2, d, kind=PLAIN, colour='#d6d8d6', gloss=40, occ=150)
    return f


def door(m, f, x0, x1, y0, y1, chart='steel', z=0.0, off=0.5):
    if m.lo:
        return m.rect(f, x0, y0, x1, y1, chart, part(chart, x1 - x0, y1 - y0, off, 0), z=z + 0.012)
    wood = chart in ('slats', 'boards')
    m.frame(f, x0, y0, x1, y1, 0.035, z, z + 0.022, inner=False, colour={'slats': '#6e4222', 'boards': '#7c6f5c'}.get(chart, '#cfcfcf'), paint=0 if wood else 1, gloss=40 if wood else 80)
    m.rect(f, x0, y0, x1, y1, chart, part(chart, x1 - x0, y1 - y0, off, 0), z=z + 0.012)
    hx = x0 + 0.07
    hy = y0 + (y1 - y0) * 0.47
    m.slab(f, hx - 0.018, hy - 0.10, hx + 0.018, hy + 0.10, z + 0.012, z + 0.022, kind=PLAIN, colour='#b9bdbd', gloss=170, back=False)
    m.slab(f, hx - 0.01, hy + 0.02, hx + 0.11, hy + 0.038, z + 0.045, z + 0.06, kind=PLAIN, colour='#c9cdcd', gloss=190)


def room(m, x0, z0, x1, z1, y0, y1, chart='ply', walls='zxX', occ=125, floor='#5d5448', lamp=None, fronts=(), ceil=True):
    """the inside: the walls named by where they stand (z the front, Z the back, x, X), floor, ceiling, a lamp"""
    W, H = x1 - x0, y1 - y0
    q = lambda f, a, b, hole=(): m.rect(f, a, y0, b, y1, chart, (0, 0, 1, 1), occ=occ, holes=hole) if isinstance(chart, str) and chart != 'plain' else m.rect(f, a, y0, b, y1, kind=PLAIN, colour='#c9c5b4', gloss=40, occ=occ, holes=hole)
    if 'Z' in walls:
        q(face((0, 0, z1)), -x1, -x0)
    if 'X' in walls:
        q(face((x1, 0, 0), 90), z0, z1)
    if 'x' in walls:
        q(face((x0, 0, 0), 270), -z1, -z0)
    for f, a, b, hole in fronts:
        q(f, a, b, hole)
    if floor:
        m.rect(top((0, y0, 0)), -x1, z0, -x0, z1, kind=PLAIN, colour=floor, gloss=30, occ=max(90, occ - 30))
    if ceil:
        m.rect(under((0, y1, 0)), x0, z0, x1, z1, kind=PLAIN, colour='#b5ae9c', gloss=30, occ=occ)
    if lamp:
        x, z, l = lamp
        m.box((x, y1 - 0.02, z), (l, 0.035, 0.035), skip='Y' if not m.lo else 'YxX', kind=GLOW, colour='#fff3d8', gloss=80)


# ================================================================== MoCa
SMALL = [(0.10, 0), (1.0, 0), (1.08, 0), (1.98, 0), (2.05, 0), (2.22, 0), (2.27, -0.04)]
WAIST = [(0.10, 0), (1.0, 0), (1.08, -0.08), (1.98, -0.08), (2.05, 0), (2.22, 0), (2.27, -0.04)]


@piece('moca-booth-small', KIT1)
def booth_small(m, shut=False):
    h, c = 0.5, 0.06
    e = h - c
    F, R, K, P = face((0, 0, -h)), face((-h, 0, 0), 90), face((0, 0, h), 180), face((h, 0, 0), 270)
    m.box((0, 0.05, 0), (1.06, 0.10, 1.06), skip='y', kind=PLAIN, colour='#33393a', gloss=40)
    win = (-0.38, 1.09, 0.38, 2.12)
    for f, o in ((F, 0.0), (R, 0.75)):
        m.rect(f, -e, 0.10, e, 2.22, 'steel', part('steel', 2 * e, 2.12, o, 0), holes=[win])
        m.profile(f, -e, e, [(2.22, 0), (2.27, -0.04)], colour='#ffffff', paint=1, gloss=90)
    m.profile(K, -e, e, [(0.10, 0), (2.22, 0), (2.27, -0.04)], 'steel', 0.3, True)
    m.profile(P, -e, e, WAIST if not m.lo else [WAIST[0], WAIST[1], WAIST[2], WAIST[3], WAIST[4], WAIST[5]], 'steel', 0.6)
    for f, pf, g, pg, u in ((F, SMALL, R, SMALL, 0.1), (R, SMALL, K, SMALL, 0.3), (K, SMALL, P, WAIST, 0.5), (P, WAIST, F, SMALL, 0.8)):
        if m.lo:
            pf, pg = ([p[0], p[5], p[6]] for p in (pf, pg))
        m.corner(f, e, pf, g, -e, pg, 'steel', u)
    m.fan([m.at(f, x, 2.27, -0.04) for f in (F, R, K, P) for x in (-e, e)], (0, 1, 0), colour='#d8d8d8', paint=1, gloss=70)
    for f in (F, R):
        if not m.lo:
            m.frame(f, *win, 0.028, -0.04, 0.018, colour='#ffffff', paint=1, gloss=120)
            m.grille(f, *win, 11, 15, -0.02, 0.007, hand=(-0.12, 1.09, 0.12, 1.27))
        ledge(m, f, -0.42, 0.42, 1.06, 0.19)
        if shut:
            shutter(m, f, -0.38, 0.38, 1.09, 2.12, off=0.2 if f is F else 0.7)
        else:
            hatch(m, f, -0.42, 0.42, 2.17, 0.88)
        drum(m, f, 0, 2.225, 0.80, lit=not shut)
        m.moca(f, 0, 0.80, 0.135)
        m.rect(f, -0.32, 0.655, 0.32, 0.757, 'mcash', paint=2, z=0.005)
    m.rect(F, -0.33, 0.42, 0.33, 0.625, 'agent', paint=2, z=0.005)
    m.rect(R, -0.36, 0.42, 0.36, 0.57, 'cico', paint=3, z=0.005)
    if not m.lo:
        for f in (F, R):
            m.rect(f, -0.16 - 0.21, 0.13, -0.16, 0.40, 'notice2' if f is F else 'notice1', z=0.003)
    m.rect(P, -0.23, 0.30, 0.23, 0.93, 'rates', paint=2, z=0.006)
    m.moca(P, 0, 1.42, 0.15, z=-0.074)
    door(m, K, -0.31, 0.31, 0.16, 2.06)
    if not m.lo or not shut:
        room(m, -0.46, -0.46, 0.41, 0.46, 0.12, 2.2, walls='ZX', occ=120, lamp=(0, 0.1, 0.5),
             fronts=() if m.lo else [(face((0, 0, -0.46), 180), -0.46, 0.41, [(-0.38, 1.09, 0.38, 2.12)]), (face((-0.46, 0, 0), 270), -0.46, 0.46, [(-0.38, 1.09, 0.38, 2.12)])])
        m.rect(top((0, 1.06, 0)), -0.41, -0.46, 0.46, -0.16, 'till', (0, 0, 1, 1), occ=190)
        if not m.lo:
            m.rect(face((0, 0, -0.16), 180), -0.46, 1.03, 0.41, 1.06, kind=PLAIN, colour='#7a5a3a', occ=140)
            m.rect(face((0, 0, 0.455)), -0.30, 1.35, -0.09, 1.65, 'notice1', occ=150)
            m.rect(face((0, 0, 0.455)), 0.0, 1.25, 0.34, 1.715, 'rates', paint=2, occ=150)
            m.slab(face((0, 0, 0.455)), -0.40, 1.80, 0.36, 1.82, 0, 0.16, kind=PLAIN, colour='#8a6a44', occ=140)
            m.rect(face((0, 0, 0.33)), -0.38, 1.82, 0.34, 2.02, 'cartons', (0, 0, 0.75, 0.5), occ=150)
    f = solar(m, 0.05, 2.36, 0.12, 0.84, 0.72, 0.12)
    if not m.lo:
        for x, z, y in ((-0.3, -0.18, 2.37), (0.4, -0.18, 2.37), (-0.3, 0.38, 2.47), (0.4, 0.38, 2.47)):
            m.bar((x, 2.26, z), (x, y, z), 0.011)


@piece('moca-booth-small-shut', KIT1)
def booth_small_shut(m):
    booth_small(m, True)


@piece('moca-booth-large', KIT2)
def booth_large(m, shut=False):
    hx, hz, c = 1.075, 0.70, 0.11
    ex, ez = hx - c, hz - c
    F, R, K, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((0, 0, hz), 180), face((hx, 0, 0), 270)
    prof = [(0.14, -0.07), (0.22, 0), (2.09, 0), (2.21, -0.10)]
    body = prof[1:3]
    m.box((0, 0.11 if m.lo else 0.07, 0), (2 * hx - 0.16, 0.22 if m.lo else 0.14, 2 * hz - 0.16), skip='y', kind=PLAIN, colour='#2f3536', gloss=40)
    wins = {0: (-0.60, 1.12, 0.60, 1.98), 1: (-0.415, 1.12, 0.415, 1.98)}
    for i, (f, e, o) in enumerate(((F, ex, 0), (R, ez, 0.4), (K, ex, 0), (P, ez, 0.2))):
        m.rect(f, -e, 0.22, e, 2.09, 'steel', part('steel', 2 * e, 1.9, o, 0, i == 2), holes=[wins[i]] if i in wins else ())
        m.profile(f, -e, e, prof[2:], colour='#f4f4f4', paint=1, gloss=90)
        if not m.lo:
            m.profile(f, -e, e, prof[:2], colour='#c0c0c0', paint=1, gloss=60)
    for f, e, g, b, u in ((F, ex, R, ez, 0.1), (R, ez, K, ex, 0.3), (K, ex, P, ez, 0.5), (P, ez, F, ex, 0.8)):
        m.corner(f, e, prof if not m.lo else prof[1:], g, -b, prof if not m.lo else prof[1:], 'steel', u)
    m.fan([m.at(f, x, 2.21, -0.10) for f, e in ((F, ex), (R, ez), (K, ex), (P, ez)) for x in (-e, e)], (0, 1, 0), colour='#d8d8d8', paint=1, gloss=70)
    for i, f in ((0, F), (1, R)):
        w = wins[i]
        if not m.lo:
            m.frame(f, *w, 0.075, 0, 0.03, colour='#f2f2f2', paint=1, gloss=100)
            if not shut:                                 # (the shutter lies over it)
                m.frame(f, *w, 0.028, -0.05, 0.045, colour='#ffffff', paint=2, gloss=130)
            m.grille(f, *w, 15 if i == 0 else 11, 11, -0.02, 0.007, hand=((-0.14, 1.12, 0.14, 1.30) if i == 0 else (-0.11, 1.12, 0.11, 1.30)))
            V = (-0.69, 0.27, 0.69, 0.43) if i == 0 else (-0.42, 0.27, 0.42, 0.43)
            m.frame(f, *V, 0.03, 0, 0.022, colour='#f2f2f2', paint=1, gloss=90)
            m.rect(f, *V, z=0.002, kind=PLAIN, colour='#1c2224', gloss=20, occ=140)
            for k in range(4):
                y = V[1] + 0.02 + k * 0.038
                m.flat([m.at(f, V[0], y, 0.018), m.at(f, V[2], y, 0.018), m.at(f, V[2], y + 0.026, 0.003), m.at(f, V[0], y + 0.026, 0.003)], kind=PLAIN, colour='#e0e0e0', paint=1, gloss=80)
        elif not shut:
            m.rect(f, w[0] - .07, w[1] - .07, w[2] + .07, w[3] + .07, z=0.02, kind=PLAIN, colour='#ffffff', paint=2, holes=[w])
        ledge(m, f, w[0] - 0.03, w[2] + 0.03, 1.09, 0.20)
        if shut:
            shutter(m, f, w[0], w[2], w[1], w[3], off=0.1 + 0.3 * i, out=0.03)
        else:
            hatch(m, f, w[0] - 0.02, w[2] + 0.02, 2.02, 0.80)
    drum(m, F, 0, 2.17, 1.15, 0.29, -0.09, not shut)
    if not m.lo:
        m.slab(F, -0.48, 2.475, 0.48, 2.545, -0.16, -0.12, kind=PLAIN, colour='#17191a', gloss=90)
    else:
        m.rect(face((0, 0, -hz + 0.13), 180), -0.48, 2.475, 0.48, 2.545, kind=PLAIN, colour='#17191a', gloss=90)
    # the ticker's words, lit by themselves at night (the game's lit kind takes no texture)
    for text, x in () if shut else (('OPEN', -0.335), ('CASH IN CASH OUT', 0.115)):
        s, w = lettering.word(text, 'BebasNeue-Regular.ttf', 0.05, 0.09)
        h = 0.042
        if m.lo:
            m.rect(F, x - w * h / 2, 2.495, x + w * h / 2, 2.527, z=-0.116, kind=GLOW, colour='#8c2414', gloss=60)
        else:
            m.shapes(F, s, x - w * h / 2, 2.489, h, z=-0.116, kind=GLOW, colour='#ff3b22', gloss=60)
    m.moca(F, 0, 0.765, 0.185, mark=True)
    m.rect(F, -0.44, 0.585, 0.44, 0.725, 'mcash', paint=2, z=0.005)
    m.moca(R, 0, 0.81, 0.15)
    m.rect(R, -0.42, 0.60, 0.42, 0.77, 'cico', paint=3, z=0.005)
    if not m.lo:
        m.rect(F, -0.90, 0.48, -0.72, 0.735, 'notice2', z=0.004)
        m.rect(F, 0.64, 0.52, 0.93, 0.612, 'agent', paint=2, z=0.004)
    m.moca(K, 0, 1.38, 0.30)
    m.rect(K, -0.60, 1.07, 0.60, 1.26, 'mcash', paint=2, z=0.005)
    m.rect(K, -0.75, 0.42, 0.75, 0.73, 'cico', paint=3, z=0.005)
    if not m.lo:
        m.rect(K, 0.70, 0.80, 0.91, 1.10, 'notice1', z=0.004)
    door(m, P, -0.40, 0.42, 0.24, 2.0, off=0.6)
    if not (m.lo and shut):
        room(m, -1.0, -0.63, 1.0, 0.63, 0.22, 2.08, walls='ZX', occ=125, lamp=(0, 0.1, 0.9),
             fronts=() if m.lo else [(face((0, 0, -0.64), 180), -1.0, 1.0, [(-0.6, 1.12, 0.6, 1.98)]), (face((-1.01, 0, 0), 270), -0.63, 0.63, [(-0.415, 1.12, 0.415, 1.98)])])
        m.rect(top((0, 1.08, 0)), -1.0, -0.63, 1.0, -0.28, 'plank', occ=180)
        if not m.lo:
            m.rect(face((0, 0, -0.28), 180), -1.0, 1.04, 1.0, 1.08, kind=PLAIN, colour='#6f5a40', occ=140)
            m.rect(top((0, 1.084, 0)), -0.22, -0.62, 0.24, -0.29, 'till', occ=200)
            B_ = face((0, 0, 0.625))
            m.rect(B_, -0.55, 1.25, -0.09, 1.88, 'rates', paint=2, occ=150)
            m.rect(B_, 0.05, 1.45, 0.26, 1.75, 'notice1', occ=150)
            m.rect(B_, 0.30, 1.45, 0.51, 1.75, 'notice2', occ=150)
            m.slab(B_, -0.75, 1.10, 0.75, 1.12, 0, 0.2, kind=PLAIN, colour='#8a6a44', occ=130)
    f = solar(m, 0.25, 2.34, 0.18, 0.95, 0.80, 0.14)
    if not m.lo:
        for x, z, y in ((-0.15, -0.14, 2.35), (0.65, -0.14, 2.35), (-0.15, 0.48, 2.45), (0.65, 0.48, 2.45)):
            m.bar((x, 2.20, z), (x, y, z), 0.011)


@piece('moca-booth-large-shut', KIT2)
def booth_large_shut(m):
    booth_large(m, True)


@piece('moca-counter')
def counter(m):
    """the box counter: 0.6 x 0.5 x 0.95, its agent behind it on a chair"""
    w, d, H = 0.30, 0.25, 0.92
    F, R, K, P = face((0, 0, -d)), face((-w, 0, 0), 90), face((0, 0, d), 180), face((w, 0, 0), 270)
    m.rect(F, -w, 0.03, w, H, 'steel', part('steel', 0.6, 0.9, 0.95, 0))
    m.rect(R, -d, 0.03, d, H, 'steel', part('steel', 0.5, 0.9, 0.1, 0))
    m.rect(P, -d, 0.03, d, H, 'steel', part('steel', 0.5, 0.9, 1.1, 0, True))
    m.rect(K, -w, 0.03, w, H, 'steel', part('steel', 0.6, 0.9, 0.4, 0), holes=[] if m.lo else [(-0.25, 0.10, 0.25, 0.80)])
    if not m.lo:
        room(m, -0.25, -0.22, 0.25, 0.24, 0.10, 0.80, 'plain', 'xX', 100, '#3a3d3c', fronts=[(face((0, 0, -0.22), 180), -0.25, 0.25, ())])
        m.slab(face((0, 0, 0.22), 180), -0.25, 0.44, 0.25, 0.46, -0.40, 0, kind=PLAIN, colour='#9a9a98', occ=150, back=False)
        for x in (-0.26, 0.26):
            for z in (-0.21, 0.21):
                m.box((x, 0.015, z), (0.05, 0.03, 0.05), skip='yY', kind=PLAIN, colour='#222526')
    m.box((0, H + 0.015, 0), (0.68, 0.03, 0.56), skip='y' if m.lo else '', kind=PLAIN, colour='#ffffff', paint=2, gloss=120)
    m.rect(top((0, H + 0.032, 0)), -0.31, -0.25, 0.09, 0.05, 'till')
    if not m.lo:
        # a cash box, and the fraud notice in a stand
        m.box((0.16 + 0.0, H + 0.065, 0.13), (0.22, 0.07, 0.16), kind=PLAIN, colour='#2b3a44', gloss=90, skip='y')
        f = (np.array((-0.20, H + 0.03, -0.10)), np.array((-1., 0, 0)), np.array((0, math.cos(0.25), math.sin(0.25))))
        m.slab(f, -0.085, 0, 0.085, 0.235, -0.004, 0, 'notice2', (0, 0, 1, 1), edge='#dfe5e6')
    m.moca(F, 0, 0.71, 0.105)
    m.rect(F, -0.25, 0.585, 0.25, 0.665, 'mcash', paint=2, z=0.004)
    m.rect(F, -0.27, 0.36, 0.27, 0.53, 'agent', paint=2, z=0.004)
    m.rect(F, -0.27, 0.20, 0.27, 0.31, 'cico', paint=3, z=0.004)
    for f in (R, P):
        m.moca(f, 0, 0.46, 0.10, stacked=True, z=0.005)


@piece('moca-board')
def sandwich(m):
    """the rates board on two legs, set on the footway"""
    t = math.radians(12)
    for s, ch, pt in ((1, 'rates', 2), (-1, 'rates', 2)):
        f = (np.array((0, 0.02, -0.17 * s)), np.array((-1. * s, 0, 0)), np.array((0, math.cos(t), math.sin(t) * s)))
        m.slab(f, -0.25, 0.10, 0.25, 0.81, -0.018, 0, kind=PLAIN, colour='#e8e8e8', paint=1, gloss=80)
        m.rect(f, -0.23, 0.145, 0.23, 0.775, ch, paint=pt, z=0.003)
        if not m.lo:
            for x in (-0.24, 0.20):
                m.slab(f, x, 0, x + 0.04, 0.10, -0.018, 0, kind=PLAIN, colour='#d0d0d0', paint=1)


@piece('moca-print', shadow=False)
def umbrella_print(m):
    """MoCa on the umbrella's canopy (the family `umbrella`'s, at its own place): the word on four panels, laid on its mesh"""
    P, N, T, A, I = read(CACHE / 'umbrella' / ('umbrella_mid.bin' if m.lo else 'umbrella_near.bin'))
    J = I[A[I][:, 1].reshape(-1) == 3].reshape(-1, 3)
    tri, own = P[J].astype(float), A[J[:, 0], 7]
    a, e1, e2 = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]

    def drop(x, z):
        """the canopy's height over a point, and its normal there"""
        det = e1[:, 0] * e2[:, 2] - e1[:, 2] * e2[:, 0]
        ok = np.abs(det) > 1e-9
        det = np.where(ok, det, 1)
        u = ((x - a[:, 0]) * e2[:, 2] - (z - a[:, 2]) * e2[:, 0]) / det
        v = (e1[:, 0] * (z - a[:, 2]) - e1[:, 2] * (x - a[:, 0])) / det
        hit = ok & (u > -1e-4) & (v > -1e-4) & (u + v < 1.0001)
        y = np.where(hit, a[:, 1] + u * e1[:, 1] + v * e2[:, 1], -1e9)
        k = int(np.argmax(y))
        n = np.cross(e1[k], e2[k])
        n /= np.linalg.norm(n)
        return y[k], n * (1 if n[1] > 0 else -1), own[k]
    n0 = read(CACHE / 'umbrella/umbrella_near.bin')      # (where the panels' middles lie: the near mesh tells)
    nr = n0[0][n0[3][:, 1] == 3]
    far = nr[np.hypot(nr[:, 0], nr[:, 2]) > 1.1]
    ang = np.degrees(np.arctan2(far[:, 2], far[:, 0])) % 45
    off = float(np.median(ang))
    word, wide = brand.word(6 if m.lo else 14)
    cow = brand.cowrie(5 if m.lo else 9, 0)
    H, r0 = 0.105, 0.80
    for q in range(8):
        t = math.radians(off + 45 * q)
        out, right = np.array((math.cos(t), math.sin(t))), np.array((math.sin(t), -math.cos(t)))
        if drop(out[0] * 0.8, out[1] * 0.8)[2] != 1:
            continue                                     # (every other panel, the dark ones, as printed umbrellas have it)
        # (read from outside, its foot to the hem)
        for sh, x0, y0, h, paint in ((word, -wide * H / 2, r0, H, 2), (cow, 0, r0 - 0.24, 0.17, 3)):
            V, F = brand.triangles(sh)
            pos, nrm = [], []
            for a0, b0 in V:
                s = (x0 + a0 * h, y0 - b0 * h)
                x, z = right * s[0] + out * s[1]
                y, n, _ = drop(x, z)
                pos.append((x, y + 0.004, z))
                nrm.append(n)
            pos, nrm = np.array(pos), np.array(nrm)
            fn = np.cross(pos[F[:, 1]] - pos[F[:, 0]], pos[F[:, 2]] - pos[F[:, 0]])
            F = np.where((fn[:, 1] < 0)[:, None], F[:, ::-1], F)
            m.add(pos, nrm, None, F.reshape(-1), kind=PLAIN, colour='#ffffff', paint=paint, gloss=40)


# ================================================================== food kiosks
@piece('food-kiosk-metal', 'images (1).jpeg (look)')
def kiosk_metal(m, shut=False):
    """the orange one: strips of pressed steel, a louvred corner, sliding glass with a half-moon hole, a tall sign board"""
    hx, hz, y0, yl, y1, y2 = 1.2, 0.95, 0.08, 1.05, 1.98, 2.10
    F, R, K, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((0, 0, hz), 180), face((hx, 0, 0), 270)
    m.box((0, y0 / 2, 0), (2 * hx - 0.1, y0, 2 * hz - 0.1), skip='yY', kind=PLAIN, colour='#2a2726', gloss=40)
    # front: the customer's left is +X, where the louvres are
    gx0, gx1 = -hx + 0.40, hx - 0.08                 # the glass, in the face's own x (its right is -X)
    lou = (-hx + 0.07, 1.10, -hx + 0.33, 1.92)
    m.rect(F, -hx, y0, hx, yl, 'clad', part('clad', 2.4, yl - y0, 0, 0))
    m.rect(F, -hx, yl, hx, y2, 'steel', (0, 0.1, 1, 0.52), holes=[(gx0, yl, gx1, y1)] + ([] if m.lo else [lou]))
    sw = (-0.5, yl, 0.35, y1)                        # the window in its left side (+X)
    m.rect(P, -hz, y0, hz, yl, 'clad', part('clad', 1.9, yl - y0, 0.4, 0))
    m.rect(P, -hz, yl, hz, y2, 'steel', (0.1, 0.1, 1, 0.52), holes=[sw])
    m.rect(R, -hz, y0, hz, y2, 'clad', (0.05, 0, 0.84, 1))
    m.rect(K, -hx, y0, hx, y2, 'clad', (1, 0, 0, 1))
    if not m.lo:
        # (wider than its hole, or the room shows past its edge from the side)
        m.rect(F, lou[0] - 0.05, lou[1] - 0.04, lou[2] + 0.09, lou[3] + 0.04, z=-0.045, kind=PLAIN, colour='#31160c', gloss=20, occ=90)
        n = 11
        for i in range(n):
            a = lou[1] + (lou[3] - lou[1]) * i / n
            m.flat([m.at(F, lou[0], a, 0.012), m.at(F, lou[2], a, 0.012), m.at(F, lou[2], a + 0.062, -0.028), m.at(F, lou[0], a + 0.062, -0.028)], kind=PLAIN, colour='#eeeeee', paint=1, gloss=80)
        m.frame(F, *lou, 0.02, 0, 0.012, inner=False, colour='#e0e0e0', paint=1, gloss=80)
    # the glass in white aluminium: two panes, the half moon in the first, a runner between
    mx = (gx0 + gx1) / 2
    if shut:
        m.slab(F, gx0 - 0.03, yl + 0.01, mx - 0.005, y1 + 0.03, 0.0, 0.03, 'steel', (0.0, 0.1, 0.5, 0.52), back=False)
        m.slab(F, mx + 0.005, yl + 0.01, gx1 + 0.03, y1 + 0.03, 0.0, 0.03, 'steel', (0.5, 0.1, 1.0, 0.52), back=False)
        m.slab(P, sw[0] - 0.02, yl + 0.01, sw[2] + 0.02, y1 + 0.03, 0.0, 0.03, 'steel', (0.2, 0.1, 0.75, 0.52), back=False)
        if not m.lo:
            for f, x in ((F, mx), (P, (sw[0] + sw[2]) / 2)):
                m.slab(f, x - 0.09, 1.45, x + 0.09, 1.49, 0.03, 0.045, kind=PLAIN, colour='#5c4a40', gloss=60, back=False)
                m.slab(f, x - 0.025, 1.39, x + 0.025, 1.45, 0.03, 0.06, kind=PLAIN, colour='#b08a3c', gloss=150, back=False)
    else:
        al = dict(colour=ALU, gloss=150)
        if not m.lo:
            m.frame(F, gx0 + 0.03, yl + 0.03, gx1 - 0.03, y1 - 0.03, 0.03, -0.05, 0.01, **al)
            m.slab(F, mx - 0.018, yl + 0.03, mx + 0.018, y1 - 0.03, -0.03, 0.0, kind=PLAIN, back=False, **al)
            m.frame(P, sw[0] + 0.03, yl + 0.03, sw[2] - 0.03, y1 - 0.03, 0.03, -0.05, 0.01, **al)
        else:
            for a, b, c, d in ((gx0, yl, gx1, yl + .03), (gx0, y1 - .03, gx1, y1), (mx - .02, yl, mx + .02, y1)):
                m.rect(F, a, b, c, d, z=0.004, kind=PLAIN, **al)
        gl = dict(kind=CLEAR, colour='#cfe0dd', gloss=235)
        for a, b in ((gx0 + 0.03, mx - 0.018), (mx + 0.018, gx1 - 0.03)):
            c, r = (a + b) / 2, 0.20
            if m.lo:
                m.rect(F, a, yl + 0.03, b, y1 - 0.03, z=-0.015, **gl)
            else:
                arc = [(c + r * math.cos(t), yl + 0.03 + 0.17 * math.sin(t)) for t in np.linspace(math.pi, 0, 9)]
                ring = [(a, yl + 0.03)] + arc + [(b, yl + 0.03), (b, y1 - 0.03), (a, y1 - 0.03)]
                V, T = brand.triangles([(ring, [])])
                m.put(F, V, None, T.reshape(-1), z=-0.015, **gl)
        m.rect(P, sw[0] + 0.03, yl + 0.03, sw[2] - 0.03, y1 - 0.03, z=-0.015, **gl)
    ledge(m, F, -hx - 0.02, hx + 0.02, yl, 0.27, 0.045, '#d8d8d8', 1, 70)
    ledge(m, P, -hz, hz, yl, 0.22, 0.045, '#d8d8d8', 1, 70)
    for x, i in ((-0.52, 1), (0.42, 0)):
        m.dish(F, x, 0.56, 0.46, i)
    m.dish(P, 0.0, 0.56, 0.44, 2)
    # the sign board: proud of the wall, taller than the roof, clad at its ends
    b0, b1, bz = 1.93, 2.76, 0.17
    m.slab(F, -hx - 0.06, b0, hx + 0.06, b1, 0.0, bz, 'clad', (0, 0.0, 1, 0.55), edge=None, gloss=80)
    m.rect(F, -hx + 0.02, b0 + 0.03, hx - 0.02, b0 + 0.20, 'phone', z=bz + 0.006)
    m.dish(F, -hx + 0.28, b1 - 0.30, 0.44, 3, 0.014 + bz)
    if not m.lo:
        for x in (-hx + 0.3, 0, hx - 0.3):
            m.bar((x, 2.15, -hz + 0.9), (x, b1 - 0.1, -hz + 0.02), 0.014, colour='#5f5a55')
    m.sheetroof(-hx - 0.06, -hz, hx + 0.06, hz + 0.12, y2 + 0.12, y2 + 0.01)
    for s, f in ((1, P), (-1, R)):
        # (the gap between the wall's top and the sloping roof)
        q = [m.at(f, -hz if s < 0 else hz, y2, 0), m.at(f, hz if s < 0 else -hz, y2, 0), m.at(f, hz if s < 0 else -hz, y2 + (0.01 if s < 0 else 0.01), 0), m.at(f, -hz if s < 0 else hz, y2 + 0.12, 0)]
        q = q if s < 0 else [q[1], q[0], q[3], q[2]]
        m.flat(q, kind=PLAIN, colour='#cfcfcf', paint=1, gloss=60)
    door(m, K, -0.95, -0.20, 0.12, 2.0, 'steel')
    if not shut:
        room(m, -hx + 0.04, -hz + 0.06, hx - 0.04, hz - 0.04, 0.12, 2.06, walls='Zx', occ=135, lamp=(0, 0.1, 1.1),
             fronts=() if m.lo else [(face((hx - 0.04, 0, 0), 90), -hz + .06, hz - .04, [(-0.35, yl, 0.5, y1)])])
        m.rect(top((0, yl - 0.02, 0)), -hx + 0.04, -hz + 0.02, hx - 0.04, -hz + 0.44, 'planks', occ=190)
        if not m.lo:
            m.rect(face((0, 0, -hz + 0.44), 180), -hx + 0.04, yl - 0.06, hx - 0.04, yl - 0.02, kind=PLAIN, colour='#7a5230', occ=140)
            m.slab(face((0, 0, hz - 0.045)), -1.0, 1.30, 0.2, 1.32, 0, 0.24, kind=PLAIN, colour='#8a6a44', occ=140)
            m.rect(face((0, 0, hz - 0.20)), -0.98, 1.32, 0.18, 1.72, 'cartons', occ=150)
            m.rect(face((0, 0, hz - 0.045)), 0.35, 1.35, 1.05, 1.62, 'menu', occ=170)


@piece('food-kiosk-metal-shut', 'images (1).jpeg (look)')
def kiosk_metal_shut(m):
    kiosk_metal(m, True)


def kioskname(name, line1, line2, width, font='ArchivoBlack-Regular.ttf', font2='Bangers-Regular.ttf', h=0.30, deep=0.035):
    """raised letters on a kiosk's sign: x across the board, its foot on y 0, its face at z 0 (the recipe sets it on)"""
    @piece(name, 'own (Archivo Black, Bangers, OFL)', shadow=False)
    def made(m):
        f = face((0, 0, 0))
        tol = 0.045 if m.lo else 0.028                   # (at 0.09 the middle form's R and S fell to pieces)
        s, w = lettering.word(line1, font, tol, 0.02)
        k = min(h if not line2 else h * 0.8, width / w)
        y = 0.0
        if line2:
            # (the second line leans and wears the other colour: a sign writer's habit in his picture)
            s2, w2 = lettering.word(line2, font2, tol, 0.04)
            k2 = h * 0.78
            t = math.radians(4)
            g = (f[0], f[1] * math.cos(t) + f[2] * math.sin(t), f[2] * math.cos(t) - f[1] * math.sin(t))
            m.shapes(g, s2, width / 2 - w2 * k2, 0.032 if 'F' in line2 else 0, k2, z=deep, deep=0 if m.lo else deep, side=('#e8e8e8', 2), kind=PLAIN, colour='#ffffff', paint=3, gloss=120)
            y = k2 + 0.065
        m.shapes(f, s, (-width / 2 if line2 else -w * k / 2), y, k, z=deep, deep=0 if m.lo else deep, side=('#b5b5b5' if line2 else '#8f8f8f', 3 if line2 else 2), kind=PLAIN, colour='#ffffff', paint=2, gloss=130)
    return made


for nm, a, b in (('abena', "MAA ABENA'S", 'Kitchen'), ('nhyira', 'NHYIRA', 'Kitchen'), ('adepa', 'ADEPA', 'Fast Food')):
    kioskname(f'name-{nm}', a, b, 1.68)
for nm, a in (('gracious', 'GRACIOUS KITCHEN'), ('faithful', 'FAITHFUL KITCHEN'), ('mercy', "MERCY'S KITCHEN")):
    kioskname(f'name-{nm}', a, None, 2.42, font='Anton-Regular.ttf', h=0.30)


@piece('food-kiosk-timber', 'images.jpeg (look)')
def kiosk_timber(m, shut=False):
    """the slatted one: varnished boards on a steel frame, a wide counter, a boxed header with raised letters"""
    hx, hz, yb, y1, yh = 1.3, 0.85, 1.02, 1.95, 2.45
    F, R, K, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((0, 0, hz), 180), face((hx, 0, 0), 270)
    m.box((0, 0.06, 0), (2 * hx - 0.06, 0.12, 2 * hz - 0.06), skip='yY', kind=PLAIN, colour='#26302b', gloss=60)
    m.rect(F, -hx, 0.10, hx, yb, 'slats', (0, 1 - (yb - 0.10) / 2.5, 1, 1))
    for f, s, o in ((R, 1, 0.1), (P, -1, 0.9)):
        U = atlas.uv('slats', part('slats', 1.7, 2.4, o, 0, s < 0))
        V = lambda h: U[3] + (U[1] - U[3]) * (h - 0.10) / 2.4
        a, b = (yh, yh - 0.12) if s > 0 else (yh - 0.12, yh)
        m.flat([m.at(f, -hz, 0.10), m.at(f, hz, 0.10), m.at(f, hz, b), m.at(f, -hz, a)], [(U[0], V(0.10)), (U[2], V(0.10)), (U[2], V(b)), (U[0], V(a))], layer=1, kind=TEX)
    m.rect(K, -hx, 0.10, hx, yh - 0.12, 'slats', part('slats', 2.6, 2.2, 0, 0, True))
    if not m.lo:
        for x in (-hx + 0.024, hx - 0.024):               # the frame's posts, dark steel, 6 mm proud of the boards
            m.box((x, (yb + y1) / 2, -hz + 0.024), (0.06, y1 - yb, 0.06), skip='yY', kind=PLAIN, colour='#1f2a26', gloss=110)
    # the counter: a thick board right across, on three brackets
    g = top((0, yb + 0.045, 0))
    m.rect(g, -hx - 0.03, -hz - 0.24, hx + 0.03, -hz, 'planks', (0, 0.37, 1, 0.77))
    if not shut:                                        # (inside it stops at the walls)
        m.rect(g, -hx + 0.03, -hz, hx - 0.03, -hz + 0.22, 'planks', (0.02, 0, 0.98, 0.37))
    m.slab(F, -hx - 0.03, yb, hx + 0.03, yb + 0.045, 0, 0.24, kind=PLAIN, colour='#b07c4c', gloss=110, back=False, skip='t')
    if not m.lo:
        m.rect(face((0, 0, -hz + 0.22), 180), -hx + 0.03, yb, hx - 0.03, yb + 0.045, kind=PLAIN, colour='#8d6238', gloss=70, occ=150)
        for x in (-0.95, 0, 0.95):
            for s in (-1, 1):
                P3 = [m.at(F, x + s * 0.025, yb - 0.13, 0), m.at(F, x + s * 0.025, yb, 0.17), m.at(F, x + s * 0.025, yb, 0)]
                m.fan(P3 if s < 0 else P3[::-1], F[1] * s, colour='#8d5c30', gloss=80)
            m.flat([m.at(F, x - 0.025, yb - 0.13, 0), m.at(F, x + 0.025, yb - 0.13, 0), m.at(F, x + 0.025, yb, 0.17), m.at(F, x - 0.025, yb, 0.17)], kind=PLAIN, colour='#9a683a', gloss=80)
    for x, i in ((-0.30, 3), (0.0, 0), (0.30, 1)):
        m.dish(F, x, 0.60 + (0.02 if i == 0 else 0), 0.36, i, 0.020 if i == 0 else 0.012)
    # the header: a box of slats standing out over the counter, capped by a board that slopes back
    zf = 0.16
    H = (F[0], F[1], F[2])
    m.slab(H, -hx - 0.04, y1, hx + 0.04, yh, -0.10, zf, 'slats', (0, 0.36, 1, 0.56), edge='#8d5c30', back=not m.lo, skip='lrt', gloss=90)
    for f, a, b in ((face((-hx - 0.04, 0, 0), 90), -hz - zf, -hz + 0.10), (face((hx + 0.04, 0, 0), 270), hz - 0.10, hz + zf)):
        m.rect(f, a, y1, b, yh, 'slats', (0.30, 0.36, 0.40, 0.56))
    zc, d = -hz - zf / 2 + 0.06, zf / 2 + 0.15
    m.box((0, yh + 0.02, zc), (2 * hx + 0.16, 0.045, 2 * d), skip='Y', kind=PLAIN, colour='#b07c4c', gloss=100)
    m.rect(top((0, yh + 0.0425, 0)), -hx - 0.08, zc - d, hx + 0.08, zc + d, 'planks', (1, 0, 0, 0.77))
    m.sheetroof(-hx - 0.05, -hz + 0.09, hx + 0.05, hz + 0.14, yh + 0.02, yh - 0.13)
    door(m, K, -0.95, -0.15, 0.14, 2.02, 'slats', off=1.2)
    if shut:
        m.slab(F, -hx + 0.06, yb + 0.05, 0, y1 - 0.01, 0, 0.03, 'slats', (0, 0.56, 0.5, 0.92), edge='#8d5c30', back=False)
        m.slab(F, 0.004, yb + 0.05, hx - 0.06, y1 - 0.01, 0, 0.03, 'slats', (0.5, 0.52, 1, 0.88), edge='#8d5c30', back=False)
        if not m.lo:
            m.slab(F, -0.10, 1.44, 0.10, 1.48, 0.03, 0.042, kind=PLAIN, colour='#5c4a40', gloss=60, back=False)
            m.slab(F, -0.025, 1.38, 0.025, 1.44, 0.03, 0.06, kind=PLAIN, colour='#b08a3c', gloss=150, back=False)
    else:
        room(m, -hx + 0.03, -hz + 0.02, hx - 0.03, hz - 0.03, 0.14, y1 + 0.30, walls='ZxX', occ=150, floor='#6f6150', lamp=(0, 0.0, 1.0))
        if not m.lo:
            m.rect(face((0, 0, -hz + 0.02), 180), -hx + 0.03, 0.14, hx - 0.03, yb, 'ply', (0, 0, 1, 0.7), occ=110)
            m.slab(face((0, 0, hz - 0.035)), -hx + 0.05, 1.12, hx - 0.05, 1.15, 0, 0.30, kind=PLAIN, colour='#a97c48', gloss=70, occ=150)
            for x in (-0.8, 0.75):                         # the sockets in his picture
                m.slab(face((0, 0, hz - 0.035)), x, 1.36, x + 0.14, 1.44, 0, 0.012, kind=PLAIN, colour='#efeee8', gloss=120, occ=190, back=False)


@piece('food-kiosk-timber-shut', 'images.jpeg (look)')
def kiosk_timber_shut(m):
    kiosk_timber(m, True)


@piece('food-trays')
def trays(m):
    """what is ready behind the glass: steel trays of fried rice, jollof, chicken and fish, 1.16 x 0.34"""
    w, d = 0.285, 0.32
    for i, (c, y) in enumerate((('friedrice', 0.062), ('chicken', 0.075), ('jollof', 0.060), ('fish', 0.066))):
        x = -0.435 + i * 0.29
        st = dict(kind=PLAIN, colour='#c3c8c9', gloss=175)
        for f, a, b in ((face((0, 0, -d / 2)), -x - w / 2, -x + w / 2), (face((0, 0, d / 2), 180), x - w / 2, x + w / 2)):
            m.rect(f, a, 0, b, 0.09, 'alu', (0.25 * i, 0, 0.25 * i + 0.18, 0.5))
        m.box((x, 0.045, 0), (w, 0.09, d), skip='yYzZ', **st)
        if not m.lo:
            f = top((x, 0.09, 0))
            m.frame(f, -w / 2 + 0.012, -d / 2 + 0.012, w / 2 - 0.012, d / 2 - 0.012, 0.012, -0.004, 0.002, **st)
        m.bed(x - w / 2 + 0.012, -d / 2 + 0.012, x + w / 2 - 0.012, d / 2 - 0.012, y if not m.lo else 0.085, c, p=(0, 0, 0.87, 0.99))


@piece('food-joint', 'food-joint pictures linked in the research (look)')
def joint(m):
    """a fast food joint: a steel frame under zinc, a printed vinyl round the counter, a glass case on it, the cook behind"""
    hx, hz, yc, yg = 0.95, 0.60, 0.86, 1.36
    F, R, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((hx, 0, 0), 270)
    st = dict(kind=PLAIN, colour='#ffffff', paint=1, gloss=90)
    for x in (-hx, hx):
        for z, h in ((-hz, 2.20), (hz + 0.45, 2.05)):
            m.box((x * 0.98, h / 2, z * 0.97), (0.045, h, 0.045), skip='yY', **st)
    m.sheetroof(-hx - 0.18, -hz - 0.35, hx + 0.18, hz + 0.65, 2.28, 2.07, (0, 0, 0.9, 1))
    m.slab(face((0, 0, -hz - 0.30)), -hx - 0.14, 2.06, hx + 0.14, 2.27, -0.02, 0, 'steel', (0, 0.4, 1, 0.5), back=not m.lo)
    if not m.lo:
        for x in (-hx, hx):
            m.bar((x, 2.06, -hz), (x, 2.15, -hz - 0.28), 0.014, colour='#ffffff', paint=1)
    # the counter: steel, the vinyl across its front and round its ends
    m.rect(F, -hx, 0.06, hx, yc, 'steel', (0, 0.3, 1, 1))
    m.rect(F, -0.92, 0.12, 0.92, 0.735, 'joint', z=0.006)
    for f in (R, P):
        m.rect(f, 0.0 if f is P else -hz, 0.06, hz if f is P else 0.0, yc, 'steel', (0.1, 0.3, 0.6, 1))
    m.box((0, yc + 0.012, -hz + 0.28), (2 * hx + 0.08, 0.026, 0.66), kind=PLAIN, colour='#c9cdcd', gloss=170)
    if not m.lo:
        m.rect(face((0, 0, -hz + 0.01), 180), -hx, 0.06, hx, yc, kind=PLAIN, colour='#8f8f8f', gloss=60, occ=130)
        m.rect(top((0, 0.28, 0)), -hx, -hz, hx, 0.0, kind=PLAIN, colour='#9a9a98', gloss=90, occ=130)
        m.rect((np.array((-hx + 0.01, 0, 0)), np.array((0, 0, -1.)), np.array((0, 1., 0))), 0.0, 0.06, hz, yc, kind=PLAIN, colour='#8f8f8f', occ=130)
        m.rect((np.array((hx - 0.01, 0, 0)), np.array((0, 0, 1.)), np.array((0, 1., 0))), -hz, 0.06, 0.0, yc, kind=PLAIN, colour='#8f8f8f', occ=130)
    # the glass case: aluminium edges, glass on the buyer's three sides and the top
    y0 = yc + 0.025
    z0, z1 = -hz + 0.02, -hz + 0.40
    al = dict(kind=PLAIN, colour=ALU, gloss=160)
    for x in (-0.80, 0.80):
        for z in (z0, z1):
            m.box((x, (y0 + yg) / 2, z), (0.02, yg - y0, 0.02), skip='yY', **al)
    for z in (z0, z1):
        m.box((0, yg, z), (1.62, 0.02, 0.02), skip='xX' if m.lo else '', **al)
    gl = dict(kind=CLEAR, colour='#d3e3e0', gloss=235)
    m.rect(face((0, 0, z0)), -0.79, y0, 0.79, yg - 0.01, **gl)
    m.rect(face((-0.80, 0, 0), 90), z0, y0, z1, yg - 0.01, **gl)
    m.rect(face((0.80, 0, 0), 270), -z1, y0, -z0, yg - 0.01, **gl)
    m.rect(top((0, yg + 0.004, 0)), -0.79, z0, 0.79, z1, **gl)
    if not m.lo:
        m.rect(top((0, y0 + 0.235, 0)), -0.78, z0 + 0.14, 0.78, z1 - 0.01, kind=CLEAR, colour='#d3e3e0', gloss=200)
    # the menu hung from the roof, a bare bulb
    m.slab(face((0, 0, -hz - 0.10)), -0.45, 1.64, 0.45, 1.99, -0.012, 0, 'menu', (0, 0, 1, 1), edge='#2a2622', back=False)
    m.rect(face((0, 0, -hz - 0.088), 180), -0.45, 1.64, 0.45, 1.99, kind=PLAIN, colour='#3a3531', gloss=40)
    if not m.lo:
        for x in (-0.38, 0.38):
            m.tube((x, 1.99, -hz - 0.094), (x, 2.25, -hz - 0.094), 0.003, sides=3, kind=PLAIN, colour='#2a2622')
    bulb(m, 0.0, 1.92, 0.15, 2.2)


def bulb(m, x, y, z, y1):
    if not m.lo:
        m.tube((x, y + 0.05, z), (x, y1, z), 0.003, sides=3, kind=PLAIN, colour='#1b1b1b')
        m.lathe([(0.016, 0.035), (0.016, 0.07), (0.0, 0.075)], 5, (x, y, z), kind=PLAIN, colour='#2a2a2a')
    m.lathe([(0.0, -0.045), (0.028, -0.02), (0.030, 0.005), (0.015, 0.038)], 4 if m.lo else 7, (x, y, z), kind=GLOW, colour='#ffe9b8', gloss=160)


# ---- the noodle stand
@piece('noodle-counter')
def noodle_counter(m):
    """a ply box counter with the stand's banner across it, 1.6 x 0.6 x 0.88"""
    hx, hz, H = 0.8, 0.30, 0.86
    F, R, K, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((0, 0, hz), 180), face((hx, 0, 0), 270)
    m.rect(F, -hx, 0.04, hx, H, 'pboards', (0.1, 0.55, 0.77, 1))
    for f, o in ((R, 0.0), (P, 0.5)):
        m.rect(f, -hz, 0.04, hz, H, 'pboards', (o, 0.55, o + 0.25, 1))
    m.rect(F, -0.76, 0.28, 0.76, 0.69, 'noodlesign', z=0.006)
    m.box((0, H + 0.015, 0), (1.70, 0.032, 0.68), skip='yY', kind=PLAIN, colour='#8f7f69', gloss=40)
    m.rect(top((0, H + 0.031, 0)), -0.85, -0.34, 0.85, 0.34, 'plank', (0, 0, 0.71, 1))
    if not m.lo:
        m.rect(under((0, H - 0.001, 0)), -0.85, -0.34, 0.85, 0.34, kind=PLAIN, colour='#75695a', occ=140)
        m.rect(face((0, 0, -hz + 0.02), 180), -hx, 0.04, hx, H, 'ply', (0, 0, 1, 0.7), occ=130)
        m.rect((np.array((-hx + 0.02, 0, 0)), np.array((0, 0, -1.)), np.array((0, 1., 0))), -hz, 0.04, hz, H, kind=PLAIN, colour='#9c7f58', occ=130)
        m.rect((np.array((hx - 0.02, 0, 0)), np.array((0, 0, 1.)), np.array((0, 1., 0))), -hz, 0.04, hz, H, kind=PLAIN, colour='#9c7f58', occ=130)
        m.rect(top((0, 0.30, 0)), -hx, -hz, hx, hz, kind=PLAIN, colour='#8f7a5c', occ=130)
        for x in (-hx + 0.03, hx - 0.03):
            m.box((x, 0.43, hz - 0.03), (0.05, 0.86, 0.05), skip='yY', kind=PLAIN, colour='#8f7a5c', gloss=40)


@piece('noodle-cartons')
def noodle_cartons(m):
    """cartons of noodles stacked as a wall, 1.25 x 1.1 x 0.3, two of them open on top"""
    r = np.random.default_rng(4)
    rows = 4
    for j in range(rows):
        for i in range(3):
            if j == rows - 1 and i == 1:
                continue
            k = 'carton1' if (i + j * 2) % 3 else 'carton2'
            x, t = -0.41 + i * 0.41 + r.uniform(-0.008, 0.008), r.uniform(-0.03, 0.03)
            side = '#c9a873' if k == 'carton1' else '#cfc6b0'
            mid, size = (x, 0.136 + j * 0.272, r.uniform(-0.01, 0.01)), (0.40, 0.270, 0.29)
            U = atlas.uv(k)
            m.box(mid, size, skip='xXyYZ', uv=U, turn=t, layer=3, kind=TEX)
            topc = j == rows - 1 or (j == rows - 2 and i == 1)
            m.box(mid, size, skip='zyZ' + ('' if topc else 'Y'), uv=None, turn=t, kind=PLAIN, colour=side, gloss=40, occ=235)
            if not m.lo:
                m.box(mid, size, skip='xXyYz', uv=atlas.uv(k), turn=t, layer=3, kind=TEX)


@piece('noodle-packs')
def noodle_packs(m):
    """packs on show: a leaning row and two piles, 0.5 wide"""
    if m.lo:
        f = (np.array((0, 0, -0.06)), np.array((-1., 0, 0)), np.array((0, 0.94, 0.34)))
        m.rect(f, -0.2, 0, 0.2, 0.128, 'packs')
        for x in (-0.1, 0.1):
            m.box((x, 0.05, 0.10), (0.11, 0.10, 0.12), skip='yZ', kind=PLAIN, colour='#c9402a', gloss=120)
        return
    r = np.random.default_rng(2)
    for row in range(2):
        for i in range(4):
            x = -0.165 + i * 0.11 + r.uniform(-.004, .004)
            z = -0.10 + row * 0.07
            t = 0.35 + r.uniform(-.06, .06)
            f = (np.array((x, 0.002, z)), np.array((-1., 0, 0)), np.array((0, math.cos(t), math.sin(t))))
            q = (i + row * 2) % 4
            m.slab(f, -0.05, 0, 0.05, 0.122, -0.022, 0, 'packs', (q / 4 + .004, 0, (q + 1) / 4 - .004, 1), edge=('#c9402a', '#2a7a44', '#d9772a', '#7b2a46')[q], gloss=120)
    for s, x in enumerate((-0.13, 0.12)):
        for j in range(4):
            q = (s * 2 + j // 2) % 4
            U = atlas.uv('packs', (q / 4 + .004, 0.02, (q + 1) / 4 - .004, 0.98))
            m.box((x + r.uniform(-.006, .006), 0.013 + j * 0.026, 0.16), (0.122, 0.024, 0.10), skip='yxXzZ' if j < 3 else 'yxXzZ', uv=U, turn=math.pi / 2 * 0 + r.uniform(-.1, .1), layer=3, kind=TEX) if j == 3 else None
            m.box((x + r.uniform(-.006, .006), 0.013 + j * 0.026, 0.16), (0.118, 0.022, 0.096), skip='yY', turn=r.uniform(-.1, .1), kind=PLAIN, colour=('#c9402a', '#2a7a44', '#d9772a', '#7b2a46')[q], gloss=130)


@piece('egg-trays')
def egg_trays(m):
    """trays of thirty eggs, three under the one that shows"""
    n = 4
    for j in range(n - 1):
        m.box((0.004 * (j % 2), 0.022 + j * 0.045, 0), (0.30, 0.036, 0.255), skip='y', kind=PLAIN, colour='#8f897e', gloss=15, occ=200)
        if not m.lo:
            m.box((0.004 * (j % 2), 0.0405 + j * 0.045, 0), (0.285, 0.004, 0.24), skip='yY', kind=PLAIN, colour='#b98a66', gloss=60, occ=120)
    y = (n - 1) * 0.045
    m.box((0, y + 0.012, 0), (0.30, 0.024, 0.255), skip='yY', kind=PLAIN, colour='#8f897e', gloss=15)
    m.bed(-0.15, -0.1275, 0.15, 0.1275, y + (0.024 if not m.lo else 0.04), 'eggs', p=(0, 0, 1, 0.8333))
    if not m.lo:
        # (the eggs' upper halves, so the tray's outline is eggs)
        r = np.random.default_rng(1)
        for i in range(6):
            for k in range(5):
                if (i * 7 + k * 5) % 11 == 3:
                    continue
                c = ('#cf9a70', '#d2a079', '#c68e62', '#ead4bb')[int(r.integers(0, 10)) % 4 if r.random() < 0.6 else 0]
                m.lathe([(0.0205, 0.0), (0.0178, 0.0165), (0.0, 0.0255)], 6, (-0.125 + i * 0.05, y + 0.02, -0.102 + k * 0.051), kind=PLAIN, colour=c, gloss=95)


@piece('sauce-bottles')
def sauces(m):
    """ketchup, mayonnaise, pepper sauce, oil: squeezed, half full, their caps worn"""
    for i, (x, z, c, cap, r, h) in enumerate(((-0.12, 0.0, '#b4211a', '#d9d4c8', 0.032, 0.19), (-0.04, 0.02, '#efe6c9', '#2558a8', 0.032, 0.19), (0.035, -0.01, '#d9821f', '#b4211a', 0.026, 0.17), (0.11, 0.015, '#2a120a', '#c9b02a', 0.029, 0.21))):
        if m.lo:
            m.box((x, h * 0.36, z), (r * 1.7, h * 0.72, r * 1.7), skip='yY', kind=PLAIN, colour=c, gloss=130)
            m.lathe([(r * 0.95, h * 0.70), (0, h)], 3, (x, 0, z), kind=PLAIN, colour=cap, gloss=100)
            continue
        s = 8
        m.lathe([(r * 0.95, 0), (r, 0.01), (r, h * 0.62), (r * 0.42, h * 0.80), (r * 0.40, h * 0.84)], s, (x, 0, z), kind=PLAIN, colour=c, gloss=150)
        m.lathe([(r * 0.5, h * 0.82), (r * 0.5, h * 0.90), (r * 0.12, h)], s, (x, 0, z), kind=PLAIN, colour=cap, gloss=110)


@piece('food-tubs')
def tubs(m):
    """clear tubs with lids: cut onion, cabbage, sausage, spice"""
    for x, z, c, l in ((-0.17, 0, '#b86a8a', '#2558a8'), (0.0, 0.01, '#a9c06a', '#b4211a'), (0.17, -0.01, '#a5482c', '#2558a8')):
        if m.lo:
            m.lathe([(0.066, 0), (0.076, 0.12)], 5, (x, 0, z), kind=PLAIN, colour=c, gloss=110)
            m.lathe([(0.084, 0.125), (0.0, 0.138)], 5, (x, 0, z), kind=PLAIN, colour=l, gloss=110)
            continue
        n = 12
        m.lathe([(0.062, 0.004), (0.070, 0.085), (0.0, 0.088)], n, (x, 0, z), kind=PLAIN, colour=c, gloss=60)
        if not m.lo:
            m.lathe([(0.068, 0), (0.080, 0.125)], n, (x, 0, z), kind=CLEAR, colour='#dfe8ea', gloss=200)
        m.lathe([(0.084, 0.120), (0.084, 0.134), (0.0, 0.138)], n, (x, 0, z), kind=PLAIN, colour=l, gloss=110)


# ---- waakye, kenkey, koko
def pot(m, r, h, bed=None, heap=0.04, colour='#c3c6c6', at=(0, 0, 0), lid=False, handles=True, n=18):
    n = 8 if m.lo else n
    k = dict(kind=PLAIN, colour=colour, gloss=150)
    x, y, z = at
    m.spun([(r * 0.90, 0), (r * 0.98, 0.03), (r, h - 0.02), (r * 1.06, h)], n, at)
    if not m.lo:
        m.spun([(r * 1.06, h), (r * 0.97, h - 0.012), (r * 0.955, h - 0.09)], n, at, p=(0, 0, 1, 0.4), occ=170)
        if handles:
            for s in (-1, 1):
                a, b = (x + s * (r * 1.0), y + h * 0.72, z - 0.05), (x + s * (r * 1.0), y + h * 0.72, z + 0.05)
                c, d = (x + s * (r * 1.0 + 0.045), y + h * 0.74, z - 0.045), (x + s * (r * 1.0 + 0.045), y + h * 0.74, z + 0.045)
                for p, q in ((a, c), (c, d), (d, b)):
                    m.tube(p, q, 0.008, sides=4, **k)
    if lid:
        m.spun([(r * 1.07, h), (r * 1.07, h + 0.012), (r * 0.6, h + 0.05), (0.0, h + 0.062)], n, at, p=(0, 0, 1, 0.6))
        if not m.lo:
            m.lathe([(0.012, h + 0.06), (0.026, h + 0.085), (0.0, h + 0.095)], 7, at, kind=PLAIN, colour='#2a2a2a')
    elif bed:
        m.bedround(x, z, r * 0.955, y + h - 0.05, bed, heap, n, scale=min(1, 2 * r / 0.30), colour='#ffb07c' if bed == 'stew' else '#ffffff')


@piece('waakye-pot')
def waakye_pot(m):
    pot(m, 0.26, 0.30, 'waakye', 0.07)
    if not m.lo:                                            # the serving spoon, stood in it
        m.tube((0.05, 0.28, 0.03), (0.20, 0.50, 0.13), 0.007, sides=4, kind=PLAIN, colour='#b9bdbd', gloss=170)
        m.lathe([(0.0, 0.0), (0.04, 0.012), (0.045, 0.02)], 8, (0.045, 0.285, 0.025), kind=PLAIN, colour='#b9bdbd', gloss=170, inside=True)


@piece('stew-pot')
def stew_pot(m):
    pot(m, 0.19, 0.21, 'stew', 0.0)


@piece('spaghetti-bowl')
def spag_bowl(m):
    pot(m, 0.155, 0.115, 'spag', 0.035, '#c9cccc', handles=False, n=14)


@piece('pot-lidded')
def lidded(m):
    pot(m, 0.25, 0.30, None, 0, '#b4b7b7', lid=True)


@piece('waakye-leaves')
def leaves(m):
    """a pile of the leaves it is wrapped in"""
    r = np.random.default_rng(5)
    for j in range(2 if m.lo else 5):
        a = r.uniform(-0.35, 0.35)
        c, s = math.cos(a), math.sin(a)
        f = (np.array((0, 0.012 + j * 0.011 * (2 if m.lo else 1), 0)), np.array((-c, 0.02, s)), np.array((s, 0.015 * (-1) ** j, c)))
        f = (f[0], f[1] / np.linalg.norm(f[1]), np.cross(np.cross(f[1], f[2]), f[1]))
        f = (f[0], f[1], f[2] / np.linalg.norm(f[2]))
        m.rect(f, -0.14, -0.17, 0.14, 0.17, 'leaves')
    if not m.lo:
        m.box((0, 0.006, 0), (0.25, 0.012, 0.31), skip='yY', kind=PLAIN, colour='#39481f', gloss=40)


@piece('kenkey-basin')
def kenkey(m):
    """kenkey in its husks, heaped in an aluminium basin"""
    n = 8 if m.lo else 16
    k = dict(kind=PLAIN, colour='#c6c9c9', gloss=140)
    m.spun([(0.19, 0), (0.28, 0.17), (0.295, 0.172)], n)
    if not m.lo:
        m.spun([(0.295, 0.172), (0.275, 0.165), (0.235, 0.09)], n, p=(0, 0, 1, 0.4), occ=150)
    U = atlas.uv('husk')
    m.bedround(0, 0, 0.245, 0.13, 'husk', 0.03, n)
    balls = [(0.172 * math.cos(a), 0.168, 0.172 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 9)[:-1]] + [(0.01, 0.185, 0), (0.075, 0.235, 0.035), (-0.07, 0.238, 0.045), (0.0, 0.24, -0.08)]
    r = np.random.default_rng(8)
    for i, (x, y, z) in enumerate(balls if not m.lo else balls[:8:2] + balls[9:11]):
        q = r.uniform(0.9, 1.08) * 0.062
        prof = [(0.5 * q, -0.85 * q), (q, 0.0), (0.72 * q, 0.75 * q), (0.16 * q, 1.12 * q), (0.24 * q, 1.5 * q)] if not m.lo else [(q, 0.0), (0.6 * q, 0.8 * q), (0.1 * q, 1.3 * q)]
        m.lathe(prof, 4 if m.lo else 7, (x, y, z), uv=(U[0], U[1], U[2], U[3]), layer=3, kind=TEX)


@piece('cloth-table')
def cloth_table(m):
    """the cooked food seller's table under oilcloth, 1.6 x 0.7 x 0.74, the cloth down its front and ends"""
    hx, hz, H = 0.80, 0.35, 0.74
    U = (0, 0, 1, 1)
    m.rect(top((0, H, 0)), -hx, -hz, hx, hz, 'oil', (0, 0, 1, 1))
    m.rect(face((0, 0, -hz)), -hx, H - 0.34, hx, H, 'oil', (0, 0.0, 1, 0.85))
    for f in (face((-hx, 0, 0), 90), face((hx, 0, 0), 270)):
        m.rect(f, -hz, H - 0.28, hz, H, 'oil', (0.2, 0.0, 0.65, 0.7))
    if not m.lo:
        m.rect(face((0, 0, hz), 180), -hx, H - 0.12, hx, H, 'oil', (0, 0.0, 1, 0.3))
        for f, a, b, c in ((face((0, 0, -hz + 0.004), 180), -hx, hx, H - .34), (face((-hx + .004, 0, 0), 270), -hz, hz, H - .28), (face((hx - .004, 0, 0), 90), -hz, hz, H - .28)):
            m.rect(f, a, c, b, H, 'oil', (0, 0, 1, 0.8), occ=150)
        m.rect(under((0, H - 0.01, 0)), -hx, -hz, hx, hz, kind=PLAIN, colour='#7d6a52', occ=130)
    for x in (-hx + 0.05, hx - 0.05):
        for z in (-hz + 0.05, hz - 0.05):
            m.box((x, (H - .01) / 2, z), (0.045, H - .01, 0.045), skip='yY', kind=PLAIN, colour='#7f6c54', gloss=25)


@piece('waakye-sign')
def waakye_sign(m):
    """the seller's painted board on two stakes"""
    f = (np.array((0, 0, 0.)), np.array((-1., 0, 0)), np.array((0, 1., 0)))
    m.slab(f, -0.5, 0.75, 0.5, 1.16, 0, 0.015, 'waakyesign', (0, 0, 1, 1), edge='#8d7a5c', paint=2, back=False)
    m.rect(face((0, 0, 0), 180), -0.5, 0.75, 0.5, 1.16, kind=PLAIN, colour='#9c8560', gloss=20)
    for x in (-0.38, 0.38):
        m.box((x, 0.56, 0.02), (0.04, 1.12, 0.03), skip='yY' if m.lo else 'y', kind=PLAIN, colour='#8d7a5c', gloss=20)


@piece('bench-plank')
def bench(m):
    """a customers' bench of two boards, 1.5 x 0.28 x 0.44"""
    f = top((0, 0.44, 0))
    m.rect(f, -0.75, -0.14, 0.75, 0.14, 'plank', (0.1, 0.05, 0.72, 0.85))
    m.box((0, 0.425, 0), (1.5, 0.03, 0.28), skip='Y', kind=PLAIN, colour='#8f7f69', gloss=25)
    for x in (-0.58, 0.58):
        m.box((x, 0.205, 0), (0.04, 0.41, 0.24), skip='yY', kind=PLAIN, colour='#85765f', gloss=25)
    if not m.lo:
        m.box((0, 0.17, 0), (1.12, 0.06, 0.025), skip='xX', kind=PLAIN, colour='#85765f', gloss=25)


# ================================================================== provisions
def wawa(m, chart, shut=False):
    """the kiosk of sawn boards, 2.4 x 1.8 on six blocks; its front half hinges up as an awning on two sticks"""
    hx, hz, y0, yc, y1 = 1.2, 0.9, 0.22, 1.18, 2.10
    ft, bk = 2.42, 2.18                                  # the roof plate, front and back
    F, R, K, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((0, 0, hz), 180), face((hx, 0, 0), 270)
    m.blocks([(-1.0, -0.78), (1.0, -0.78), (-1.0, 0.78), (1.0, 0.78)] + ([] if m.lo else [(0, -0.78), (0, 0.78)]), 0.2)
    m.box((0, y0 - 0.03, 0), (2 * hx, 0.08, 2 * hz), skip='Y' if not m.lo else 'Yy', kind=PLAIN, colour='#6d5f4d', gloss=20, occ=200)
    ch = lambda w, h, x=0, y=0, fl=False: part(chart, w, h, x, y, fl)
    wx = 1.06
    m.rect(F, -hx, y0, hx, ft, chart, (0, 0, 1, 1), holes=[(-wx, yc, wx, y1)])
    m.rect(K, -hx, y0, hx, bk + 0.02, chart, (1, 0.03, 0, 1))   # (up to the zinc, as the sides)
    for f, s, o in ((R, 1, 0.0), (P, -1, 0.35)):
        # (the sides: their tops follow the roof)
        U = atlas.uv(chart, ch(1.8, 2.17, o * 1.6, 0))
        V = lambda h: U[3] + (U[1] - U[3]) * min(1, (h - y0) / 2.17)
        a, b = (ft + 0.06, bk + 0.02) if s > 0 else (bk + 0.02, ft + 0.06)   # (up to the zinc: no daylight through the top)
        q = [m.at(f, -hz, y0), m.at(f, hz, y0), m.at(f, hz, b), m.at(f, -hz, a)]
        m.flat(q, [(U[0], U[3]), (U[2], U[3]), (U[2], V(b)), (U[0], V(a))], layer=1, kind=TEX, paint=1 if chart == 'pboards' else 0)
    m.sheetroof(-hx - 0.18, -hz - 0.22, hx + 0.18, hz + 0.16, ft + 0.10, bk + 0.0)
    if not m.lo:
        for x in (-hx - 0.12, 0, hx + 0.12):             # the rafters' ends under the eaves
            m.box((x, ft + 0.02, -hz - 0.08), (0.05, 0.07, 0.26), skip='Y', kind=PLAIN, colour='#75674f', gloss=20)
        for x in (-hx, hx):
            for z in (-hz, hz):
                m.box((x, (y0 + bk) / 2, z), (0.06, bk - y0, 0.06), skip='yY', kind=PLAIN, colour='#7c6f5c', gloss=20)
        # a tin patch, a permit plate and two bills
        m.rect(F, -1.02, 0.42, -0.62, 0.78, 'rusty', (0.1, 0, 0.45, 1), z=0.006)
        m.rect(F, 0.22, 0.52, 0.96, 0.785, 'posters', z=0.006)
        m.rect(R, 0.05, 1.05, 0.32, 1.35, 'posters', (0.345, 0, 0.655, 1), z=0.006)
        m.rect(P, -0.72, 1.2, -0.44, 1.5, 'posters', (0.685, 0, 1, 1), z=0.006)
    door(m, P, -0.28, 0.46, y0 + 0.02, 1.98, chart, off=0.9)
    if m.lo:
        m.rect(top((0, yc, 0)), -wx, -hz - 0.16, wx, -hz + 0.2, 'plank')
    else:
        m.rect(top((0, yc, 0)), -wx - 0.04, -hz - 0.16, wx + 0.04, -hz + 0.22, 'plank', (0, 0, 0.9, 1))
        m.box((0, yc - 0.02, -hz + 0.03), (2 * wx + 0.08, 0.038, 0.38), skip='Y', kind=PLAIN, colour='#86775f', gloss=25)
    if shut:
        m.slab(F, -wx - 0.03, yc + 0.0, wx + 0.03, y1 + 0.03, 0.0, 0.03, chart, (0.05, 0.1, 0.94, 0.55), edge='#7c6f5c', back=False)
        if not m.lo:
            for x in (-0.6, 0.6):
                m.slab(F, x - 0.03, yc + 0.06, x + 0.03, yc + 0.24, 0.03, 0.042, kind=PLAIN, colour='#5c4a40', gloss=60, back=False)
                m.slab(F, x - 0.025, yc + 0.04, x + 0.025, yc + 0.10, 0.042, 0.07, kind=PLAIN, colour='#b08a3c', gloss=150, back=False)
            m.slab(F, -wx, 1.62, wx, 1.70, 0.03, 0.05, kind=PLAIN, colour='#7c6f5c', gloss=20, back=False)
    else:
        n = np.cross(F[1], F[2])
        t = math.radians(12)
        g = (m.at(F, 0, y1 + 0.02, 0.02), -F[1], n * math.cos(t) + F[2] * math.sin(t))
        m.slab(g, -wx - 0.03, 0, wx + 0.03, 0.92, 0, 0.025, chart, (0.05, 0.1, 0.94, 0.55), edge='#7c6f5c', occ=255)
        for x in (-wx + 0.04, wx - 0.04):
            m.bar(m.at(F, x, yc + 0.0, 0.10), m.at(F, x, y1 + 0.02 + 0.75 * math.sin(t), 0.02 + 0.75 * math.cos(t)), 0.016, colour='#85765f', gloss=20)
        room(m, -hx + 0.04, -hz + 0.04, hx - 0.04, hz - 0.04, y0 + 0.02, bk - 0.02, 'boards', 'ZxX', 110, '#6d5f4d')
        if not m.lo:
            m.rect(face((0, 0, -hz + 0.035), 180), -hx + .04, y0, hx - .04, yc, 'boards', (0, 0.5, 1, 1), occ=100)
        bulb(m, 0.25, 1.95, -0.2, bk - 0.02)


@piece('provisions-kiosk')
def prov(m):
    wawa(m, 'boards')


@piece('provisions-kiosk-shut')
def prov_shut(m):
    wawa(m, 'boards', True)


@piece('provisions-kiosk-painted')
def prov_painted(m):
    wawa(m, 'pboards')


@piece('provisions-kiosk-painted-shut')
def prov_painted_shut(m):
    wawa(m, 'pboards', True)


def board(name, chart, w, h):
    """a painted name board: its back on z 0, its foot on y 0"""
    @piece(name, shadow=False)
    def made(m):
        f = face((0, 0, 0))
        m.slab(f, -w / 2, 0, w / 2, h, 0, 0.018, chart, (0, 0, 1, 1), edge='#8d7a5c', paint=2, back=False)
        m.rect(face((0, 0, 0), 180), -w / 2, 0, w / 2, h, kind=PLAIN, colour='#86755a', gloss=20)
        if not m.lo:
            for x in (-w * 0.38, w * 0.38):
                m.box((x, h * 0.56, 0.02), (0.04, h * 1.1, 0.035), skip='y', kind=PLAIN, colour='#85765f', gloss=20)


board('sign-gods-time', 'prov1', 2.0, 0.433)
board('sign-nyame-nae', 'prov2', 2.0, 0.367)
board('sign-blessed-hour', 'shop1', 2.4, 0.30)
board('sign-grace-sons', 'shop2', 2.4, 0.30)


@piece('counter-goods')
def counter_goods(m):
    """a provisions counter's load: small cartons ranged in two steps, open cartons of sweets before them, 1.0 x 0.45"""
    m.rect(face((0, 0, 0.07)), -0.5, 0.0, 0.5, 0.19, 'cartons', (0, 0.5, 1, 1))
    m.rect(face((0, 0, 0.20)), -0.5, 0.19, 0.5, 0.38, 'cartons', (0, 0, 1, 0.5))
    m.rect(top((0, 0.188, 0)), -0.5, 0.07, 0.5, 0.20, kind=PLAIN, colour='#8a6a4c', gloss=40)
    for f, x in ((face((-0.5, 0, 0), 90), 1), (face((0.5, 0, 0), 270), -1)):
        a, b = sorted((0.07 * x, 0.20 * x)) if x > 0 else (-0.20, -0.07)
        m.rect(f, a, 0, b, 0.185, kind=PLAIN, colour='#b5542e', gloss=60)
        a, b = (0.20, 0.30) if x > 0 else (-0.30, -0.20)
        m.rect(f, a, 0, b, 0.372, kind=PLAIN, colour='#3f6f8f', gloss=60)
    m.rect(top((0, 0.372, 0)), -0.5, 0.20, 0.5, 0.30, kind=PLAIN, colour='#b99a5c', gloss=50)
    m.rect(face((0, 0, 0.30), 180), -0.5, 0, 0.5, 0.372, kind=PLAIN, colour='#a98a5c', gloss=40)
    t = 0.18                                                # the sweets, tipped to the buyer
    f = (np.array((0, 0.062, -0.20)), np.array((-1., 0, 0)), np.array((0, math.sin(t), math.cos(t))))
    m.rect(f, -0.425, 0, 0.425, 0.24, 'sweets', kind=BED)
    if not m.lo:
        pal = ['#c9302c', '#2558a8', '#e0a21a', '#3c8c46', '#8a3f96', '#d8702a']
        for i in range(6):
            a = -0.425 + i * 0.85 / 6
            m.rect(face((0, 0, -0.20)), a + 0.002, 0.004, a + 0.85 / 6 - 0.002, 0.072, kind=PLAIN, colour=pal[i], gloss=70)
        for s in (-1, 1):
            q = [(s * 0.425, 0, -0.20), (s * 0.425, 0, 0.036), (s * 0.425, 0.115, 0.036), (s * 0.425, 0.07, -0.20)]
            m.flat(q if s < 0 else q[::-1], kind=PLAIN, colour=pal[5 if s < 0 else 0], gloss=70)


# ---- containers
def container(m, L, W, front, H=2.59, y0=0.20, two=False):
    """a steel box shop on blocks, its long side cut open; `front` the openings"""
    hx, hz = L / 2, W / 2
    F, R, K, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((0, 0, hz), 180), face((hx, 0, 0), 270)
    up = lambda f: (f[0] + (0, y0, 0), f[1], f[2])
    xs = [-hx + 0.22, hx - 0.22] + ([0] if L > 4 and not m.lo else [])
    m.blocks([(x, z) for x in xs for z in (-hz + 0.10, hz - 0.10)], y0)
    u = L / 6.06
    for f, w, p in ((F, hx, (0, 0, u, 1)), (K, hx, (1, 0, 1 - u, 1)), (P, hz, (0.1, 0, 0.1 + W / 6.06, 1)), (R, hz, (0.55, 0, 0.55 + W / 6.06, 1) if W < 2.7 else (0.5, 0, 0.5 + W / 6.06, 1))):
        m.rect(up(f), -w, 0, w, H, 'cont', p, holes=front if f is F else ())
    m.rect(top((0, y0 + H, 0)), -hx, -hz, hx, hz, 'cont', (0, 0.02, u, 0.80), colour='#d8d2c8')
    if not m.lo:
        m.rect(under((0, y0, 0)), -hx, -hz, hx, hz, kind=PLAIN, colour='#3c2a20', gloss=20, occ=110)
        for x in (-hx, hx):                                 # corner posts and castings, none of them into the room
            for z in (-hz, hz):
                m.box((x - 0.01 * np.sign(x), y0 + H / 2, z - 0.01 * np.sign(z)), (0.078, H, 0.078), skip='yY', kind=PLAIN, colour='#f0f0f0', paint=1, gloss=60)
                for y in (0.06, H - 0.06):
                    m.box((x, y0 + y, z), (0.098, 0.13, 0.098), skip='', kind=PLAIN, colour='#c4c4c4', paint=1, gloss=50)
    I = 0.05
    for i, h in enumerate(front):
        if not m.lo:
            m.frame(up(F), *h, 0.05, -0.06, 0.02, colour='#dcdcdc', paint=1, gloss=60)
    room(m, -hx + I, -hz + I, hx - I, hz - I, y0 + 0.03, y0 + H - 0.05, 'plain', 'ZxX', 135, '#5c4c3c', lamp=(front[0][0] * -0.5 - front[0][2] * 0.5, 0.1, 1.2),
         fronts=() if m.lo else [(face((0, 0, -hz + I), 180), -hx + I, hx - I, [(-h[2], max(y0 + .03, y0 + h[1]), -h[0], y0 + h[3]) for h in front])])


@piece('container-small')
def container_small(m):
    container(m, 3.3, 3.0, [(-1.0, 0.08, 1.0, 2.14)])


@piece('container-20ft')
def container_20(m):
    container(m, 6.06, 2.44, [(-2.5, 0.08, -0.5, 2.14), (0.55, 1.05, 2.35, 2.0)], two=True)
    F = face((0, 0.20, -1.22))
    m.slab(F, 0.50, 1.00, 2.40, 1.04, 0, 0.30, kind=PLAIN, colour='#e8e8e8', paint=1, gloss=60)
    P = face((3.03, 0.20, 0), 270)
    if not m.lo:
        m.grille(F, 0.55, 1.05, 2.35, 2.0, 16, 3, -0.02, 0.014, colour='#3c3a38')
        line = dict(kind=PLAIN, colour='#b9bdbb', gloss=100)
        m.rect(P, -0.006, 0.14, 0.006, 2.45, z=0.004, kind=PLAIN, colour='#1a1a1a')
        for x in (-0.85, -0.35, 0.35, 0.85):                # the end doors' locking bars
            m.tube(m.at(P, x, 0.06, 0.035), m.at(P, x, 2.52, 0.035), 0.017, sides=5, **line)
            m.slab(P, x - 0.05, 1.05, x + 0.05, 1.10, 0.02, 0.06, back=False, **line)
            for y in (0.3, 2.2):
                m.slab(P, x - 0.04, y, x + 0.04, y + 0.07, 0.0, 0.06, kind=PLAIN, colour='#d0d0d0', paint=1, back=False)


@piece('container-flap')
def container_flap(m):
    """the 20 ft shop's window flap, propped up; y 0 is the window's sill"""
    hatch(m, face((0, 0, 0)), -0.93, 0.93, 0.98, 0.85, sign=False)


@piece('container-flap-shut')
def container_flap_shut(m):
    m.slab(face((0, 0, 0)), -0.93, 0.0, 0.93, 0.98, 0.0, 0.03, 'steel', (0, 0.2, 1, 0.62), back=False)
    if not m.lo:
        for x in (-0.6, 0.6):
            m.slab(face((0, 0, 0)), x - 0.025, 0.03, x + 0.025, 0.10, 0.03, 0.06, kind=PLAIN, colour='#b08a3c', gloss=150, back=False)


def leaf(m, f, x0, x1, y0, y1, fl):
    m.slab(f, x0, y0, x1, y1, 0, 0.035, 'steel', part('steel', x1 - x0, y1 - y0, 0.1 if fl else 0.6, 0, fl), gloss=60)
    if not m.lo:                                            # a frame and a brace of angle iron
        for a, b, c, d in ((x0, y0, x1, y0 + 0.04), (x0, y1 - 0.04, x1, y1), (x0, y0 + .04, x0 + 0.04, y1 - .04), (x1 - 0.04, y0 + .04, x1, y1 - .04), (x0 + .04, (y0 + y1) / 2 - 0.02, x1 - .04, (y0 + y1) / 2 + 0.02)):
            m.rect(f, a, b, c, d, z=0.047, kind=PLAIN, colour='#e6e6e6', paint=1, gloss=60)


@piece('container-doors')
def doors_open(m):
    """the pair thrown back against the front, a hand's breadth off it; the opening's middle at x 0, its sill at y 0"""
    for s in (-1, 1):
        t = math.radians(168)
        # (hinged at the opening's edge; folded out and back)
        h = np.array((s * 1.02, 0.0, -0.03))
        r = np.array((-s * -math.cos(t) * -1, 0, -math.sin(t)))
        r = np.array((s * -math.cos(t), 0, -math.sin(t)))
        f = (h, r if s < 0 else -r, np.array((0, 1., 0)))
        if s < 0:
            leaf(m, f, 0.0, 0.99, 0.0, 2.06, False)
        else:
            leaf(m, f, -0.99, 0.0, 0.0, 2.06, True)


@piece('container-doors-shut')
def doors_shut(m):
    f = face((0, 0, -0.0))
    leaf(m, f, -1.0, -0.004, 0.0, 2.06, False)
    leaf(m, f, 0.004, 1.0, 0.0, 2.06, True)
    if not m.lo:
        # (the dark between the leaves: the pale room behind showed as a bright line)
        m.rect(f, -0.03, 0.0, 0.03, 2.06, z=0.001, kind=PLAIN, colour='#14100e', gloss=10)
        for y in (0.75, 1.35):
            m.slab(f, -0.16, y, 0.16, y + 0.035, 0.047, 0.062, kind=PLAIN, colour='#5c4a40', gloss=60, back=False)
            m.slab(f, -0.03, y - 0.065, 0.03, y, 0.047, 0.08, kind=PLAIN, colour='#b08a3c', gloss=150, back=False)


@piece('awning-zinc')
def awning(m):
    """a zinc lean-to before a shop: 2.8 x 1.4, its back edge at z 0 and y 2.45, two poles at the front"""
    m.sheetroof(-1.4, -1.4, 1.4, 0.0, 2.15, 2.45)
    for x in (-1.3, 1.3):
        m.box((x, 1.075, -1.32), (0.06, 2.15, 0.06), skip='yY', kind=PLAIN, colour='#7c6f5c', gloss=20)
    if not m.lo:
        m.box((0, 2.12, -1.32), (2.75, 0.06, 0.05), kind=PLAIN, colour='#7c6f5c', gloss=20)
        for x in (-1.3, 0, 1.3):
            m.flat([(x - .025, 2.135, -1.36), (x + .025, 2.135, -1.36), (x + .025, 2.425, -0.01), (x - .025, 2.425, -0.01)], kind=PLAIN, colour='#7c6f5c', gloss=20)


# ================================================================== shared
@piece('gas-cylinder')
def gas(m):
    """a 14.5 kg cylinder: 0.31 x 0.58, its collar cut out for the hand, the valve and a hose"""
    n = 7 if m.lo else 14
    k = dict(kind=PLAIN, colour='#ffffff', paint=1, gloss=105)
    m.spun([(0.125, 0), (0.125, 0.045)], n, chart='steel', p=(0, 0.93, 0.48, 1), paint=1)
    m.spun([(0.10, 0.03), (0.152, 0.075), (0.155, 0.12), (0.155, 0.34), (0.135, 0.405), (0.075, 0.445), (0.0, 0.455)] if not m.lo else [(0.10, 0.03), (0.155, 0.10), (0.155, 0.34), (0.08, 0.44), (0, 0.45)], n, chart='steel', p=(0.45, 0.66, 1, 0.97), paint=1)
    if not m.lo:
        m.lathe([(0.157, 0.222), (0.158, 0.226), (0.158, 0.234), (0.157, 0.238)], n, **dict(k, colour='#c9c2ba'))
    # the collar: three quarters of a ring, seen from both sides
    R, y0, y1 = 0.088, 0.43, 0.565
    a = np.radians(np.linspace(-130, 130, 4 if m.lo else 9))
    for s in (1, -1):
        pos, nrm, idx = [], [], []
        for t in a:
            for y in (y0, y1):
                pos.append((R * math.sin(t), y, -R * math.cos(t) * -1))
                nrm.append((s * math.sin(t), 0, s * math.cos(t)))
        for e in range(len(a) - 1):
            b = e * 2
            q = [b, b + 2, b + 3, b, b + 3, b + 1]
            idx += q if s > 0 else q[::-1]
        m.add(pos, nrm, None, idx, **dict(k, occ=255 if s > 0 else 170))
    if not m.lo:
        m.lathe([(0.016, 0.45), (0.016, 0.50), (0.011, 0.505), (0.011, 0.53), (0.022, 0.532), (0.022, 0.55), (0, 0.552)], 6, kind=PLAIN, colour='#b8923e', gloss=170)
        m.tube((0, 0.512, 0), (0.0, 0.512, 0.06), 0.012, sides=5, kind=PLAIN, colour='#9a9fa0', gloss=150)


@piece('wok-stove')
def wok(m):
    """a two-ring gas stove on an angle iron stand, a wok of fried rice on one ring and a pan on the other, 0.95 x 0.48"""
    st = dict(kind=PLAIN, colour='#4a4038', gloss=40)
    for x in (-0.44, 0.44):
        for z in (-0.2, 0.2):
            m.box((x, 0.33, z), (0.035, 0.66, 0.035), skip='yY', **st)
    if not m.lo:
        for z in (-0.2, 0.2):
            m.box((0, 0.14, z), (0.86, 0.03, 0.03), skip='xX', **st)
    for f, w in ((face((0, 0, -0.24)), 0.475), (face((-0.475, 0, 0), 90), 0.24), (face((0, 0, 0.24), 180), 0.475), (face((0.475, 0, 0), 270), 0.24)):
        m.rect(f, -w, 0.657, w, 0.733, 'alu', (0, 0.45, 0.6 if w > 0.3 else 0.3, 1))
    m.rect(top((0, 0.733, 0)), -0.475, -0.24, 0.475, 0.24, 'alu', (0, 0, 0.6, 0.5), colour='#b8b2a8')
    if not m.lo:
        m.rect(under((0, 0.657, 0)), -0.475, -0.24, 0.475, 0.24, kind=PLAIN, colour='#3a3531', occ=140)
    if not m.lo:
        f = face((0, 0, -0.24))
        for x in (-0.30, 0.18):
            m.slab(f, x, 0.675, x + 0.045, 0.715, 0, 0.022, kind=PLAIN, colour='#1c1c1c', gloss=90, back=False)
        for cx in (-0.23, 0.25):
            m.lathe([(0.12, 0.733), (0.12, 0.775), (0.105, 0.775)], 10, (cx, 0, 0), kind=PLAIN, colour='#26211e', gloss=40)
            m.lathe([(0.05, 0.735), (0.05, 0.755), (0, 0.757)], 8, (cx, 0, 0), kind=GLOW, colour='#1f5fd0', gloss=40)
    n = 8 if m.lo else 18
    k = dict(kind=PLAIN, colour='#2b2825', gloss=120)
    m.lathe([(0.07, 0.765), (0.255, 0.868)] if m.lo else [(0.07, 0.765), (0.17, 0.80), (0.245, 0.865), (0.255, 0.868)], n, (-0.23, 0, 0), **k)
    if not m.lo:
        m.lathe([(0.255, 0.868), (0.24, 0.860), (0.205, 0.828)], n, (-0.23, 0, 0), **dict(k, occ=190))
        m.tube((-0.43, 0.855, 0.08), (-0.66, 0.91, 0.17), 0.013, sides=5, kind=PLAIN, colour='#6b4a2c', gloss=60)
        m.tube((-0.15, 0.835, -0.03), (-0.02, 1.02, -0.13), 0.006, sides=4, kind=PLAIN, colour='#b9bdbd', gloss=170)
    m.bedround(-0.23, 0, 0.196, 0.832, 'friedrice', 0.03, n, 1.0)
    m.spun([(0.12, 0.775), (0.14, 0.835), (0.145, 0.835)], n - 3, (0.25, 0, 0))
    m.bedround(0.25, 0, 0.130, 0.815, 'stew', 0.0, n - 3, 0.9, '#ffb07c')


@piece('fridge')
def fridge(m):
    """a drinks fridge, 0.60 x 0.60 x 1.90: painted steel, a glass door, its sign lit"""
    hx, hz = 0.30, 0.29
    F, R, K, P = face((0, 0, -hz)), face((-hx, 0, 0), 90), face((0, 0, hz), 180), face((hx, 0, 0), 270)
    for f, o, w in ((R, 0.1, hz), (P, 0.9, hz), (K, 0.4, hx)):
        m.rect(f, -w, 0.05, w, 1.90, 'steel', part('steel', 2 * w, 1.85, o, 0))
    m.rect(top((0, 1.90, 0)), -hx, -hz, hx, hz, kind=PLAIN, colour='#d8d8d8', paint=1, gloss=60)
    d = (-0.265, 0.26, 0.265, 1.60)
    m.rect(F, -hx, 0.05, hx, 1.90, kind=PLAIN, colour='#ffffff', paint=1, gloss=120, holes=[d])
    # the shelves behind the glass: their picture set back, the box's sides
    m.rect(face((0, 0, -hz + 0.10)), d[0], d[1], d[2], d[3], 'fridge', (0.0, 0, 1, 1), occ=255)
    if not m.lo:
        wh = dict(kind=PLAIN, colour='#e9edee', gloss=80, occ=210)
        m.rect(face((-0.265, 0, 0), 270), hz - 0.10, d[1], hz, d[3], **wh)
        m.rect(face((0.265, 0, 0), 90), -hz, d[1], -hz + 0.10, d[3], **wh)
        m.rect(under((0, d[3], 0)), d[0], -hz, d[2], -hz + 0.10, kind=GLOW, colour='#eef6ff', gloss=60)
        m.rect(top((0, d[1], 0)), d[0], -hz, d[2], -hz + 0.10, **wh)
        m.frame(F, *d, 0.03, 0.0, 0.028, colour='#1f2325', gloss=120)
        m.slab(F, -0.295, 0.80, -0.275, 1.20, 0.028, 0.06, kind=PLAIN, colour='#c9cdcd', gloss=180)
        for j in range(4):
            m.rect(F, -0.25, 0.09 + j * 0.032, 0.25, 0.105 + j * 0.032, z=0.002, kind=PLAIN, colour='#15181a', gloss=20)
        for x in (-0.25, 0.25):
            for z in (-0.24, 0.24):
                m.box((x, 0.025, z), (0.04, 0.05, 0.04), skip='yY', kind=PLAIN, colour='#1c1c1c')
    m.rect(F, *d, z=0.012, kind=CLEAR, colour='#d7e6ea', gloss=240)
    m.rect(F, -0.28, 1.66, 0.28, 1.87, z=0.012, kind=GLOW, colour='#ffffff', paint=2, gloss=120)
    if m.lo:
        # (from 28 m its letters are a stripe)
        return m.rect(F, -0.22, 1.725, 0.22, 1.80, z=0.016, kind=PLAIN, colour='#ffffff', paint=1, gloss=100)
    s, w = lettering.word('COLD DRINKS', 'Anton-Regular.ttf', 0.04, 0.03)
    h = min(0.125, 0.50 / w)
    m.shapes(F, s, -w * h / 2, 1.70, h, z=0.015, kind=PLAIN, colour='#ffffff', paint=1, gloss=100)


@piece('water-bags')
def water_bags(m):
    """twelve bags of thirty sachets, Fire Spring: 0.94 x 0.54 x 0.69, slumped on each other"""
    r = np.random.default_rng(6)
    T, Sd = atlas.uv('bagtop'), atlas.uv('bagside')
    w, d, h = 0.45, 0.34, 0.15
    if m.lo:
        # (a bag a quad, so the print keeps its size; the long sides are two bags wide)
        for j in range(4):
            for i in (-1, 1):
                m.box((i * 0.2225, 0.074 + j * 0.148, 0), (0.445, 0.148, 0.67), skip='yY' + ('x' if i > 0 else 'X'), uv=Sd, layer=3, kind=TEX)
        for i in (-1, 1):
            m.rect(top((i * 0.2225, 0.592, 0)), -0.2225, -0.335, 0.2225, 0.335, 'bagtop')
        return
    for j in range(4):
        for i in (-1, 1):
            for k in (-1, 1):
                if j == 3 and (i, k) == (1, -1):
                    continue
                x, z, t = i * 0.222 + r.uniform(-.006, .006), k * 0.167 + r.uniform(-.006, .006), r.uniform(-.03, .03)
                y = j * 0.148
                cs, sn = math.cos(t), math.sin(t)
                q = lambda a, b, c: np.array((x + cs * a + sn * c, y + b, z - sn * a + cs * c))
                # a pillow: the belt at mid height, its shoulders pulled in above and below
                A = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
                inn = 0.80
                open_top = j == 3 or (j == 2 and (i, k) == (1, -1))
                for e in range(4):
                    (ax, az), (bx, bz) = A[e], A[(e + 1) % 4]
                    if j < 2 and (e == 2 and k < 0 or e == 0 and k > 0):
                        continue
                    if j < 2 and ((e == 1 and i < 0) or (e == 3 and i > 0)):
                        continue
                    lo_, mid_, hi_ = 0.0, h * 0.5, h * 0.98
                    n = np.array((sn * 0 + (az + bz) * 0, 0, 0), float)
                    out = np.array(((ax + bx) / 2, 0, (az + bz) / 2))
                    out = out / np.linalg.norm(out)
                    outw = np.array((cs * out[0] + sn * out[2], 0, -sn * out[0] + cs * out[2]))
                    for (y0, s0), (y1, s1), up in (((lo_, 0.93), (mid_, 1.0), -0.45), ((mid_, 1.0), (hi_, 0.90), 0.45)):
                        P = [q(bx * s0, y0, bz * s0), q(ax * s0, y0, az * s0), q(ax * s1, y1, az * s1), q(bx * s1, y1, bz * s1)]
                        U = (Sd[0], Sd[2]) if e % 2 == 0 else (Sd[0], Sd[0] + (Sd[2] - Sd[0]) * 0.75)
                        v0, v1 = Sd[3] + (Sd[1] - Sd[3]) * y0 / h, Sd[3] + (Sd[1] - Sd[3]) * y1 / h
                        nn = outw + np.array((0, up * 0.8, 0))
                        nm = [outw * 0.75 + np.array((0, -0.6, 0)) if s0 < 1 else outw] * 2 + [outw if s1 == 1 else outw * 0.75 + np.array((0, 0.65, 0))] * 2
                        nm = [v / np.linalg.norm(v) for v in nm]
                        m.add(P, nm, [(U[0], v0), (U[1], v0), (U[1], v1), (U[0], v1)], [0, 1, 2, 0, 2, 3], layer=3, kind=TEX, occ=255 if y1 > mid_ else 190)
                if open_top:
                    P = [q(a * 0.90, h * 0.98, b * 0.90) for a, b in A[::-1]] + [q(0, h * 1.06, 0)]
                    uv = [(T[2], T[1]), (T[0], T[1]), (T[0], T[3]), (T[2], T[3]), ((T[0] + T[2]) / 2, (T[1] + T[3]) / 2)]
                    idx = [v for e in range(4) for v in (e, (e + 1) % 4, 4)]
                    nm = [np.array((np.sign(p[0] - x) * 0.3, 1, np.sign(p[2] - z) * 0.3)) for p in P[:4]] + [np.array((0, 1., 0))]
                    m.add(P, [v / np.linalg.norm(v) for v in nm], uv, idx, layer=3, kind=TEX)


# ================================================================== made
def clean(m):
    """triangles of no area left out (a sliver an outline can leave)"""
    p, n, t, a, i = m.arrays()
    q = i.reshape(-1, 3)
    ar = np.linalg.norm(np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]]), axis=1)
    q = q[ar > 2e-9]
    use, inv = np.unique(q, return_inverse=True)
    n = n[use] / np.linalg.norm(n[use], axis=1, keepdims=True)
    return p[use], n, t[use], a[use], inv.reshape(-1).astype(np.uint32)


if __name__ == '__main__':
    out = []
    for name, (fn, src, shadow, mid) in PIECES.items():
        row = {'name': name, 'near': f'{name}_near.bin', 'mid': f'{name}_mid.bin', 'size': None, 'shadow': shadow, 'source': src}
        for lo in (False, True):
            m = B()
            m.lo = lo
            fn(m)
            a = clean(m)
            if not lo:
                row['size'] = [round(float(x), 3) for x in np.ptp(a[0], 0)]
            trp1(D / row['mid' if lo else 'near'], a)
        out.append(row)
    (D / 'pieces.json').write_text(json.dumps(out, indent=1))
    sys.exit(0 if check('booths') else 1)
