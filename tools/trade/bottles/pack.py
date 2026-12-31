"""The drinks (drinks.py) and where their labels lie (labels.py) as the tables the bottles' one mesh and one shader read
(src/render/tradeBottles.ts), 22 Dec 2026:

  public/textures/trade_bottles.bin    the numbers (below)
  src/render/tradeBottles.json         the drinks' names in their rows' order, their sizes, what they are

  uv run --no-project --with numpy --with pillow python tools/trade/bottles/pack.py [--sheets]

--sheets: the labels' sheets and the water on a cold bottle as KTX2 too (public/textures/trade_bottles_{albedo,print,wet}.ktx2,
and at half the size for Low and Medium, trade_bottles_small_*), for the game; the drinks' own page reads the drawn ones.

trade_bottles.bin, little-endian: 'BTL2', u32 rows, u32 W (the table's width), u32 S (the shape's), u32 the
rings' width, u32 the meshes; then the table f32x4,
W x (3 rows a drink): its parameters (P_* below) and, from texel 64, how far round it a place is (ARC); its outline, N
samples of (radius, height, normal out, normal up); its cap's outline, NC samples, and from texel 64 how high its liquid
stands when it leans (LEVEL); then the shape f16x4, S x (2 rows a drink): (half its width, the hollow's, their slopes) by
height, the same for its depth. Metres. Then, f16x4, 128 x 128: the light a round one gathers (gathered()). Last, rings.py's:
the rings each drink is drawn with on each of the meshes, a picture of bytes (rings.WIDE x 4, a row a drink), and from how many
metres each of the meshes is good enough for it, f32, a drink's together: its cap on, its cap off, from right over it. How far round it is seen from how high (its reach) is
in the parameters' texels 64 to 96, g with its cap on, b with it off, the last of them how that goes on over them; and in 97 how
far along its outline it stands on the ground."""
import hashlib
import json
import math
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import drinks as dr  # noqa: E402
import rings  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'pipeline/cache/trade/bottles'
OUT = ROOT / 'public/textures'
W, S, NARC, NLEVEL = 128, 256, 64, 32
MM = 1e-3


def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def rounding(d, r):
    """how far a cross-section has gone from round (the neck) to the drink's own (the body), by its radius (mm)"""
    body = max(p[0] for p in d['shape'])
    t = np.clip((np.asarray(r, float) - 0.50 * body) / (0.42 * body), 0, 1)
    return t * t * (3 - 2 * t)


def shape(name):
    """half widths by height: (outer, hollow, their slopes) across and in depth, S samples from the foot to the top (metres)"""
    d = dr.D[name]
    if d['open']:
        k = len(d['inner'])
        out, inn = dr.outline(d['shape'][:-k]), dr.outline(d['shape'][-k:])
    else:
        out, inn = dr.pressed(dr.outline(d['shape']), d['ribs']), None
    H = d['H']
    y = np.linspace(0, H, S)

    def by_height(w):
        # (the foot's inside and the lip's are left out: from the lowest point of the wall up, the outermost at each height)
        low = int(np.argmin(w[:, 1] - 1e-4 * w[:, 0]))
        q = w[low:]
        q = q[np.maximum.accumulate(q[:, 1]) <= q[:, 1] + 1e-6]
        return np.interp(y, q[:, 1], q[:, 0])
    ro = by_height(out)
    f = d['floor']
    if inn is not None:
        q = inn[::-1]
        q = q[np.maximum.accumulate(q[:, 1]) <= q[:, 1] + 1e-6]
        ri = np.interp(y, q[:, 1], q[:, 0])
    else:
        # the hollow: the wall's thickness in from the outside, thicker in the neck, its lower corner round
        neck = ro < ro.max() * 0.55
        w = d['wall'] * (1 + (0.35 if d['wall'] > 1 else 0) * neck)
        ri = np.maximum(ro - w, 2.0)
    if d['wall'] > 1 or d['open']:
        rc = min(9.0, 0.3 * ro.max())
        u = np.clip((y - f) / rc, 0, 1)
        ri = np.minimum(ri, np.interp(f + rc, y, ri) - rc * (1 - np.sqrt(np.clip(1 - (1 - u) ** 2, 0, 1)))) if inn is None else ri
    k = np.array([0.25, 0.5, 0.25])
    soft = lambda a: np.convolve(np.pad(a, 1, 'edge'), k, 'valid')
    slope = lambda a: np.gradient(soft(a), y)
    k_o, k_i = 1 + (d['flat'] - 1) * rounding(d, ro), 1 + (d['flat'] - 1) * rounding(d, np.minimum(ro, ri + d['wall']))
    bo = ro * k_o
    bi = np.maximum(bo - (ro - ri), 1.5) if inn is None else ri * k_i
    A = np.stack([ro * MM, ri * MM, slope(ro), slope(ri)], 1)
    B = np.stack([bo * MM, bi * MM, slope(bo), slope(bi)], 1)
    return A, B


