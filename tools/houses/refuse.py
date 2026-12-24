"""The near rubbish (src/render/refuse.ts; Kobina, 17 Dec 2026: "the rubbish looks like too flat ... add bugs hovering
over the garbage in the dumpster ... and like 2 roaches on the floor where some of the trash are on the floor"), made in
code with the atlas of refusetex.py. Things are thrown in one at a time: each lies on what is under it (a height field,
2 cm cells), a soft one sags onto it, all held inside the skip's walls below its rim (the old heap's bags came through
the steel), then every vertex gets the sky it sees (64 rays: the dark between things is what reads as depth) and
triangles nothing can see are taken out. Out:

  public/textures/refuse.bin   "BIN1" as bins.bin (tools/houses/binpack.py: 40 bytes a vertex; the layer byte 1
                               the fill, which some skips turn round, 2 the litter; the kind byte 3):
                                 0 fill    the skip's rubbish, heaped over its rim
                                 1 heap    the heap of bags beside a skip (its own 2.2 m circle)
                                 2 drum    what is in an oil-drum bin
                                 3 litter  what fell round a skip, on flat ground at y 0 (the page tilts it to the
                                           ground's slope), the most of it before its front (-Z)
                                 4 home bin, 5 its litter: a wheelie full over its rim, its lid up on it
                                           (wheelieopen.py), and what lies round one
  public/textures/pests.bin    "PST1", u32 vertices and indices of four meshes, u32 path points; then each mesh's
                               vertices (64 bytes: float32 position 3, normal 3, anchor 3 + id, anchor's normal 3 +
                               size, u8 r g b a, u8 kind part phase 0), u16 indices (padded to 4); then the roaches'
                               paths, vec4 a point (x, z, when it gets there, when it leaves; s)
                                 0 the flies over the skip, 1 the flies over a heap, 2 the two roaches on the litter,
                                 3 the flies over a home bin (the paths: a skip's two, a home bin's two)
  pipeline/cache/bins/{fill,heap,drumfill,binfill}_mid.bin   the same piles seen from 27 m on: their own height field as a light
                               grid in their own colours, so the change of level moves nothing (BNP1, for binpack.py)

  uv run --no-project --with numpy --with scipy --with trimesh --with embreex --with pillow python tools/houses/refuse.py
  (then tools/houses/binpack.py --geo)
"""
import struct
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image
from scipy.ndimage import gaussian_filter, maximum_filter

import wheelieopen

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/bins'
OUT = ROOT / 'public/textures'
# (refusetex.py's TILES)
TILES = {
    'plastic': (0, 0, 512, 512), 'plaid': (512, 0, 256, 256), 'sack': (768, 0, 256, 256), 'card': (512, 256, 256, 256),
    'news': (768, 256, 256, 256), 'mulch': (0, 512, 512, 256), 'sachet': (512, 512, 256, 128), 'can': (768, 512, 256, 128),
    'foam': (512, 640, 256, 128), 'peel': (768, 640, 256, 128), 'husk': (0, 768, 256, 256), 'rubber': (256, 768, 256, 256),
    'wrap0': (512, 768, 128, 256), 'wrap1': (640, 768, 128, 256), 'wrap2': (768, 768, 128, 256), 'wrap3': (896, 768, 128, 256),
}
rng = np.random.default_rng(1712)
WHITE = (255, 255, 255)
TAU = 2 * np.pi


def tile(name, u, v, pad=5):
    x, y, w, h = TILES[name]
    return np.stack([(x + pad + np.clip(u, 0, 1) * (w - 2 * pad)) / 1024, (y + pad + np.clip(v, 0, 1) * (h - 2 * pad)) / 1024], -1)


class Part:
    """vertices, uvs, a tint (sRGB bytes), gloss (0..255), triangles"""
    def __init__(self, V, T, F, col=WHITE, gloss=40):
        self.V, self.T, self.F = np.asarray(V, float), np.asarray(T, float), np.asarray(F, int)
        self.C = np.tile(np.asarray(col, float), (len(self.V), 1)) if np.ndim(col) == 1 else np.asarray(col, float)
        self.G = np.full(len(self.V), float(gloss))

    def xf(self, M, t=(0, 0, 0)):
        self.V = self.V @ np.asarray(M).T + t
        return self


def join(ps):
    q = Part(np.concatenate([p.V for p in ps]), np.concatenate([p.T for p in ps]), np.zeros((0, 3), int))
    F, o = [], 0
    for p in ps: F.append(p.F + o); o += len(p.V)
    q.F = np.concatenate(F); q.C = np.concatenate([p.C for p in ps]); q.G = np.concatenate([p.G for p in ps])
    return q


def rot(ax, a):
    c, s = np.cos(a), np.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax], float)


def grid(nu, nv, wrap=False):
    F = []
    for i in range(nv - 1):
        for j in range(nu - 1 + wrap):
            a, b = i * nu + j, i * nu + (j + 1) % nu
            F += [(a, a + nu, b), (b, a + nu, b + nu)]
    return np.array(F)


def lumps(V, amp, k=5, f=3.0):
    """a few soft swellings: what is in a bag pushing at it"""
    out = np.zeros(len(V)); n = V / (np.linalg.norm(V, axis=1, keepdims=True) + 1e-9)
    for _ in range(k):
        d = rng.normal(size=3); d /= np.linalg.norm(d)
        out += rng.uniform(-0.6, 1) * np.exp(-f * rng.uniform(0.7, 2.2) * (1 - n @ d) * 2)
    return amp * out


# ------------------------------------------------------------------------------------------------- the things thrown away
BAG = [((26, 26, 29), 0.50), ((46, 70, 122), 0.12), ((214, 214, 208), 0.13), ((44, 84, 56), 0.06), ((132, 40, 36), 0.05), ((86, 70, 52), 0.08), ((150, 128, 150), 0.06)]


def pickc(pal):
    w = np.array([p[1] for p in pal]); c = np.array(pal[rng.choice(len(pal), p=w / w.sum())][0], float)
    return np.clip(c * rng.uniform(0.85, 1.15), 0, 255)


def bag(size, seg=16, skin='plastic', col=None, gloss=None):
    """a tied bag: full and slumped, its neck gathered into pleats, the knot and its frill"""
    n = seg // 2
    a = np.arange(seg) / seg * TAU
    # (from the neck down: how far round, how high)
    prof = [(0.05, 1.02), (0.16, 0.95), (0.40, 0.84), (0.68, 0.68), (0.90, 0.46), (1.0, 0.18), (0.96, -0.12), (0.76, -0.36), (0.40, -0.48)]
    pl, ph = rng.uniform(0.10, 0.17), rng.uniform(0, TAU)
    V, T = [], []
    for k, (r, y) in enumerate(prof):
        w = np.exp(-((k - 2.0) / 1.5) ** 2)
        rr = r * (1 + pl * w * np.cos(n * a + ph) * 1.5)
        V.append(np.stack([np.cos(a) * rr, np.full(seg, y) - 0.05 * w * np.cos(n * a + ph), np.sin(a) * rr], 1))
        R = 0.02 + 0.46 * k / (len(prof) - 1)
        T.append(np.stack([0.5 + R * np.cos(a), 0.5 + R * np.sin(a)], 1))
    V, T = np.concatenate(V), np.concatenate(T)
    V = np.concatenate([V, [[0, -0.5, 0]]]); T = np.concatenate([T, [[0.5, 0.98]]])
    F = [(b, aa, c) for aa, b, c in grid(seg, len(prof), True)]
    last = (len(prof) - 1) * seg
    F += [(last + j, last + (j + 1) % seg, len(V) - 1) for j in range(seg)]
    V = V * (1 + lumps(V, 0.24, 6)[:, None]) * [rng.uniform(0.85, 1.2), rng.uniform(0.62, 0.85), rng.uniform(0.85, 1.2)]
    # (the frill over the knot: a ragged flare)
    m = 8 if seg >= 16 else 5
    b = np.arange(m) / m * TAU + rng.uniform(0, 1)
    top = V[:seg].mean(0); o = len(V)
    ring0 = top + np.stack([np.cos(b) * 0.045, np.full(m, 0.02), np.sin(b) * 0.045], 1)
    fl = rng.uniform(0.12, 0.30, m)
    ring1 = top + np.stack([np.cos(b) * fl, rng.uniform(0.12, 0.34, m), np.sin(b) * fl], 1)
    V = np.concatenate([V, ring0, ring1]); T = np.concatenate([T, np.tile([0.2, 0.2], (m, 1)) + 0.02 * rng.random((m, 2)), np.stack([0.2 + 0.1 * np.cos(b), 0.2 + 0.1 * np.sin(b)], 1)])
    F += [tuple(t) for t in grid(m, 2, True) + o]
    if skin == 'plastic': T = tile('plastic', *(0.5 + (T - 0.5) @ rot('z', rng.uniform(0, TAU))[:2, :2].T * 0.98).T)
    else: T = tile(skin, *T.T)
    col = pickc(BAG) if col is None else col
    p = Part(V, T, F, col, rng.uniform(120, 190) if gloss is None else gloss)
    return p.xf(rot('y', rng.uniform(0, TAU)) @ rot('x', abs(rng.normal(0, 0.75))) * size)


