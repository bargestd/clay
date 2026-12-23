"""The stands family's tools, a copy of the market family's (tools/trade/market/kit.py, docs/worklog/markets-stands.md), 19 Dec 2026: a layer's charts laid into its three
pictures (colour, normals with height, occlusion-roughness-metal), and the shapes its pieces are put together from.

Charts are float arrays in linear light. A chart is asked for by name afterwards: `L['plank0']` is its (u0, v0, u1, v1),
v down, half a texel in from its edge; its edge is carried 8 px out on every side.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import BED, CACHE, CLEAR, CLOTH, GLOW, PLAIN, ROOT, TEX, Mesh, read, trp1  # noqa: E402,F401

OUT = CACHE / 'stands'
SRC = OUT / 'src'
TEXT = ROOT / 'pipeline/cache/textures'
BARK = ROOT / 'tools/veg/textures/polyhaven'
G = 8
GREY = 0.214


def lin(a):
    a = np.asarray(a, np.float64)
    return np.where(a <= 0.04045, a / 12.92, ((np.maximum(a, 0) + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)


def hexlin(c):
    return lin([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def photo(path, linear=True):
    """a picture as floats, colour in linear light"""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float64) / 255
    return lin(a) if linear else a


def size(a, w, h):
    """resampled, brought down with no shimmer"""
    a = np.asarray(a, np.float64)
    if a.ndim == 2:
        return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.LANCZOS if w < a.shape[1] else Image.BICUBIC)).astype(np.float64)
    return np.stack([size(a[..., k], w, h) for k in range(a.shape[2])], -1)


def quadpick(a, q, w, h):
    """the part of a picture inside four corners (top left, top right, bottom right, bottom left; pixels), straightened"""
    q = np.asarray(q, np.float64)
    v, u = np.mgrid[0:h, 0:w]
    u, v = ((u + 0.5) / w)[..., None], ((v + 0.5) / h)[..., None]
    p = (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[3] * (1 - u) + q[2] * u) * v
    c = [p[..., 1] - 0.5, p[..., 0] - 0.5]
    return np.stack([ndi.map_coordinates(a[..., k], c, order=1, mode='nearest') for k in range(a.shape[2])], -1)


def noise(w, h, cell, seed, wrap=False):
    """smooth noise 0..1, its cells `cell` px wide"""
    r = np.random.default_rng(seed)
    gw, gh = max(2, int(round(w / cell))), max(2, int(round(h / cell)))
    a = r.random((gh, gw))
    y, x = np.mgrid[0:h, 0:w]
    return np.clip(ndi.map_coordinates(a, [(y + 0.5) / h * gh - 0.5, (x + 0.5) / w * gw - 0.5], order=3, mode='grid-wrap' if wrap else 'nearest'), 0, 1)


def fbm(w, h, cell, seed, octaves=4, wrap=False):
    out, amp, tot = 0, 1, 0
    for o in range(octaves):
        out = out + amp * noise(w, h, max(cell / 2 ** o, 1.01), seed * 31 + o, wrap)
        tot += amp
        amp *= 0.55
    return out / tot


def slope(height, k=1.0, wrap=False):
    """a height (px) as the normal's two numbers, x right and y up the picture"""
    if wrap:
        gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
        gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    else:
        gy, gx = np.gradient(height)
    n = np.stack([-gx * k, gy * k], -1)
    return n / np.sqrt(1 + (n ** 2).sum(-1, keepdims=True))


def hollow(height, reach=6, k=1.0, wrap=False):
    """occlusion of a height field: how far it lies under what is round it"""
    m = 'wrap' if wrap else 'nearest'
    o = 0
    for s in (reach / 3, reach):
        o = o + np.maximum(ndi.gaussian_filter(height, s, mode=m) - height, 0) / s
    return np.clip(1 - k * o, 0.12, 1)