# the sun through a round bottle onto what it stands on: how much brighter than open light, by how far off the middle (0..1.25
# of its radius), how far behind it (0.5..8.5 radii) and how much the drink bends (a ray that comes down steeply is bent as by
# a denser drink: BENDS)
NV, NF, BENDS = 128, 64, (1.35, 1.45, 1.6, 1.8, 2.05, 2.4, 2.9, 3.6)


def gathered():
    out = np.zeros((len(BENDS) // 4 * NF, NV, 4), np.float32)
    h = (np.arange(60000) + 0.5) / 60000
    for k, n in enumerate(BENDS):
        i, r = np.arcsin(h), np.arcsin(h / n)
        F = 0.04 + 0.96 * (1 - np.cos(i)) ** 5
        turn, at = 2 * (i - r), 2 * r - i
        for f in range(NF):
            D = 0.5 + 8.0 * f / (NF - 1)
            ok = turn < 1.45
            v = np.abs(np.sin(at) - np.tan(np.minimum(turn, 1.5)) * np.maximum(D - np.cos(at), 0))
            m = 1024
            q, _ = np.histogram(v[ok], m, (0, 2.5), weights=((1 - F) ** 2)[ok])
            q = q / len(h) * m / 2.5
            # (the sun is not a point and glass is not even)
            sd = (0.0047 * D + 0.022) / 2.5 * m
            x = np.arange(-int(4 * sd) - 1, int(4 * sd) + 2)
            g = np.exp(-0.5 * (x / sd) ** 2)
            both = np.convolve(np.concatenate([q[::-1], q]), g / g.sum(), 'same')[m:]
            out[k // 4 * NF + f, :, k % 4] = np.interp((np.arange(NV) + 0.5) / NV * 1.25, (np.arange(m) + 0.5) / m * 2.5, both)
    return out


def bound(d, a, b):
    n = d['corner']
    t = np.linspace(0, math.pi / 2, 90)
    x, z = np.cos(t) ** (2 / n), np.sin(t) ** (2 / n)
    return float(np.hypot(a.max() * x, b.max() * z).max()) * 1.002


def arcs(d):
    """how far round from the middle of its front each of NARC even steps of the way it lies is (atan of its place across over
    its place in depth, each by its half size), in its half widths"""
    t = np.linspace(0, math.pi, 4001)
    c, s = np.cos(t), np.sin(t)
    n = d['corner']
    e = 1.0 if n < 2.05 else 2 / n
    x, z = np.sign(s) * np.abs(s) ** e, np.sign(c) * np.abs(c) ** e * d['flat']
    a = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(z)))])
    return np.interp(np.linspace(0, math.pi, NARC), np.maximum.accumulate(np.arctan2(x, z / d['flat'])), a)


def levels(name, A, B):
    """leaning: where its liquid's face lies along the world's up (from the foot's middle, metres), for the cosine of its lean
    from 1 (upright) to -1 (on its head)"""
    d = dr.D[name]
    H, f, fill = d['H'] * MM, d['floor'] * MM, d['fill'] * MM
    top = H - 0.004
    y = np.linspace(f, top, 160)
    at = np.linspace(0, H, S)
    a, b = np.interp(y, at, A[:, 1]), np.interp(y, at, B[:, 1])
    u, v = np.meshgrid(np.linspace(-1, 1, 25), np.linspace(-1, 1, 25))
    on = u * u + v * v <= 1
    X = a[:, None] * u[on][None]
    wt = np.broadcast_to((a * b)[:, None], X.shape)
    Y = np.broadcast_to(y[:, None], X.shape)
    part = (wt * (Y < fill)).sum() / wt.sum()
    out = []
    for c in np.linspace(1, -1, NLEVEL):
        h = (Y * c + X * math.sqrt(max(0, 1 - c * c))).ravel()
        o = np.argsort(h)
        cum = np.cumsum(wt.ravel()[o])
        out.append(float(h[o][np.searchsorted(cum, part * cum[-1])]))
    out[0] = fill
    return out


BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'