def sack(L, skin):
    """a stuffed woven sack or checked bag lying down: a pillow, its ends drawn in"""
    nu, nv = 15, 9
    u, v = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(-1, 1, nv))
    k = np.clip((1 - np.abs(u) ** 5) * (1 - np.abs(v) ** 4), 0, 1) ** 0.42
    out = []
    bump = gaussian_filter(rng.normal(size=(nv, nu)), 1.3) * 0.5
    for s in (1, -1):
        V = np.stack([u * (1 - 0.05 * v * v), s * k * (0.30 + bump * 0.22), v * 0.60 * (1 - 0.10 * u * u)], -1).reshape(-1, 3)
        F = grid(nu, nv)
        out.append(Part(V, tile(skin, (u.ravel() + 1) / 2, (v.ravel() + 1) / 2), F if s > 0 else F[:, ::-1], np.array(WHITE) * rng.uniform(0.82, 1), 50))
    return join(out).xf(rot('y', rng.uniform(0, TAU)) @ rot('x', rng.normal(0, 0.25)) * L / 2)


def sheet(w, h, name, nu=6, nv=6, curl=0.12, crump=0.02, col=WHITE, gloss=20, uv=(0, 0, 1, 1)):
    """a flat thing not quite flat: paper, a wrapper, a torn piece of board, two-sided"""
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
    a, c = rng.uniform(0, TAU), rng.uniform(-1, 1)
    d = (u - 0.5) * np.cos(a) + (v - 0.5) * np.sin(a)
    y = curl * c * d * d * 4 * max(w, h) + gaussian_filter(rng.normal(size=(nv, nu)), 0.7) * crump
    V = np.stack([(u - 0.5) * w, y, (v - 0.5) * h], -1).reshape(-1, 3)
    return Part(V, tile(name, uv[0] + u.ravel() * (uv[2] - uv[0]), uv[1] + v.ravel() * (uv[3] - uv[1])), grid(nu, nv), col, gloss).xf(rot('y', rng.uniform(0, TAU)))


def box(w, h, d, crush=0.12):
    """a cardboard box: crushed corners, its flaps open"""
    P = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * [w / 2, h / 2, d / 2]
    P += rng.normal(0, crush, P.shape) * min(w, h, d) * [1, 0.8, 1]
    q = [(0, 1, 3, 2), (5, 4, 6, 7), (4, 0, 2, 6), (1, 5, 7, 3), (0, 4, 5, 1)]
    out = []
    def quad(c, shade=1.0, uv=(0, 0, 1, 1)):
        out.append(Part(c, tile('card', np.array([uv[0], uv[2], uv[2], uv[0]]), np.array([uv[3], uv[3], uv[1], uv[1]])), [(0, 1, 2), (0, 2, 3)], np.array(WHITE) * shade, 12))
    for f in q: quad(P[list(f)], rng.uniform(0.85, 1))
    for a, b, m in ((2, 3, -1), (7, 6, 1)):
        ea, eb = P[a], P[b]; n = np.array([m, 0.35 + rng.uniform(-0.6, 0.9), 0.0]); n /= np.linalg.norm(n)
        quad([ea, eb, eb + n * w * 0.46, ea + n * w * 0.46], 0.92, (0, 0.1, 1, 0.45))
    quad([P[0] * [0.97, 0.2, 0.97], P[1] * [0.97, 0.2, 0.97], P[5] * [0.97, 0.2, 0.97], P[4] * [0.97, 0.2, 0.97]], 0.35)
    return join(out).xf(rot('y', rng.uniform(0, TAU)) @ rot('x', rng.normal(0, 0.35)) @ rot('z', rng.normal(0, 0.35)))


def lathe(prof, seg, name, uvf, col=WHITE, gloss=60, cap=None):
    a = np.linspace(0, TAU, seg + 1)
    V = np.concatenate([np.stack([np.cos(a) * r, np.full(seg + 1, y), np.sin(a) * r], 1) for r, y in prof])
    T = np.concatenate([tile(name, a / TAU, np.full(seg + 1, uvf(k / max(1, len(prof) - 1)))) for k in range(len(prof))])
    ps = [Part(V, T, [(b, aa, c) for aa, b, c in grid(seg + 1, len(prof))], col, gloss)]
    return join(ps)


def can():
    p = lathe([(0.004, 0), (0.026, 0), (0.033, 0.008), (0.033, 0.105), (0.027, 0.115), (0.004, 0.113)], 10, 'can', lambda t: np.clip((t - 0.2) / 0.6, 0, 1), np.array([(255, 255, 255), (120, 255, 120), (255, 225, 150), (130, 150, 255)][rng.integers(4)]), 200)
    d = 1 - rng.uniform(0, 0.55) * np.exp(-((p.V[:, 1] - 0.055) / 0.03) ** 2) * (p.V[:, 0] > 0)
    p.V[:, 0] *= d; p.V[:, 1] -= 0.057
    return p.xf(rot('y', rng.uniform(0, TAU)) @ rot('x', np.pi / 2 + rng.normal(0, 0.1)))


def bottle():
    c = [(196, 216, 226), (120, 168, 120), (188, 208, 226), (150, 110, 70)][rng.integers(4)]
    b = lathe([(0.004, 0), (0.030, 0.002), (0.034, 0.02), (0.031, 0.07), (0.034, 0.12), (0.033, 0.155), (0.014, 0.195), (0.013, 0.21)], 9, 'plastic', lambda t: 0.1 + 0.6 * t, np.array(c), 225)
    cap_ = lathe([(0.016, 0.205), (0.016, 0.222), (0.002, 0.222)], 7, 'plastic', lambda t: 0.5, np.array([(40, 80, 170), (190, 40, 40), (235, 235, 235)][rng.integers(3)]), 120)
    label = lathe([(0.0335, 0.072), (0.0350, 0.118)], 9, f'wrap{rng.integers(4)}', lambda t: 0.3 + 0.35 * t, WHITE, 120)
    p = join([b, cap_, label]); p.V[:, 1] -= 0.11; p.V[:, 0] *= rng.uniform(0.55, 1)
    return p.xf(rot('y', rng.uniform(0, TAU)) @ rot('x', np.pi / 2 + rng.normal(0, 0.12)) * rng.uniform(1.0, 1.35))


def ball(r, name, squash=1.0, crump=0.18, col=WHITE, gloss=14, sub=1):
    """a crumpled ball, a husk, a fruit"""
    m = trimesh.creation.icosphere(subdivisions=sub)
    V = m.vertices * (1 + rng.normal(0, crump, (len(m.vertices), 1))) * [r, r * squash, r]
    n = m.vertices
    return Part(V, tile(name, 0.5 + 0.45 * n[:, 0], 0.5 + 0.45 * n[:, 2]), m.faces, col, gloss).xf(rot('y', rng.uniform(0, TAU)) @ rot('x', rng.uniform(0, TAU)))


def husk():
    """half a coconut's husk, opened: the fibre outside, its pale bowl in"""
    r = rng.uniform(0.085, 0.12); seg = 11
    a = np.arange(seg) / seg * TAU; out = []
    rag = 1 + rng.normal(0, 0.05, seg)
    for k, (prof, col, name) in enumerate((([(1.0, 0.0), (0.86, -0.5), (0.5, -0.86), (0.03, -0.98)], (235, 235, 225), 'husk'), ([(1.0, 0.0), (0.78, 0.0), (0.6, -0.42), (0.03, -0.62)], (255, 250, 235), 'foam'))):
        V = np.concatenate([np.stack([np.cos(a) * q * rag, np.full(seg, y), np.sin(a) * q * rag * 1.2], 1) for q, y in prof]) * r
        T = np.concatenate([tile(name, (np.arange(seg) % 8) / 8 * 0.9 + 0.05, np.full(seg, j / 3)) for j in range(4)])
        F = grid(seg, 4, True)
        out.append(Part(V, T, F if k == 0 else F[:, ::-1], np.array(col) * (1 if k == 0 else 0.86), 25))
    return join(out).xf(rot('y', rng.uniform(0, TAU)) @ rot('x', rng.normal(0, 0.7) + (np.pi if rng.random() < 0.4 else 0)))