class Layer:
    def __init__(self, k):
        self.k, self.rect, self.used = k, {}, np.zeros((1024, 1024), bool)
        self.col = np.full((1024, 1024, 3), 0.2)
        self.alpha = np.zeros((1024, 1024))
        self.nrm = np.zeros((1024, 1024, 2))
        self.hgt = np.ones((1024, 1024))
        self.orm = np.tile([1.0, 0.8, 0.0], (1024, 1024, 1))

    def put(self, name, x, y, col, nrm=None, rough=0.8, metal=0.0, occ=1.0, alpha=0.0, height=1.0):
        """a chart at pixel (x, y) with its gutter round it"""
        h, w = col.shape[:2]
        assert x >= G and y >= G and x + w + G <= 1024 and y + h + G <= 1024, (name, x, y, w, h)
        s = (slice(y - G, y + h + G), slice(x - G, x + w + G))
        # (gutters may lie on each other's, never on a chart)
        assert not self.used[y - 2:y + h + 2, x - 2:x + w + 2].any(), f'{name} lies on another chart'
        pad = lambda a, d: np.pad(np.broadcast_to(a, (h, w) + d), [(G, G), (G, G)] + [(0, 0)] * len(d), 'edge')
        free = ~self.used[s]
        for dst, a, d in ((self.col, col, (3,)), (self.alpha, alpha, ()), (self.nrm, 0.0 if nrm is None else nrm, (2,)), (self.hgt, height, ())):
            dst[s][free] = pad(a, d)[free]
        self.orm[s][free] = pad(np.stack([np.broadcast_to(v, (h, w)) for v in (occ, rough, metal)], -1), (3,))[free]
        self.used[y:y + h, x:x + w] = True
        self.rect[name] = ((x + 0.5) / 1024, (y + 0.5) / 1024, (x + w - 0.5) / 1024, (y + h - 0.5) / 1024)
        return self

    def __getitem__(self, name):
        return self.rect[name]

    def save(self):
        rgba = np.concatenate([srgb(self.col), np.clip(self.alpha, 0, 1)[..., None]], -1)
        Image.fromarray(np.round(rgba * 255).astype(np.uint8)).save(OUT / f'layer{self.k}_albedo.png')
        half = lambda a: a.reshape(512, 2, 512, 2, -1).mean((1, 3))
        n = np.concatenate([np.clip(half(self.nrm) * 0.5 + 0.5, 0, 1), np.clip(half(self.hgt), 0, 1)], -1)
        Image.fromarray(np.round(n * 255).astype(np.uint8)).save(OUT / f'layer{self.k}_normal.png')
        Image.fromarray(np.round(np.clip(half(self.orm), 0, 1) * 255).astype(np.uint8)).save(OUT / f'layer{self.k}_orm.png')


# ------------------------------------------------------------------------------------------------------------ shapes
def sub(r, u0, v0, u1, v1):
    """a part of a chart, by fractions"""
    return (r[0] + (r[2] - r[0]) * u0, r[1] + (r[3] - r[1]) * v0, r[0] + (r[2] - r[0]) * u1, r[1] + (r[3] - r[1]) * v1)


def disc(m, prof, sides, r, reach, mid=(0, 0, 0), centre=None, squash=(1, 1), spin=0.0, **k):
    """a lathe whose picture is seen from above: `reach` each profile point's distance from the chart's middle (0..1)"""
    a = len(m.t)
    m.lathe(prof, sides, mid=mid, uv=(0, 0, 1, 1), **k)
    t = m.t[a]
    p = np.asarray(prof, float)
    run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    run /= run[-1]
    q = np.interp(1 - t[:, 1], run, reach)
    ang = t[:, 0] * 2 * np.pi + spin
    m.t[a] = np.stack([(r[0] + r[2]) / 2 + (r[2] - r[0]) / 2 * q * np.cos(ang), (r[1] + r[3]) / 2 + (r[3] - r[1]) / 2 * q * np.sin(ang)], 1).astype(np.float32)
    return m


def beam(m, pts, across, wide, deep, r, caps='', skip='', scale=None, **k):
    """a rectangular bar through points: `across` the direction its width lies in, `wide` and `deep` one or one a point.
    Faces: w, W (the two wide ones), d, D (the two narrow ones); its picture's u runs along it"""
    pts = np.asarray(pts, float)
    n = len(pts)
    wide, deep = np.broadcast_to(wide, n), np.broadcast_to(deep, n)
    tan = np.gradient(pts, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    s = np.broadcast_to(np.asarray(across, float), (n, 3))
    s = s - (s * tan).sum(1, keepdims=True) * tan
    s = s / np.linalg.norm(s, axis=1, keepdims=True)
    f = np.cross(tan, s)
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    u = r[0] + (r[2] - r[0]) * (run / run[-1] if scale is None else np.minimum(run * scale, 1))
    dv = r[3] - r[1]
    c = {(a, b): pts + s * (a * wide / 2)[:, None] + f * (b * deep / 2)[:, None] for a in (-1, 1) for b in (-1, 1)}
    for key, (p, q, nn, v0, v1) in {'W': ((-1, 1), (1, 1), f, 0, 1), 'w': ((1, -1), (-1, -1), -f, 1, 0), 'D': ((1, 1), (1, -1), s, 0, 0.3), 'd': ((-1, -1), (-1, 1), -s, 0.7, 1)}.items():
        if key in skip:
            continue
        pos = np.concatenate([c[p], c[q]])
        nrm = np.concatenate([nn, nn])
        uv = np.concatenate([np.stack([u, np.full(n, r[1] + dv * v0)], 1), np.stack([u, np.full(n, r[1] + dv * v1)], 1)])
        idx = []
        for e in range(n - 1):
            idx += [e, e + 1, n + e + 1, e, n + e + 1, n + e]
        tri = pos[idx].reshape(-1, 3, 3)
        if (np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]) * nrm[idx[::3]]).sum() < 0:
            idx = [x for e in range(0, len(idx), 3) for x in (idx[e], idx[e + 2], idx[e + 1])]
        m.add(pos, nrm, uv, idx, **k)
    for which, e, d in (('0', 0, -1), ('1', n - 1, 1)):
        if which in caps:
            q = [c[(-1, -1)][e], c[(1, -1)][e], c[(1, 1)][e], c[(-1, 1)][e]]
            nn = tan[e] * d
            if np.cross(q[1] - q[0], q[2] - q[0]) @ nn < 0:
                q = q[::-1]
            w = min(1, 0.4)
            m.add(q, np.tile(nn, (4, 1)), [(u[e], r[1]), (u[e], r[3]), (u[e] + (w * dv if which == '0' else -w * dv), r[3]), (u[e] + (w * dv if which == '0' else -w * dv), r[1])], [0, 1, 2, 0, 2, 3], **k)
    return m