def sheets(n):
    """the drawn sheets, compressed: side by side through the machine's queue, each only if it is other than it was"""
    from PIL import Image
    tmp = SRC / 'ktx'
    tmp.mkdir(parents=True, exist_ok=True)
    # (small print, and the leans of drops and embossing: the finer coding, with as much of it given up as is not seen)
    fine = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.2', '-ktx2_zstandard_level', '18']
    jobs = []
    for size, tag in ((2048, ''), (1024, 'small_')):
        for kind, enc in (('albedo', [*fine, '-srgb']), ('print', [*fine, '-linear']), ('wet', [*fine, '-linear'])):
            out, stamp = OUT / f'trade_bottles_{tag}{kind}.ktx2', tmp / f'{tag}{kind}.sha'
            files, h = [], hashlib.sha1(' '.join(enc).encode())
            for k in range(1 if kind == 'wet' else n):
                im = Image.open(SRC / ('wet.png' if kind == 'wet' else f'layer{k}_{kind}.png')).convert('RGBA')
                if im.size[0] != size:
                    # (each channel by itself: colour and what it covers are not to be multiplied)
                    im = Image.merge('RGBA', [c.resize((size, size), Image.LANCZOS) for c in im.split()])
                f = tmp / f'{tag}{kind}{k}.png'
                im.save(f, compress_level=1)
                h.update(im.tobytes())
                files.append(str(f))
            if out.exists() and stamp.exists() and stamp.read_text() == h.hexdigest():
                print(f'{out.name}: as it was')
                continue
            array = [] if kind == 'wet' else ['-tex_array']
            jobs.append((out, stamp, h.hexdigest(), subprocess.Popen([sys.executable, str(ROOT / 'tools/trade/slot.py'), str(BASISU), '-ktx2', *enc, '-mipmap', *array, *files, '-output_file', str(out)], stdout=subprocess.DEVNULL)))
    for out, stamp, sha, p in jobs:
        if p.wait():
            sys.exit(f'not encoded: {out.name}')
        stamp.write_text(sha)
        print(f'{out.name}: {out.stat().st_size // 1024} KB')


# ------------------------------------------------------------ what stands in a mixed drink
ITEMS, SOFT = 12, 0.20                   # at most; how round a lump of ice has melted (of its least half side)
WHAT = {'ice': 0, 'straw': 1, 'lime': 2, 'orange': 3, 'lemon': 4, 'leaf': 5}


def frame(y):
    """a frame whose second axis is y (any length)"""
    y = np.asarray(y, float) / np.linalg.norm(y)
    x = np.cross(y, [0, 0, 1.0] if abs(y[2]) < 0.9 else [1.0, 0, 0])
    x /= np.linalg.norm(x)
    return np.stack([x, y, np.cross(x, y)], 1)


def quat(R):
    w = math.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2
    if w > 1e-3:
        return np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1], 4 * w * w]) / (4 * w)
    k = int(np.argmax(np.diag(R)))
    q = np.sqrt(np.maximum(0, 1 + 2 * np.diag(R) - np.trace(R))) / 2
    i, j = (k + 1) % 3, (k + 2) % 3
    q[i], q[j] = (R[k, i] + R[i, k]) / (4 * q[k]), (R[k, j] + R[j, k]) / (4 * q[k])
    return np.append(q, (R[j, i] - R[i, j]) / (4 * q[k]))


def turned(g, n, tilt):
    """n frames turned any way round, leaning up to `tilt`"""
    a, b, c = g.uniform(0, 2 * math.pi, n), g.uniform(0, 2 * math.pi, n), tilt * np.sqrt(g.uniform(0, 1, n))
    k = np.stack([np.cos(b), 0 * b, np.sin(b)], 1)
    K = np.zeros((n, 3, 3))
    K[:, 0, 1], K[:, 0, 2], K[:, 1, 0], K[:, 1, 2], K[:, 2, 0], K[:, 2, 1] = -k[:, 2], k[:, 1], k[:, 2], -k[:, 0], -k[:, 1], k[:, 0]
    L = np.eye(3) + np.sin(c)[:, None, None] * K + (1 - np.cos(c))[:, None, None] * (K @ K)
    Y = np.zeros((n, 3, 3))
    Y[:, 0, 0], Y[:, 0, 2], Y[:, 1, 1], Y[:, 2, 0], Y[:, 2, 2] = np.cos(a), np.sin(a), 1, -np.sin(a), np.cos(a)
    return L @ Y