def foam():
    """a takeaway pack, open on its hinge"""
    w = 0.2; out = []
    for s, tilt in ((1, 0.0), (-1, rng.uniform(0.3, 1.6))):
        r0 = np.array([[0, 0, -1], [1, 0, -1], [1, 0, 1], [0, 0, 1]], float) * [w, 1, w / 2]
        r1 = np.array([[0.14, -0.045, -0.36], [0.86, -0.045, -0.36], [0.86, -0.045, 0.36], [0.14, -0.045, 0.36]]) * [w, 1, w]
        V = np.concatenate([r0, r1]); F = [(0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7), (4, 5, 6), (4, 6, 7)]
        p = Part(V, tile('foam', 0.5 * (s < 0) + V[:, 0] / w * 0.5, V[:, 2] / w + 0.5), F, WHITE, 30)
        if s < 0: p.xf(rot('y', np.pi)).xf(rot('z', -tilt))
        out.append(p)
    return join(out).xf(rot('y', rng.uniform(0, TAU)))


def peel():
    """a banana's skin: four strips off one end"""
    out = []
    for k in range(4):
        L, n = rng.uniform(0.075, 0.11), 5
        s = np.linspace(0, 1, n); a = k * TAU / 4 + rng.normal(0, 0.25)
        y = 0.018 * np.sin(s * np.pi) * rng.uniform(0.4, 1.2) + 0.006; wd = 0.013 * np.sin(np.clip(s * 1.05 + 0.12, 0, 1) * np.pi) + 0.003
        c = np.stack([np.cos(a + s * 0.5) * s * L, y, np.sin(a + s * 0.5) * s * L], 1); side = np.stack([-np.sin(a + s * 0.5), 0 * s, np.cos(a + s * 0.5)], 1)
        V = np.concatenate([c - side * wd[:, None], c + [0, 0.005, 0], c + side * wd[:, None]])
        T = tile('peel', np.tile(0.1 + 0.8 * s, 3), np.repeat([0.2, 0.4, 0.6], n) + 0.05 * k)
        out.append(Part(V, T, grid(n, 3), WHITE, 70))
    return join(out)


def tyre():
    R, r = 0.23, 0.085; sg, rg = 20, 9
    a, b = np.meshgrid(np.linspace(0, TAU, sg + 1), np.linspace(-np.pi * 0.86, np.pi * 0.86, rg))
    V = np.stack([np.cos(a) * (R + r * np.cos(b)), r * 1.05 * np.sin(b), np.sin(a) * (R + r * np.cos(b))], -1).reshape(-1, 3)
    return Part(V, tile('rubber', (a.ravel() / TAU * 3) % 1.0001, (b.ravel() / np.pi / 0.86 + 1) / 2), grid(sg + 1, rg), WHITE, 45)


def bucket():
    c = np.array([(40, 92, 170), (200, 60, 50), (60, 140, 90)][rng.integers(3)])
    p = join([lathe([(0.105, 0), (0.15, 0.27), (0.16, 0.275), (0.16, 0.29), (0.146, 0.285), (0.10, 0.012), (0.003, 0.01)], 14, 'plastic', lambda t: 0.1 + 0.8 * t, c, 110)])
    p.V[:, 1] -= 0.14
    return p.xf(rot('y', rng.uniform(0, TAU)) @ rot('x', rng.uniform(0.9, 1.9)))


def rag(w, h, col):
    return sheet(w, h, 'plastic', 12, 12, 0.0, 0.05, col, 150, (0.1, 0.1, 0.9, 0.9))


# ------------------------------------------------------------------------------------------------------------- the throwing
CELL = 0.02


class Pile:
    def __init__(self, hx, hz, base, walls=None):
        """`base(x, z)` the height things first land on; `walls`: (hx, hz, rim) things stay inside below the rim"""
        self.hx, self.hz, self.walls = hx, hz, walls
        self.nx, self.nz = int(2 * hx / CELL) + 1, int(2 * hz / CELL) + 1
        self.X, self.Z = np.meshgrid(np.linspace(-hx, hx, self.nx), np.linspace(-hz, hz, self.nz))
        self.H = base(self.X, self.Z); self.parts = []

    def at(self, x, z, H=None):
        H = self.H if H is None else H
        i = np.clip(np.round((np.asarray(x) + self.hx) / CELL).astype(int), 0, self.nx - 1); j = np.clip(np.round((np.asarray(z) + self.hz) / CELL).astype(int), 0, self.nz - 1)
        return H[j, i]

    def stamp(self, p):
        a, b, c = (p.V[p.F[:, k]] for k in range(3))
        n = 9
        for i in range(n + 1):
            for j in range(n + 1 - i):
                q = (a * i + b * j + c * (n - i - j)) / n
                I = np.round((q[:, 0] + self.hx) / CELL).astype(int); J = np.round((q[:, 2] + self.hz) / CELL).astype(int)
                ok = (I >= 0) & (I < self.nx) & (J >= 0) & (J < self.nz)
                np.maximum.at(self.H, (J[ok], I[ok]), q[ok, 1])

    def hold(self, p):
        if not self.walls: return
        wx, wz, rim = self.walls
        # (inside the walls below the rim; above it they may lean a little over, the more the higher)
        o = np.clip((p.V[:, 1] - rim - 0.02) / 0.12, 0, 1) * 0.16
        p.V[:, 0] = np.clip(p.V[:, 0], -wx - o, wx + o); p.V[:, 2] = np.clip(p.V[:, 2], -wz - o, wz + o)

    def drop(self, p, x, z, sink=0.1, soft=0.0, tilt=True, rest=None):
        """lie it at (x, z): turned to the slope there, let down till it touches, then `sink` of its height more; a
        soft one's underside takes the shape of what it lies on"""
        if tilt:
            e = 0.1; gx = (self.at(x + e, z) - self.at(x - e, z)) / (2 * e); gz = (self.at(x, z + e) - self.at(x, z - e)) / (2 * e)
            n = np.array([-np.clip(gx, -0.9, 0.9), 1, -np.clip(gz, -0.9, 0.9)]); n /= np.linalg.norm(n)
            ax = np.cross([0, 1, 0], n); s = np.linalg.norm(ax)
            if s > 1e-4:
                ax /= s; K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); p.xf(np.eye(3) + s * K + (1 - n[1]) * K @ K)
        p.V += [x, 0, z]
        self.hold(p)
        if self.walls:
            wx, wz, _ = self.walls; p.V[:, 0] = np.clip(p.V[:, 0], -wx - 0.1, wx + 0.1); p.V[:, 2] = np.clip(p.V[:, 2], -wz - 0.1, wz + 0.1)
        under = self.at(p.V[:, 0], p.V[:, 2]); gap = p.V[:, 1] - under
        hgt = np.ptp(p.V[:, 1])
        # (let down till a good part of its underside is on something, not till its first corner is: the rest goes into what
        # is soft under it, and nothing stands on a point with air below)
        lowv = p.V[:, 1] < p.V[:, 1].min() + 0.45 * hgt + 0.004
        p.V[:, 1] -= np.quantile(gap[lowv], rest if rest is not None else 0.5 if soft else 0.36) + sink * hgt
        if soft:
            d = under - 0.004 - p.V[:, 1]; p.V[:, 1] += np.where(d > 0, d * soft, 0)
        self.hold(p)
        self.stamp(p); self.parts.append(p)
        return p

    def low(self, target, rx, rz, k=14):
        """of a few places, the one farthest under where the pile's top should be"""
        c = [(rng.uniform(-rx, rx), rng.uniform(-rz, rz)) for _ in range(k)]
        return min(c, key=lambda q: float(self.at(*q) - target(*q)))

    def rough(self, x, z, r):
        a = np.arange(8) / 8 * TAU; return float(np.ptp(self.at(np.r_[x, x + r * np.cos(a)], np.r_[z, z + r * np.sin(a)])))

    def full(self, q, target, by=0.02):
        return float(self.at(*q) - target(*q)) > by


def mound(pile, n=(30, 18), shade=(150, 138, 125)):
    """what lies between the things: the pile's base as a rough skin"""
    nx, nz = n; x, z = np.meshgrid(np.linspace(-pile.hx, pile.hx, nx), np.linspace(-pile.hz, pile.hz, nz))
    y = pile.at(x, z) + gaussian_filter(rng.normal(size=x.shape), 0.6) * 0.03
    V = np.stack([x, y, z], -1).reshape(-1, 3)
    p = Part(V, tile('mulch', (x.ravel() / pile.hx + 1) / 2, (z.ravel() / pile.hz + 1) / 2), grid(nx, nz), shade, 60)
    pile.parts.insert(0, p)
    return p


SKY = None
def sky(n=64):
    global SKY
    if SKY is None:
        i = np.arange(n) + 0.5; y = i / n; a = i * 2.399963; r = np.sqrt(1 - y * y)
        SKY = np.stack([np.cos(a) * r, y, np.sin(a) * r], 1)
    return SKY