def loft(m, rings, uv, closed=True, smooth=True, inside=False, **k):
    """a skin over rings of as many points each (m, s, 3); `uv` (m, s, 2); normals from the skin itself, `closed` the last
    point of a ring lies on its first"""
    R, T = np.asarray(rings, float), np.asarray(uv, float)
    a, s = R.shape[:2]
    du = np.empty_like(R)
    if closed:
        du[:, 1:-1] = R[:, 2:] - R[:, :-2]
        du[:, 0] = du[:, -1] = R[:, 1] - R[:, -2]
    else:
        du = np.gradient(R, axis=1)
    dv = np.gradient(R, axis=0) if a > 2 else np.broadcast_to(R[-1] - R[0], R.shape)
    n = np.cross(dv, du)
    ln = np.linalg.norm(n, axis=-1, keepdims=True)
    n = n / np.maximum(ln, 1e-12)
    # (a point given twice, for a picture that starts again there: one normal for both)
    for e in range(s - 1):
        if np.abs(R[:, e] - R[:, e + 1]).max() < 1e-9:
            v = n[:, e] + n[:, e + 1]
            n[:, e] = n[:, e + 1] = v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
    # (a ring drawn to a point: its normal from the ring beside it)
    for j, o in ((0, 1), (a - 1, a - 2)):
        if ln[j].max() < 1e-9:
            v = n[o].mean(0)
            n[j] = v / (np.linalg.norm(v) or 1)
    idx = []
    f = R.reshape(-1, 3)
    for j in range(a - 1):
        for e in range(s - 1):
            p = j * s + e
            for t in ((p, p + s, p + s + 1), (p, p + s + 1, p + 1)):
                if np.linalg.norm(np.cross(f[t[1]] - f[t[0]], f[t[2]] - f[t[0]])) > 1e-9:
                    idx += t
    N = n.reshape(-1, 3)
    tri = f[idx].reshape(-1, 3, 3)
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if (fn * N[idx].reshape(-1, 3, 3).mean(1)).sum() < 0:
        N = -N
    mid = f.mean(0)
    out = (N * (f - mid)).sum()
    if (out < 0) != inside:
        N = -N
    if (fn * N[idx].reshape(-1, 3, 3).mean(1)).sum() < 0:
        idx = [x for e in range(0, len(idx), 3) for x in (idx[e], idx[e + 2], idx[e + 1])]
    return m.add(f, N, T.reshape(-1, 2), idx, **k)


def shade(m, f, start=0):
    """occlusion by place: f(positions) 0..1, over what each part has"""
    for p, a in list(zip(m.p, m.a))[start:]:
        a[:, 2] = np.clip(a[:, 2] * np.clip(f(p), 0, 1), 0, 255).astype(np.uint8)
    return m


def merged(*parts):
    m = Mesh()
    for q in parts:
        if isinstance(q, tuple):
            m.join(q[0], **q[1])
        else:
            m.join(q)
    return m


def clean(m):
    """normals that lie against their triangle's face turned to it, triangles of no area left out"""
    p, n, t, a, i = m.arrays()
    tri = i.reshape(-1, 3)
    fn = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    ln = np.linalg.norm(fn, axis=1)
    tri, fn = tri[ln > 2e-9], (fn / np.maximum(ln, 1e-20)[:, None])[ln > 2e-9]
    out = Mesh()
    out.p, out.n, out.t, out.a, out.i, out.nv = [p], [n], [t], [a], [tri.reshape(-1).astype(np.uint32)], len(p)
    return out


PIECES = []


def piece(name, near, mid, source, shadow=True):
    near, mid = clean(near), clean(mid)
    a, b = trp1(OUT / f'{name}_near.bin', near), trp1(OUT / f'{name}_mid.bin', mid)
    p = np.concatenate(near.p)
    PIECES.append({'name': name, 'near': f'{name}_near.bin', 'mid': f'{name}_mid.bin',
                   'size': [round(float(v), 3) for v in np.ptp(p, 0)], 'shadow': shadow, 'source': source})
    print(f'{name:24} {a:5} {b:4}')