def clear(c, R, h, box):
    """whether boxes (middles (k, y, 3), frames (k, 3, 3), half sides) keep clear of one: the fifteen ways two boxes can be apart"""
    c2, R2, h2 = box
    C, t = np.einsum('kji,jm->kim', R, R2), np.einsum('kji,kyj->kyi', R, c2 - c)
    a = np.abs(C) + 1e-9
    ok = (np.abs(t) > h + (a @ h2)[:, None]).any(-1)
    ok |= (np.abs(np.einsum('kyi,kij->kyj', t, C)) > h2 + np.einsum('kij,i->kj', a, h)[:, None]).any(-1)
    for i in range(3):
        i1, i2 = (i + 1) % 3, (i + 2) % 3
        for j in range(3):
            j1, j2 = (j + 1) % 3, (j + 2) % 3
            far = h[i1] * a[:, i2, j] + h[i2] * a[:, i1, j] + h2[j1] * a[:, i, j2] + h2[j2] * a[:, i, j1]
            ok |= np.abs(t[..., i2] * C[:, None, i1, j] - t[..., i1] * C[:, None, i2, j]) > far[:, None]
    return ok


def contents(name, d, A):
    """what stands in a mixed drink and where: [(middle, frame, half sides, what, whether it goes up and down with the drink)], mm"""
    out, full, floor = [], d['fill'], d['floor']
    rin = lambda y: np.interp(y, np.linspace(0, d['H'], S), A[:, 1]) / MM
    g = np.random.default_rng(sum(ord(c) * (k + 3) for k, c in enumerate(name)))
    if 'straw' in d:
        a, b, r = np.array(d['straw'][0], float), np.array(d['straw'][1], float), d['straw'][2]
        b = b + (b - a) / np.linalg.norm(b - a) * 4
        out.append(((a + b) / 2, frame(b - a), np.array([r, np.linalg.norm(b - a) / 2, r]), 'straw', 0))
    for what, w, l, turn, y in d.get('inside', ()):
        t = math.radians(turn)
        o = np.array([math.sin(t), 0, -math.cos(t)])
        if what == 'leaf':      # (flat against the wall, leaning a little; its length up)
            R = frame(o + g.uniform(-.25, .25, 3))
            up = np.array([0, 1.0, 0]) - R[:, 1] * R[1, 1]
            up /= np.linalg.norm(up)
            R = np.stack([np.cross(R[:, 1], up), R[:, 1], up], 1)
            h = np.array([w, 0.35, l])
            out.append((o * (math.sqrt(rin(y) ** 2 - w * w) - 1.4) + np.array([0, y, 0]), R, h, what, 1))
        else:                   # (a slice stands against it, its rind touching on both sides)
            out.append((o * (math.sqrt((rin(y - w) - 0.3) ** 2 - w * w) - l) + np.array([0, y, 0]), frame(o + np.array([0, g.uniform(-.06, .06), 0])), np.array([w, l, w]), what, 1))
    n, half, up = d.get('ice', (0, 0, 0))
    q0 = np.array([[x, v, z] for x in (-1, 1) for v in (-1, 1) for z in (-1, 1)])

    def fits(c, R, h):
        """whether a lump has room at places (k, y, 3) in frames (k, 3, 3): its corners, as round as they are, within the wall and
        over the floor, and clear of all that is in already"""
        p = c[:, :, None] + np.einsum('kij,mj->kmi', R, q0 * (h - 0.42 * SOFT * h.min()))[:, None]
        ok = ((np.hypot(p[..., 0], p[..., 2]) < rin(p[..., 1]) - 0.25) & (p[..., 1] > floor + 0.2) & (p[..., 1] < d['H'] - 4)).all(-1)
        for m, F, s_, what, _ in out:
            k = ok.any(1)
            if k.any():
                ok[k] &= clear(c[k], R[k], h * 0.985, (m, F, s_ * (np.array([0.8, 1, 0.8]) if what in ('lime', 'orange', 'lemon') else 1)))
        return ok

    K, step = 500, 2.0
    for i in range(n):
        h = half * g.uniform(0.90, 1.08, 3)
        R = turned(g, K, (0.9 if i > 2 else 0.35) if up else (0.06 if i < 3 else 0.7))
        r, a = (rin(full) - half * 0.9) * np.sqrt(g.uniform(0, 1, K)), g.uniform(0, 2 * math.pi, K)
        tall = np.einsum('kij,j->ki', np.abs(R), h)[:, 1]           # (half as high as it stands)
        top = full + half * (0.16 + 0.42 * g.uniform(0, 1, K)) - tall if up else floor + 0.3 + tall
        way = -1 if up else 1
        at = lambda k, t: np.stack([np.broadcast_to((r[k] * np.cos(a[k]))[:, None], t.shape), t, np.broadcast_to((r[k] * np.sin(a[k]))[:, None], t.shape)], -1)
        ok = fits(at(slice(None), top[:, None] + way * step * np.arange(int((full - floor if up else 3 * half) / step))), R, h)
        first = np.where(ok.any(1), ok.argmax(1), 10 ** 6)
        # the one that goes furthest up (or down), out by the wall before the middle; then as close as it goes
        best = int(np.argmin(first * step - 0.12 * r))
        if first[best] >= 10 ** 6:
            print(f'{name}: no room for its lump of ice {i}')
            continue
        c = at([best], (top[best] + way * (first[best] * step - np.arange(step, -0.01, -0.25)))[None])
        ok = fits(c, R[[best]], h)[0]
        out.append((c[0, ok.argmax()], R[best], h, 'ice', up))
    assert len(out) <= ITEMS, name
    return out