def finish(parts, occluders=(), ground=None, cull=True):
    """one mesh: normals, the sky each vertex sees, what nothing sees taken out"""
    m = join(parts)
    # (wound so every face's outside is up or out of its own thing: the material is two-sided, so only the normal's side matters)
    fn = np.cross(m.V[m.F[:, 1]] - m.V[m.F[:, 0]], m.V[m.F[:, 2]] - m.V[m.F[:, 0]])
    good = np.linalg.norm(fn, axis=1) > 1e-9; m.F, fn = m.F[good], fn[good]
    N = np.zeros_like(m.V)
    for k in range(3): np.add.at(N, m.F[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    S = sky()
    tri = [trimesh.Trimesh(m.V, m.F, process=False), *occluders]
    if ground is not None: tri.append(trimesh.Trimesh([[-9, ground, -9], [9, ground, -9], [9, ground, 9], [-9, ground, 9]], [(0, 1, 2), (0, 2, 3)], process=False))
    ray = trimesh.util.concatenate(tri).ray
    def seen(P, off=0.006):
        hit = np.zeros((len(P), len(S)), bool)
        for j, d in enumerate(S): hit[:, j] = ray.intersects_any(P + d * off + [0, 0.002, 0], np.tile(d, (len(P), 1)))
        return ~hit
    if cull:
        a, b, c = (m.V[m.F[:, k]] for k in range(3)); keep = np.zeros(len(m.F), bool)
        for w in ((1 / 3, 1 / 3, 1 / 3), (0.8, 0.1, 0.1), (0.1, 0.8, 0.1), (0.1, 0.1, 0.8), (0.45, 0.45, 0.1), (0.45, 0.1, 0.45), (0.1, 0.45, 0.45)):
            todo = ~keep; keep[todo] |= seen(a[todo] * w[0] + b[todo] * w[1] + c[todo] * w[2]).any(1)
        m.F = m.F[keep]
        used = np.unique(m.F); at = np.full(len(m.V), -1); at[used] = np.arange(len(used))
        m.F = at[m.F]; m.V, m.T, m.C, m.G, N = m.V[used], m.T[used], m.C[used], m.G[used], N[used]
    v = seen(m.V)
    cosw = np.clip(np.abs(N @ S.T), 0.15, 1)
    m.AO = np.clip((v * cosw).sum(1) / cosw.sum(1) * 1.12, 0.04, 1)
    m.N = N
    return m


def pack(ms, layers):
    head, body = bytearray(b'BIN1' + struct.pack('<I', len(ms))), bytearray()
    for m, layer in zip(ms, layers):
        assert len(m.V) < 65536
        head += struct.pack('<II', len(m.V), m.F.size)
        v = np.zeros(len(m.V), np.dtype([('p', '<f4', 3), ('n', '<f4', 3), ('t', '<f4', 2), ('a', 'u1', 8)]))
        v['p'], v['n'], v['t'] = m.V, m.N, m.T
        v['a'][:, 0] = layer; v['a'][:, 1] = 3; v['a'][:, 2] = np.round(255 * m.AO); v['a'][:, 3] = np.clip(m.G, 0, 255); v['a'][:, 4:7] = np.clip(m.C, 0, 255)
        body += v.tobytes() + m.F.astype(np.uint16).tobytes()
        while len(body) % 4: body += b'\0'
    return bytes(head + body)


ATLAS = np.asarray(Image.open(OUT / 'refuse_albedo.webp').convert('RGB').resize((128, 128), Image.BOX), float)


def mid(pile, m, n, name, floor=None, dz=0.0):
    """the pile from far: its height field as a light grid in its own colours (BNP1); moved `dz` ahead as it is written"""
    from scipy.spatial import cKDTree
    nx, nz = n; x, z = np.meshgrid(np.linspace(-pile.hx, pile.hx, nx), np.linspace(-pile.hz, pile.hz, nz))
    H = gaussian_filter(pile.H, 0.8); y = pile.at(x, z, H)
    P = np.stack([x, y, z], -1).reshape(-1, 3)
    tx = ATLAS[np.clip((m.T[:, 1] * 128).astype(int), 0, 127), np.clip((m.T[:, 0] * 128).astype(int), 0, 127)] / 255
    c = m.C * tx
    # (each point its nearest thing's own colour, not a mix of three: from 27 m it is still bags and boxes, not a smear)
    t = m.F[cKDTree(m.V[m.F].mean(1)).query(P)[1]]
    C, G = c[t].mean(1), m.G[t].mean(1); A = m.AO[t].mean(1)
    # (and darker where it lies lower than what is round it)
    A = A * np.clip(1 - 5.5 * (gaussian_filter(pile.H, 5) - H)[np.round((P[:, 2] + pile.hz) / CELL).astype(int).clip(0, pile.nz - 1), np.round((P[:, 0] + pile.hx) / CELL).astype(int).clip(0, pile.nx - 1)], 0.15, 1)
    F = grid(nx, nz)
    if floor is not None: F = F[(P[F][:, :, 1] > floor).any(1)]; P[:, 1] = np.where(P[:, 1] <= floor, floor - 0.05, P[:, 1])
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for j in range(3): np.add.at(N, F[:, j], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    used = np.unique(F); at = np.full(len(P), -1); at[used] = np.arange(len(used)); F = at[F]; P[:, 2] += dz
    with open(DIR / f'{name}.bin', 'wb') as f:
        f.write(b'BNP1' + struct.pack('<II', len(used), F.size) + P[used].astype('<f4').tobytes() + N[used].astype('<f4').tobytes())
        for i in used: f.write(struct.pack('<6B2x', *np.clip(C[i], 0, 255).astype(int), 2, int(G[i] * 0.5), int(255 * A[i])))
        f.write(F.astype('<u4').tobytes())
    print(f'  {name}: {len(F)} triangles')


def bng(path):
    b = path.read_bytes(); nv, ni = struct.unpack('<II', b[4:12])
    return trimesh.Trimesh(np.frombuffer(b, np.float32, nv * 3, 12).reshape(-1, 3), np.frombuffer(b, np.uint32, ni, 12 + nv * 32).reshape(-1, 3), process=False)


SMALL = {
    'sachet': lambda: sheet(0.17, 0.10, 'sachet', 5, 4, 0.2, 0.02, WHITE, 190), 'wrap': lambda: sheet(0.10, 0.17, f'wrap{rng.integers(4)}', 4, 6, 0.3, 0.018, WHITE, 170),
    'can': can, 'bottle': bottle, 'foam': foam, 'peel': peel, 'husk': husk, 'paper': lambda: ball(rng.uniform(0.04, 0.07), 'news', 0.8, 0.2, sub=1),
    'news': lambda: sheet(0.36, 0.46, 'news', 8, 9, 0.18, 0.05), 'card': lambda: sheet(rng.uniform(0.25, 0.5), rng.uniform(0.2, 0.36), 'card', 5, 5, 0.1, 0.018, np.array(WHITE) * 0.95),
    'fruit': lambda: ball(rng.uniform(0.03, 0.05), 'peel', 0.9, 0.06, np.array([(255, 190, 120), (255, 255, 255), (190, 220, 120)][rng.integers(3)]), 90),
    'minibag': lambda: bag(rng.uniform(0.06, 0.10), 12),
}


# (how far out each flat thing reaches, m)
FLAT = {'sachet': 0.09, 'wrap': 0.09, 'news': 0.24, 'card': 0.2, 'foam': 0.12}


def throw(pile, what, rx, rz, target, sink=0.08):
    for name, n in what:
        for _ in range(n):
            flat = name in FLAT
            for _t in range(30):
                x, z = pile.low(target, rx, rz, 3)
                # (a flat thing lies where it is fairly level: on a steep side it would hang there like a sign)
                if not flat or pile.rough(x, z, FLAT[name]) < 0.45 * FLAT[name]: break
            else: continue
            if pile.full((x, z), target, 0.10): continue
            p = SMALL[name]()
            pile.drop(p, x, z, sink, 0.85 if name in ('sachet', 'wrap', 'news', 'minibag', 'peel', 'card') else 0.0)


def skip_fill():
    wx, wz, rim = 1.585, 0.845, 1.573
    crown = lambda x, z: rim + 0.02 + 0.40 * np.clip(1 - (np.abs(x - 0.15) / 1.75) ** 2.2, 0, 1) * np.clip(1 - (np.abs(z) / 1.05) ** 2.2, 0, 1) + 0.07 * np.sin(3.1 * x + 0.7) * np.cos(2.3 * z)
    P = Pile(1.8, 1.1, lambda x, z: np.where((np.abs(x) < wx) & (np.abs(z) < wz), crown(x, z) - 0.36, 0.0), (wx, wz, rim))
    keep = P.hx, P.hz
    P.hx, P.hz = wx, wz; big = P.H; nx, nz = P.nx, P.nz
    # (the skin only inside the walls)
    x, z = np.meshgrid(np.linspace(-wx, wx, 34), np.linspace(-wz, wz, 18)); P.hx, P.hz = keep
    y = P.at(np.clip(x, -wx + 0.03, wx - 0.03), np.clip(z, -wz + 0.03, wz - 0.03)) + gaussian_filter(rng.normal(size=x.shape), 0.6) * 0.04
    P.parts.append(Part(np.stack([x, y, z], -1).reshape(-1, 3), tile('mulch', (x.ravel() / wx + 1) / 2, (z.ravel() / wz + 1) / 2), grid(34, 18), (165, 150, 135), 60))
    rx, rz = 1.38, 0.66
    for L, skin in ((0.92, 'sack'), (0.86, 'plaid')): P.drop(sack(L, skin), *P.low(crown, 1.1, 0.5), 0.2, 0.8)
    for k in range(30): P.drop(bag(rng.uniform(0.19, 0.29)), *P.low(crown, rx, rz), 0.10, 0.85)
    P.drop(tyre().xf(rot('x', 0.5)), 0.95, -0.30, 0.18, 0)
    for s in ((0.5, 0.32, 0.36), (0.38, 0.24, 0.3), (0.46, 0.18, 0.34)): P.drop(box(*s), *P.low(crown, 1.2, 0.5), 0.22)
    P.drop(bucket(), -1.02, 0.28, 0.2)
    P.drop(sack(0.74, 'plaid'), -0.55, -0.36, 0.2, 0.8); P.drop(sack(0.8, 'sack'), 0.35, 0.30, 0.2, 0.8)
    for k in range(26):
        q = P.low(crown, 1.43, 0.70)
        if not P.full(q, crown, -0.05): P.drop(bag(rng.uniform(0.13, 0.22)), *q, 0.08, 0.85)
    # (over the rim: a bag's torn film and a flattened box hanging out over the front and an end)
    for (x0, z0, w, h, col, nm) in ((-0.9, -0.86, 0.5, 0.62, (30, 30, 33), 'plastic'), (0.5, 0.87, 0.42, 0.5, (205, 206, 200), 'plastic'), (0.72, -0.88, 0.5, 0.5, (235, 235, 235), 'card')):
        nu, nv = 9, 12; u, v = np.meshgrid(np.linspace(-0.5, 0.5, nu), np.linspace(0, 1, nv)); s = np.sign(z0)
        d = v * h; o = 0.99 if s < 0 else 0.99                     # (the wall's outer face)
        run = np.array([(abs(z0) - 0.24, rim + 0.13), (abs(z0) - 0.02, rim + 0.035), (o + 0.012, rim + 0.02), (o + 0.028, rim - 0.06), (o + 0.02, rim - h)])
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(run, axis=0), axis=1))]; t = v * (L[3] + h * (0.45 + 0.2 * np.sin(5 * u + x0)) )
        zz, yy = np.interp(t, L, run[:, 0]), np.interp(t, L, run[:, 1])
        fold = 0.012 * np.sin(u * 26 + 2 * v) * (v > 0.35) * (nm == 'plastic')
        V = np.stack([x0 + u * w * (1 - 0.18 * v * (nm == 'plastic')), yy + 0.004 * rng.normal(size=u.shape), s * (zz + np.abs(fold))], -1).reshape(-1, 3)
        P.parts.append(Part(V, tile(nm, u.ravel() + 0.5, v.ravel()), grid(nu, nv), col, 150 if nm == 'plastic' else 12))
    throw(P, (('card', 6), ('news', 3), ('foam', 4), ('husk', 8), ('minibag', 8), ('bottle', 14), ('sachet', 17), ('wrap', 15), ('can', 8), ('paper', 7), ('peel', 7), ('fruit', 7)), 1.42, 0.72, crown)
    m = finish(P.parts, [bng(DIR / 'skip_geo.bin')])
    return P, m


def heap():
    R = 1.02
    top = lambda x, z: 0.46 * np.clip(1 - (np.hypot(x, z) / 1.12) ** 1.8, 0, 1)
    P = Pile(1.3, 1.3, lambda x, z: np.clip(top(x, z) - 0.2, 0, 1))
    a, r = np.meshgrid(np.arange(20) / 20 * TAU, np.array([0.02, 0.3, 0.52, 0.72, 0.90]))
    rr = r * (1 + 0.12 * np.sin(3 * a + 1) * (r > 0.5) + rng.normal(0, 0.04, r.shape) * (r > 0.5))
    x, z = np.cos(a) * rr, np.sin(a) * rr; y = P.at(x, z) + 0.012 - 0.05 * (r > 0.85)
    P.parts.append(Part(np.stack([x, y, z], -1).reshape(-1, 3), tile('mulch', 0.5 + x.ravel() / 2.6, 0.5 + z.ravel() / 2.6), grid(20, 5, True)[:, ::-1], (150, 136, 120), 40))
    for k in range(20): P.drop(bag(rng.uniform(0.15, 0.25)), *P.low(lambda x, z: top(x, z) + (9 if np.hypot(x, z) > 0.82 else 0) * -1, 0.82, 0.82, 22), 0.06, 0.9)
    P.drop(sack(0.8, 'sack'), -0.35, -0.5, 0.05, 0.85); P.drop(box(0.42, 0.26, 0.32), 0.5, -0.45, 0.1)
    def inside(x, z): return top(x, z) - (9 if np.hypot(x, z) > R else 0)
    throw(P, (('card', 3), ('news', 1), ('foam', 3), ('husk', 5), ('minibag', 5), ('bottle', 7), ('sachet', 9), ('wrap', 8), ('can', 4), ('paper', 3), ('peel', 4), ('fruit', 3)), 1.0, 1.0, inside, 0.06)
    for nm, n in (('minibag', 4), ('sachet', 4), ('wrap', 4), ('bottle', 3), ('can', 2), ('husk', 2), ('paper', 2), ('peel', 2)):
        for k in range(n):
            for _t in range(60):
                a, q = rng.uniform(0, TAU), rng.uniform(0.86, 1.04); x, z = np.cos(a) * q, np.sin(a) * q
                if P.rough(x, z, 0.08) < 0.03 and P.at(x, z) < 0.012: break
            else: continue
            P.drop(SMALL[nm](), x, z, 0, 0.9, False, 0.1)
    P.parts += crumbs(P, 150, lambda: (lambda a, q: (np.cos(a) * q, np.sin(a) * q))(rng.uniform(0, TAU), 0.84 + abs(rng.normal(0, 0.12))))
    return P, finish(P.parts, ground=-0.01)


def crumbs(P, n, spot):
    """torn bits, peelings, ash on the ground, thick by the pile and thinning out"""
    cr = []
    for k in range(n):
        x, z = spot(); r = rng.uniform(0.008, 0.026); a = np.sort(rng.uniform(0, TAU, 5)); y = P.at(x, z)
        if y > 0.05: continue
        c = np.stack([x + np.cos(a) * r, y + 0.003 + rng.uniform(0, 0.006, 5), z + np.sin(a) * r * rng.uniform(0.4, 1)], 1)
        u0, v0 = rng.uniform(0.05, 0.9, 2)
        cr.append(Part(c, tile('mulch', u0 + np.cos(a) * 0.03, v0 + np.sin(a) * 0.06), [(0, 2, 1), (0, 3, 2), (0, 4, 3)], np.array(WHITE) * rng.uniform(0.7, 1.15), 25))
    return cr


def drumfill():
    R = 0.272; rim = 0.88
    top = lambda x, z: rim - 0.10 + 0.12 * (1 - (np.hypot(x, z) / 0.3) ** 2)
    P = Pile(0.32, 0.32, lambda x, z: np.where(np.hypot(x, z) < R, top(x, z) - 0.10, 0))
    def drop(p, x, z, *a):
        q = P.drop(p, x, z, *a); r = np.hypot(q.V[:, 0], q.V[:, 2]); lim = np.where(q.V[:, 1] < rim + 0.02, R, R + 0.07)
        k = np.minimum(1, lim / np.maximum(r, 1e-6)); q.V[:, 0] *= k; q.V[:, 2] *= k
    a, r = np.meshgrid(np.arange(14) / 14 * TAU, np.array([0.005, 0.14, R])); x, z = np.cos(a) * r, np.sin(a) * r
    P.parts.append(Part(np.stack([x, P.at(x * 0.95, z * 0.95), z], -1).reshape(-1, 3), tile('mulch', 0.5 + x.ravel(), 0.5 + z.ravel()), grid(14, 3, True)[:, ::-1], (150, 136, 120), 40))
    for s, x, z in ((0.14, -0.10, 0.06), (0.13, 0.11, -0.08), (0.12, 0.08, 0.13), (0.11, -0.07, -0.14)): drop(bag(s, 16), x, z, 0.2, 0.85)
    for nm in ('bottle', 'husk', 'sachet', 'can', 'wrap', 'sachet', 'peel', 'foam', 'wrap', 'paper', 'fruit', 'sachet'):
        a, r = rng.uniform(0, TAU), 0.2 * np.sqrt(rng.random()); drop(SMALL[nm](), np.cos(a) * r, np.sin(a) * r, 0.08, 0.5)
    s = np.arange(24) / 24 * TAU; wall = trimesh.Trimesh(np.concatenate([np.stack([np.cos(s) * 0.285, np.full(24, y), np.sin(s) * 0.285], 1) for y in (0.3, rim)]), grid(24, 2, True), process=False)
    return P, finish(P.parts, [wall])