def main():
    where = json.loads((SRC / 'labels.json').read_text())
    names = dr.NAMES
    T = np.zeros((len(names) * 3, W, 4), np.float32)
    SH = np.zeros((len(names) * 2, S, 4), np.float16)
    RING, NEED = np.zeros((len(names), rings.WIDE, 4), np.uint8), np.zeros((len(names), 3, rings.HEAD), np.float32)
    info = []
    for i, n in enumerate(names):
        d = dr.D[n]
        P, _ = dr.table(n)
        A, B = shape(n)
        SH[i * 2], SH[i * 2 + 1] = A, B
        p = T[i * 3]
        body = max(q[0] for q in d['shape'])
        (tl, murk, cloud) = d['what']
        p[0] = d['H'] * MM, d['fill'] * MM, d['floor'] * MM, d['wall'] * MM
        p[1] = d['flat'], d['corner'], 0.50 * body * MM, 0.92 * body * MM
        p[2] = (*d['glass'], body * MM)
        p[3] = (*tl, murk)
        p[4] = (*cloud, d.get('settle', 0.0))
        c = d['cap']
        if c:
            p[5] = c[0], c[2] * MM, c[3] * MM, c[4] * MM
            p[6] = (*lin(c[1]), c[6])
            p[7] = (*lin(c[5]), d['foam'] * MM)
        else:
            p[7, 3] = d['foam'] * MM
        for k, (suffix, key) in enumerate((('', 'front'), ('-back', 'back'), ('-neck', 'neck'))):
            q, w = d.get(key), where.get(n + suffix) or where.get(d.get('same', '') + suffix)
            if q and w:
                p[8 + 2 * k] = w['uv'] if not d.get('turned') else (w['uv'][0] + w['uv'][2], w['uv'][1] + w['uv'][3], -w['uv'][2], -w['uv'][3])
                turns = round(q[0] / w['mm'][0]) if (d['paper'] == 1 or d.get('can')) and 'turned' not in d else 1  # (the dispenser's: once, to the front)
                p[9 + 2 * k] = w['layer'] + 16 * max(1, turns), q[0] * MM, q[1] * MM, q[2] * MM
        w = where.get(n + '-top') or where.get(('can' if d.get('can') else d.get('same', '')) + '-top')
        if w:
            p[14] = w['uv']
            p[15, 0] = w['layer'] + 1
        p[15, 1:] = d['paper'], d.get('scuff', 0.0), d['pet']
        fl = d.get('flutes')
        if fl:
            p[16] = fl[0] * MM, fl[1] * MM, fl[2], fl[3] * MM
        # a mug's handle: its ends' heights, how far out, half as wide; half as thick, how square, where it leaves the wall
        if 'handle' in d:
            y0, y1, out_, w_, t_, sq = d['handle']
            p[22] = y0 * MM, y1 * MM, out_ * MM, w_ * MM
            p[23] = t_ * MM, 2 / sq, float(np.interp((y0 + y1) / 2, np.linspace(0, d['H'], S), A[:, 0])) - 0.45 * d['wall'] * MM, 0.0
        # a mixed drink: what has sunk in it, its straw's colour, the things in it (three texels each: middle and reach, less than 0 if it
        # stays where it is when the drink goes down; turn; half sides and what it is)
        if d.get('under'):
            (tl2, murk2, cloud2, mid) = d['under']
            p[25], p[26] = (*tl2, mid * MM), (*cloud2, murk2)
        if d.get('straw'):
            p[27] = (*lin(d['straw'][3]), d['straw'][4] * MM)
        things = contents(n, d, A) if d.get('ice') or d.get('straw') or d.get('inside') else []
        p[24] = len(things), sum(8 * np.prod(h) for m, R, h, what, _ in things if what == 'ice') / max(1e-9, np.trapezoid(np.where((np.linspace(0, d['H'], S) > d['floor']) & (np.linspace(0, d['H'], S) < d['fill']), math.pi * (A[:, 1] / MM) ** 2, 0), np.linspace(0, d['H'], S))), 0.0, 0.0
        for k, (m, R, h, what, up) in enumerate(things):
            reach = np.linalg.norm(h) if what == 'ice' else math.hypot(max(h[0], h[2]), h[1])
            p[28 + 3 * k] = (*(m * MM), reach * MM * (1 if up else -1))
            p[29 + 3 * k] = quat(R)
            p[30 + 3 * k] = (*(h * MM), WHAT[what])
        # the foot: how high its underside is pressed up in the middle, the hollow's floor over that, the ring it stands on
        ring = min((q for q in d['shape'][:12] if q[0] > 6), key=lambda q: (round(q[1], 1), q[0]))[0]
        punt = 0.0 if d['pet'] else d['shape'][0][1]
        p[17] = d['lobes'], d['open'], punt * MM, (0.0 if d['open'] else 0.85 * punt) * MM
        # where the worn rings of a returned bottle are: the lowest and the highest place it is at its widest
        wide = np.nonzero(A[:, 0] > 0.985 * A[:, 0].max())[0] * d['H'] / (S - 1)
        p[20] = wide[0] * MM, wide[-1] * MM, ring * MM, dr.FIZZ.get(n, 0.0)
        # the round uprights that hold the outside and the hollow
        p[21, :2] = bound(d, A[:, 0], B[:, 0]), bound(d, A[:, 1], B[:, 1])
        w = where.get(n + '-press') or where.get(d.get('same', '') + '-press')
        if w and d.get('press'):
            q = d['press']
            p[18] = w['uv']
            p[19] = w['layer'] + 16 * d['press_times'], q[0] * MM, q[1] * MM, q[2] * MM
        p[64:64 + NARC, 0] = arcs(d)
        if d['open']:
            k = len(d['inner'])
            P = dr.sampled(np.vstack([dr.outline(d['shape'][:-k])]), dr.N)
            P[:, :2] *= MM
        T[i * 3 + 1, :dr.N] = P
        T[i * 3 + 2, :dr.NC] = dr.cap(n)
        T[i * 3 + 2, 64:64 + NLEVEL, 0] = levels(n, A, B)
        RING[i], far, most, NEED[i] = rings.fitted(n, T[i * 3:i * 3 + 3])
        p[64:64 + rings.NF, 1], p[64:64 + rings.NF, 2], p[64 + rings.NF, 1:3] = far[0], far[1], most
        p[65 + rings.NF, 1] = rings.stands_on(T[i * 3 + 1, :, :2] * 1000) / (dr.N - 1)
        info.append(dict(id=n, fizz=dr.FIZZ.get(n, 0.0), h=d['H'] * MM, w=2 * body * MM, d=2 * body * MM * d['flat'], fill=d['fill'] * MM, open=bool(d['open']), pet=bool(d['pet']), **({'handle': True} if 'handle' in d else {}),
                         glass=[round(float(x), 3) for x in d['glass']], drink=[round(float(x), 3) for x in tl]))
    OUT.mkdir(parents=True, exist_ok=True)
    f = OUT / 'trade_bottles.bin'
    f.write_bytes(b'BTL2' + struct.pack('<IIIII', len(names), W, S, rings.WIDE, rings.HEAD) + T.astype('<f4').tobytes() + SH.astype('<f2').tobytes() + gathered().astype('<f2').tobytes() + RING.tobytes() + NEED.astype('<f4').tobytes())
    (ROOT / 'src/render/tradeBottles.json').write_text('{ "layers": %d, "meshes": %s, "drinks": [\n  %s\n] }\n' % (max(v['layer'] for v in where.values()) + 1, json.dumps(rings.MESHES), ',\n  '.join(json.dumps(k) for k in info)))
    print(f'{f.name}: {f.stat().st_size // 1024} KB, {len(names)} drinks')
    if '--sheets' in sys.argv:
        sheets(max(v['layer'] for v in where.values()) + 1)


if __name__ == '__main__':
    main()