def litter():
    """what fell round the skip: on the ground, the skip itself kept clear; returns the lanes' height field too"""
    sx, sz = 1.70, 0.99
    P = Pile(2.5, 2.2, lambda x, z: 0 * x)
    def spot(front):
        while True:
            if front: x, z = rng.uniform(-1.75, 1.75), -sz - 0.10 - abs(rng.normal(0, 0.36))
            else:
                # (the ends, none behind: the other side may be a drain or a wall, src/gen/wasteBins.ts litterSide)
                x, z = rng.uniform(-2.1, 2.1), rng.uniform(-1.5, 0.6)
                if abs(x) < sx + 0.1 and abs(z) < sz + 0.1: continue
            if z > -2.0: return x, z
    def put(p, x, z, soft=0.9):
        q = P.drop(p, x, z, 0.0, soft, False, 0.12)
        # (none of it into the skip's foot)
        inx, inz = np.abs(q.V[:, 0]) < sx, np.abs(q.V[:, 2]) < sz
        bad = inx & inz; q.V[bad, 2] = np.sign(z) * (sz + 0.004) if abs(z) > sz else q.V[bad, 2]
        if abs(z) <= sz: q.V[bad, 0] = np.sign(x) * (sx + 0.004)
    put(bag(0.23, col=np.array((26, 26, 29))), -1.12, -1.24); put(bag(0.17, col=np.array((208, 208, 202))), -0.74, -1.18); put(bag(0.15, col=np.array((46, 70, 122))), 1.42, -1.2)
    put(SMALL['card'](), 0.55, -1.3); put(sheet(0.55, 0.4, 'card', 6, 5, 0.06, 0.012), 1.0, -1.5); put(SMALL['news'](), -0.2, -1.62)
    for nm, n, f in (('sachet', 13, 0.75), ('wrap', 9, 0.75), ('bottle', 5, 0.8), ('can', 4, 0.8), ('peel', 5, 0.9), ('husk', 4, 0.8), ('paper', 4, 0.7), ('foam', 3, 0.9), ('fruit', 5, 0.9), ('news', 1, 0.0), ('card', 1, 0.0)):
        for k in range(n):
            for _t in range(80):
                q = spot(rng.random() < f)
                # (on clear ground, or a light flat thing on a flat thing: nothing balanced on a bottle)
                if P.rough(*q, 0.10) < (0.02 if nm in FLAT else 0.008): break
            else: continue
            put(SMALL[nm](), *q)
    P.parts += crumbs(P, 420, lambda: spot(rng.random() < 0.72))
    for p in P.parts: p.V[:, 1] = np.maximum(p.V[:, 1], 0.002)
    return P, finish(P.parts, [trimesh.creation.box((3.39, 1.5, 1.95), trimesh.transformations.translation_matrix((0, 0.76, 0)))], ground=-0.004, cull=False)


# (the home bin's pile is made round its mouth's middle: so far ahead of the model's own)
BIN_Z = -0.024


def acm(path):
    b = path.read_bytes(); assert b[:4] == b'ACM1'
    nv, ni = struct.unpack('<II', b[4:12])
    return np.frombuffer(b, np.float32, nv * 3, 12).reshape(-1, 3), np.frombuffer(b, np.uint32, ni, 12 + nv * 32)


def binfill():
    """a home bin filled over its rim, the lid riding on it (wheelieopen.py): tied bags, the kitchen's small ones, what
    was pushed in after; nothing through the lid"""
    wx, wz, rim = 0.262, 0.282, 1.012
    under = lambda z: wheelieopen.lid_height(z + BIN_Z)
    crown = lambda x, z: np.minimum(rim + 0.02 + 0.27 * np.clip(1 - (np.abs(x) / 0.34) ** 2.4, 0, 1) * np.clip(1 - (np.abs(z + 0.03) / 0.37) ** 2.4, 0, 1), under(z) - 0.02)
    P = Pile(0.42, 0.44, lambda x, z: np.where((np.abs(x) < wx) & (np.abs(z) < wz), crown(x, z) - 0.16, 0.0), (wx, wz, rim))
    x, z = np.meshgrid(np.linspace(-wx, wx, 12), np.linspace(-wz, wz, 12))
    y = P.at(np.clip(x, -wx + 0.03, wx - 0.03), np.clip(z, -wz + 0.03, wz - 0.03)) + gaussian_filter(rng.normal(size=x.shape), 0.6) * 0.02
    P.parts.append(Part(np.stack([x, y, z], -1).reshape(-1, 3), tile('mulch', (x.ravel() / wx + 1) / 2, (z.ravel() / wz + 1) / 2), grid(12, 12), (150, 136, 120), 40))
    def drop(p, x, z, *a):
        q = P.drop(p, x, z, *a); q.V[:, 1] = np.minimum(q.V[:, 1], under(q.V[:, 2]) - 0.004)
    # (the household's own bags: black, the shops' white and blue carriers)
    for s, x, z, col in ((0.185, -0.12, -0.13, (27, 27, 30)), (0.175, 0.13, -0.10, (214, 214, 208)), (0.18, 0.02, 0.10, (30, 30, 33)), (0.15, -0.17, 0.10, (46, 70, 122)), (0.14, 0.17, 0.12, (26, 26, 29)),
                         (0.16, 0.01, -0.20, (30, 30, 32)), (0.12, -0.20, -0.02, (205, 206, 200)), (0.12, 0.20, -0.21, (44, 84, 56))):
        drop(bag(s, 16, col=np.array(col, float)), x, z, 0.16, 0.85)
    for k in range(5):
        q = P.low(crown, 0.2, 0.22)
        if not P.full(q, crown, -0.03): drop(bag(rng.uniform(0.09, 0.13), 12), *q, 0.1, 0.85)
    for nm in ('card', 'bottle', 'foam', 'sachet', 'husk', 'wrap', 'minibag', 'can', 'bottle', 'sachet', 'peel', 'paper', 'wrap', 'fruit', 'sachet'):
        q = P.low(crown, 0.21, 0.24, 8)
        if not P.full(q, crown, 0.05): drop(SMALL[nm](), *q, 0.1, 0.6)
    # (a carrier bag's side hanging out over the front rim)
    nu, nv = 7, 8; u, v = np.meshgrid(np.linspace(-0.5, 0.5, nu), np.linspace(0, 1, nv))
    run = np.array([(0.16, rim + 0.11), (0.27, rim + 0.05), (0.362, rim + 0.012), (0.372, rim - 0.03), (0.362, rim - 0.25)]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(run, axis=0), axis=1))]
    t = v * (L[3] + 0.16 + 0.05 * np.sin(6 * u)); zz, yy = np.interp(t, L, run[:, 0]), np.interp(t, L, run[:, 1])
    V = np.stack([0.07 + u * 0.24 * (1 - 0.2 * v), yy + 0.003 * rng.normal(size=u.shape), -(zz + np.abs(0.008 * np.sin(u * 24 + 2 * v)) * (v > 0.35))], -1).reshape(-1, 3)
    P.parts.append(Part(V, tile('plastic', u.ravel() + 0.5, v.ravel()), grid(nu, nv), (206, 208, 204), 150))
    pos, idx = acm(DIR / 'wheelie_near.bin'); n0 = np.zeros((len(pos), 3), np.float32)
    o = wheelieopen.opened((pos, n0, n0[:, :2], n0, idx))
    return P, finish(P.parts, [trimesh.Trimesh(o[0] - [0, 0, BIN_Z], o[4].reshape(-1, 3), process=False)])


def binlitter():
    """what would not go in: a bag and a small one stood by the home bin, bits dropped before it and at its ends; the
    bin itself kept clear"""
    sx, sz = 0.34, 0.39
    P = Pile(1.5, 1.5, lambda x, z: 0 * x)
    def spot():
        while True:
            x, z = (rng.normal(0, 0.5), -sz - 0.06 - abs(rng.normal(0, 0.26))) if rng.random() < 0.72 else (np.sign(rng.random() - 0.5) * (sx + 0.06 + abs(rng.normal(0, 0.24))), rng.uniform(-0.5, 0.3))
            if abs(x) < 1.25 and z > -1.3: return x, z
    def put(p, x, z):
        q = P.drop(p, x, z, 0.0, 0.9, False, 0.12); inx, inz = np.abs(q.V[:, 0]) < sx, np.abs(q.V[:, 2]) < sz; bad = inx & inz
        if abs(z) > sz: q.V[bad, 2] = np.sign(z) * (sz + 0.004)
        else: q.V[bad, 0] = np.sign(x) * (sx + 0.004)
    def stood(p, lean):
        """a bag set down on its bottom, its knot up (a bag comes tumbled any way)"""
        up = p.V[:16].mean(0) - p.V.mean(0); up /= np.linalg.norm(up); ax = np.cross(up, [0, 1, 0]); w = np.linalg.norm(ax); a = np.arctan2(w, up[1]) - lean
        p.xf(trimesh.transformations.rotation_matrix(a, ax / w)[:3, :3] if w > 1e-6 else np.eye(3)); return p
    put(stood(bag(0.21, col=np.array((27, 27, 30))), 0.16), 0.68, -0.14); put(stood(bag(0.14, col=np.array((208, 208, 202))), 0.22), 0.52, -0.58); put(SMALL['card'](), -0.34, -0.72)
    for nm, n in (('sachet', 6), ('wrap', 5), ('bottle', 2), ('can', 2), ('peel', 2), ('husk', 1), ('paper', 2), ('foam', 1), ('fruit', 2)):
        for k in range(n):
            for _t in range(80):
                q = spot()
                # (on the ground, not up a bag: a flat one is drawn out down its side)
                a, b = np.meshgrid((-0.16, 0, 0.16), (-0.16, 0, 0.16))
                if P.rough(*q, 0.10) < (0.02 if nm in FLAT else 0.008) and P.at(q[0] + a, q[1] + b).max() < 0.05: break
            else: continue
            put(SMALL[nm](), *q)
    P.parts += crumbs(P, 130, spot)
    for p in P.parts: p.V[:, 1] = np.maximum(p.V[:, 1], 0.002)
    return P, finish(P.parts, [trimesh.creation.box((2 * sx - 0.06, 1.0, 2 * sz - 0.06), trimesh.transformations.translation_matrix((0, 0.51, 0)))], ground=-0.004, cull=False)


# ------------------------------------------------------------------------------------------------------ the flies, the roaches
VT = np.dtype([('p', '<f4', 3), ('n', '<f4', 3), ('a', '<f4', 4), ('b', '<f4', 4), ('c', 'u1', 4), ('k', 'u1', 4)])


def verts(V, N, anchor, i, an, size, col, alpha, kind, part, phase):
    v = np.zeros(len(V), VT); v['p'], v['n'] = V, N; v['a'][:, :3], v['a'][:, 3] = anchor, i; v['b'][:, :3], v['b'][:, 3] = an, size
    v['c'][:, :3] = np.clip(col, 0, 255); v['c'][:, 3] = alpha; v['k'][:, 0], v['k'][:, 1], v['k'][:, 2] = kind, part, phase
    return v


def ellip(c, r, seg, rings):
    """an ellipsoid lying along z"""
    V = [[0, 0, -1]]
    for k in range(1, rings): t = np.pi * k / rings; V += [[np.cos(a) * np.sin(t), np.sin(a) * np.sin(t), -np.cos(t)] for a in np.arange(seg) / seg * TAU]
    V.append([0, 0, 1]); V = np.array(V, float); F = [(0, 1 + (j + 1) % seg, 1 + j) for j in range(seg)]
    for k in range(rings - 2):
        for j in range(seg): a, b = 1 + k * seg + j, 1 + k * seg + (j + 1) % seg; F += [(a, b, a + seg), (b, b + seg, a + seg)]
    e = len(V) - 1; F += [(e, e - seg + j, e - seg + (j + 1) % seg) for j in range(seg)]
    N = V / np.array(r); N /= np.linalg.norm(N, axis=1, keepdims=True)
    return V * r + c, N, np.array(F)


def fly(anchor, an, i, kind=0):
    """a fly 9 mm long, facing -z: head with its red eyes, thorax, abdomen (a blowfly's green or blue, a housefly's
    grey), two wings. Body parts are 0, wings 1 (left) and 2 (right)"""
    blow = rng.random() < 0.4; size = rng.uniform(0.85, 1.25) * (1.15 if blow else 1)
    c = np.array((30, 74, 52) if rng.random() < 0.6 else (30, 46, 92)) if blow else np.array((38, 36, 36)); out, F, o = [], [], 0
    for ce, r, cc, sg, rg in (((0, 0, -0.0036), (0.0015, 0.0013, 0.0010), (96, 26, 20), 5, 3), ((0, 0.0002, -0.0013), (0.0017, 0.0016, 0.0019), c * 0.8, 5, 3), ((0, 0, 0.0022), (0.0018, 0.0015, 0.0027), c, 5, 3)):
        V, N, f = ellip(np.array(ce), np.array(r), sg, rg); out.append(verts(V, N, anchor, i, an, size, cc, 255, kind, 0, 0)); F.append(f + o); o += len(V)
    for s in (-1, 1):
        V = np.array([[0.0010 * s, 0.0014, -0.0012], [0.0052 * s, 0.0016, 0.0004], [0.0050 * s, 0.0015, 0.0034], [0.0016 * s, 0.0014, 0.0030]])
        out.append(verts(V, np.tile([0, 1.0, 0], (4, 1)), anchor, i, an, size, (196, 200, 206), 120, kind, 1 if s < 0 else 2, 0)); F.append(np.array([(0, 1, 2), (0, 2, 3)]) + o); o += 4
    return np.concatenate(out), np.concatenate(F)


def flies(m, n, hot, kind=0, up=0.55):
    """`n` flies, each with a spot of its own on the rubbish to come down on: food and open things the most"""
    fn = np.cross(m.V[m.F[:, 1]] - m.V[m.F[:, 0]], m.V[m.F[:, 2]] - m.V[m.F[:, 0]]); ar = np.linalg.norm(fn, axis=1); fn = fn / (ar[:, None] + 1e-12); fn *= np.where(fn[:, 1:2] < 0, -1, 1)
    c = m.V[m.F].mean(1); ao = m.AO[m.F].mean(1)
    w = ar * (fn[:, 1] > up) * np.clip(ao - 0.45, 0, 1)
    w *= 0.12 + sum(np.exp(-((c[:, 0] - x) ** 2 + (c[:, 2] - z) ** 2) / (2 * s * s)) for x, z, s in hot)
    k = rng.choice(len(c), n, replace=False, p=w / w.sum()); vs, fs, o = [], [], 0
    for i, j in enumerate(k):
        v, f = fly(c[j] + fn[j] * 0.0022, fn[j], i, kind); vs.append(v); fs.append(f + o); o += len(v)
    return np.concatenate(vs), np.concatenate(fs)


# (well over life, 79 and 88 mm, and dark: at their own 44 mm and red-brown they were lost on the laterite from a
# standing eye, 17 Dec 2026)
ROACH, ROACH_TONE = 1.8, 0.62
def roach(i):
    """an American cockroach, 44 mm, facing -z, its feet at y 0: the wings' glossy red-brown, the pale-edged shield, six
    legs (parts 1 to 6, their phase the gait's: two tripods), two long feelers (7, 8), a soft dark patch under it (9)"""
    out, F, o = [], [], 0
    def add(V, N, f, col, part, alpha=255, phase=0):
        nonlocal o
        out.append(verts(np.asarray(V, float), N, (0, 0, 0), i, (0, 1, 0), ROACH * (1 + 0.12 * i), np.asarray(col) * ROACH_TONE, alpha, 1, part, phase)); F.append(np.asarray(f) + o); o += len(V)
    V, N, f = ellip(np.array([0, 0.0062, 0.0045]), np.array([0.0082, 0.0040, 0.0185]), 10, 8)
    V[:, 1] = np.where(V[:, 1] < 0.0062, 0.0062 - (0.0062 - V[:, 1]) * 0.8, V[:, 1]); cc = np.tile([104.0, 46, 20], (len(V), 1)); cc[np.abs(V[:, 0]) < 0.0012] *= 0.5; cc[V[:, 2] > 0.014] *= 0.8
    add(V, N, f, cc, 0)
    V, N, f = ellip(np.array([0, 0.0072, -0.0135]), np.array([0.0076, 0.0034, 0.0062]), 10, 6); r = np.hypot(V[:, 0] / 0.0076, (V[:, 2] + 0.0135) / 0.0062)
    add(V, N, f, np.where(r[:, None] > 0.8, [[176, 122, 58]], [[78, 34, 16]]), 0)
    V, N, f = ellip(np.array([0, 0.0052, -0.0195]), np.array([0.0030, 0.0026, 0.0028]), 6, 4); add(V, N, f, (44, 20, 12), 0)
    for s in (-1, 1):
        for k, (z, kz, fz, sp) in enumerate(((-0.0105, -0.017, -0.0225, 0.0125), (-0.004, -0.002, 0.004, 0.0165), (0.002, 0.012, 0.0245, 0.0165))):
            j = [np.array([0.0045 * s, 0.0050, z]), np.array([sp * 0.72 * s, 0.0088, kz]), np.array([sp * s, 0.0004, fz])]
            V, f = [], []
            for a, b, w in ((0, 1, 0.0014), (1, 2, 0.0008)):
                d = j[b] - j[a]; q = np.cross(d, [0, 1, 0]); q /= np.linalg.norm(q); e = np.array([0, 1, 0]); w2 = w * (0.75 if a == 0 else 0.45); n0 = len(V)
                V += [j[a] + q * w, j[a] - q * w, j[a] + e * w, j[b] + q * w2, j[b] - q * w2, j[b] + e * w2]
                f += [(n0 + x, n0 + y, n0 + y + 3) for x, y in ((0, 1), (1, 2), (2, 0))] + [(n0 + x, n0 + y + 3, n0 + x + 3) for x, y in ((0, 1), (1, 2), (2, 0))]
            V = np.array(V); N = np.tile([0.3 * s, 0.95, 0], (len(V), 1)); add(V, N, f, (88, 42, 20), 1 + k + (3 if s > 0 else 0), 255, 0 if (k + (s > 0)) % 2 == 0 else 128)
        p = np.array([[0.0016 * s, 0.0066, -0.0205], [0.009 * s, 0.013, -0.033], [0.021 * s, 0.012, -0.046], [0.035 * s, 0.0075, -0.054]]); V = []
        for a in range(4): w = 0.00055 * (1 - 0.2 * a); V += [p[a] + [w, 0, w * s], p[a] - [w, 0, w * s]]
        add(V, np.tile([0, 1.0, 0], (8, 1)), [t for a in range(3) for t in ((2 * a, 2 * a + 1, 2 * a + 2), (2 * a + 1, 2 * a + 3, 2 * a + 2))], (70, 34, 18), 7 if s < 0 else 8)
    a = np.arange(14) / 14 * TAU; V = np.concatenate([[[0, 0.0012, 0.002]], np.stack([np.cos(a) * 0.017, np.full(14, 0.0012), 0.002 + np.sin(a) * 0.029], 1)]); n0 = np.tile([0, 1.0, 0], (15, 1))
    v = verts(V, n0, (0, 0, 0), i, (0, 1, 0), ROACH * (1 + 0.12 * i), (4, 3, 3), 0, 1, 9, 0); v['c'][0, 3] = 205
    # (drawn first: the patch under the rest)
    return np.concatenate([v, *out]), np.concatenate([np.array([(0, 1 + (j + 1) % 14, 1 + j) for j in range(14)]), *[f + 15 for f in F]])


POINTS = 16
def path(P, seed, x0, x1, z0=-1.82, z1=-1.03, step=(0.2, 1.0)):
    """where a roach goes: straight dashes between clear spots on the front ground, stops between them (feelers going),
    now and then a long one by the skip's foot or a thing lying there; a loop. Clear: nothing over 12 mm within 4 cm"""
    r = np.random.default_rng(seed); solid = maximum_filter((P.H > 0.012).astype(np.uint8), 5)
    free = lambda a, b: not P.at(np.linspace(a[0], b[0], 60), np.linspace(a[1], b[1], 60), solid).any()
    near = maximum_filter(solid, 5)
    for _ in range(20000):
        pts = []
        while len(pts) < POINTS:
            for _t in range(400):
                q = (r.uniform(x0, x1), r.uniform(z0, z1)) if not pts else (np.clip(pts[-1][0] + r.normal(0, 0.6), x0, x1), np.clip(pts[-1][1] + r.normal(0, 0.32), z0, z1))
                if P.at(*q, solid) or (pts and not (step[0] < np.hypot(q[0] - pts[-1][0], q[1] - pts[-1][1]) < step[1] and free(pts[-1], q))): continue
                if len(pts) == POINTS - 1 and not free(q, pts[0]): continue
                pts.append(q); break
            else: break
        if len(pts) == POINTS: break
    else: raise SystemExit('no clear path')
    t, out = 0.0, []
    for k, q in enumerate(pts):
        hide = P.at(*q, near) > 0; stop = r.uniform(1.0, 2.6) if hide else r.choice([r.uniform(0.15, 0.5), r.uniform(0.5, 1.5)])
        out.append([q[0], q[1], t, t + stop]); n = pts[(k + 1) % POINTS]; t += stop + np.hypot(n[0] - q[0], n[1] - q[1]) / r.uniform(0.32, 0.62)
    print(f'  a roach: round in {t:.1f} s, moving {1 - sum(p[3] - p[2] for p in out) / t:.0%} of it')
    # (the loop's length in the first point's arrival, which is 0 by itself)
    out[0][2] = t
    return np.array(out, np.float32)


if __name__ == '__main__':
    F, fill = skip_fill(); print(f'fill: {len(fill.F)} triangles, {len(fill.V)} vertices, top {fill.V[:, 1].max():.2f} m')
    below = fill.V[fill.V[:, 1] < 1.54]; out = below[(np.abs(below[:, 0]) > 1.6) | (np.abs(below[:, 2]) > 0.86)]
    print(f'  below the rim past the walls\' inside: {(np.abs(out[:, 2]) < 0.985).sum()} vertices (what hangs over it is outside the wall: {len(out)})')
    Hp, hp = heap(); print(f'heap: {len(hp.F)} triangles, top {hp.V[:, 1].max():.2f} m')
    Dp, dr = drumfill(); print(f'drum: {len(dr.F)} triangles')
    Lp, lt = litter(); print(f'litter: {len(lt.F)} triangles')
    # (the mids: the fill's field inside the walls, the heap's and the drum's as they are)
    i, j = np.abs(F.X[0]) < 1.6, np.abs(F.Z[:, 0]) < 0.86; F.H = F.H[np.ix_(j, i)]; F.nz, F.nx = F.H.shape; F.hx, F.hz = 1.59, 0.85
    mid(F, fill, (44, 25), 'fill_mid'); mid(Hp, hp, (30, 30), 'heap_mid', 0.03); mid(Dp, dr, (8, 8), 'drumfill_mid', 0.6)
    a = flies(fill, 42, [(x, z, 0.42) for x, z in ((-0.55, -0.35), (0.6, -0.2), (0.1, 0.4))]); b = flies(hp, 16, [(0, -0.1, 0.5)], 2)
    rs = [roach(0), roach(1)]; c = (np.concatenate([r[0] for r in rs]), np.concatenate([rs[0][1], rs[1][1] + len(rs[0][0])]))
    paths = [path(Lp, 5, -1.6, 0.35), path(Lp, 8, -0.35, 1.6)]
    # the home bin's (its own dice, after the rest: the skip's, the heap's and the drum's stay as they were)
    rng = np.random.default_rng(1812)
    Bp, bf = binfill(); print(f'home bin: {len(bf.F)} triangles, top {bf.V[:, 1].max():.2f} m'); mid(Bp, bf, (11, 11), 'binfill_mid', 0.9, BIN_Z)
    Lb, lb = binlitter(); print(f'home bin litter: {len(lb.F)} triangles')
    bf.V[:, 2] += BIN_Z; d = flies(bf, 9, [(0, -0.15, 0.3)], 2, 0.35)
    paths += [path(Lb, 5, -1.15, 0.3, -1.25, -0.44, (0.12, 0.8)), path(Lb, 9, -0.3, 1.15, -1.25, -0.44, (0.12, 0.8))]; paths = np.concatenate(paths)
    (OUT / 'refuse.bin').write_bytes(pack([fill, hp, dr, lt, bf, lb], (1, 0, 0, 2, 0, 2))); print(f"refuse.bin: {(OUT / 'refuse.bin').stat().st_size // 1024} KB")
    buf = bytearray(b'PST1'); body = bytearray()
    for v, f in (a, b, c, d):
        assert len(v) < 65536; buf += struct.pack('<II', len(v), f.size); body += v.tobytes() + f.astype('<u2').tobytes(); body += b'\0' * (-len(body) % 4)
        print(f'  pests: {len(f)} triangles, {len(v)} vertices')
    buf += struct.pack('<I', len(paths)); (OUT / 'pests.bin').write_bytes(bytes(buf + body) + paths.astype('<f4').tobytes()); print(f"pests.bin: {(OUT / 'pests.bin').stat().st_size // 1024} KB")
