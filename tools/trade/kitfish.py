"""The fish of the stalls, 25 Dec 2026 (docs/worklog/fish-session.md): the sea's own, the Fish Kit's (CC0), as they are fried and
smoked. Kobina: "replace our lower quality fishes with them". Before, they were cut out of a scan that came with no licence.

The near level of public/fish/fish.bin and its finished picture (models/fish-kit/work/<kit>_1024.png: tools/fish/pack.mjs), with the
head off or on, no breast fins, the back's and belly's fins trimmed as a cook trims them; the skin browned or smoked from its own scales
and stripes.

  uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless --with mapbox-earcut python tools/trade/kitfish.py
  -> pipeline/cache/trade/kitfish/<name>.npz (p corners of triangles in lengths of the fish, t their places on the picture, n normals, c h r m its
     picture) and <name>.png, <name>_h.png

market/fish.py, stands/fish.py and booths/food.py take them from there (`load`). A fish lies along x, its head end towards +x, its back up (+y), one flank
to +z; its middle on 0."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, str(Path(__file__).parent))
from common import CACHE, ROOT  # noqa: E402

OUT = CACHE / 'kitfish'
KIT = ROOT / 'models/fish-kit/work'
PREP = ROOT / 'models/fish-kit/prep'
BACK, GILL, EYE, JAW, FLAT, BREAST = 0, 7, 6, 8, 1, 4          # (the kit's parts: its own numbers)
FLESH = (0.80, 0.985, 0.76, 0.985)                              # where the cut's own look lies on the picture: free on every kind's (u0, u1, v0, v1)

lin = lambda a: np.where(a <= 0.04045, a / 12.92, ((np.maximum(a, 0) + 0.055) / 1.055) ** 2.4)
srgb = lambda a: np.where(np.clip(a, 0, 1) <= 0.0031308, np.clip(a, 0, 1) * 12.92, 1.055 * np.clip(a, 1e-9, 1) ** (1 / 2.4) - 0.055)
hexlin = lambda c: lin(np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]))
_file = {}


def pack():
    if not _file:
        b = (ROOT / 'public/fish/fish.bin').read_bytes()
        n = struct.unpack_from('<I', b, 4)[0]
        _file.update(b=b, at=8 + n, head=json.loads(b[8:8 + n]))
    return _file


def clip(P, T, x):
    """the triangles behind the plane x (their corners' places on the picture with them), and the cut's edge"""
    p, t, edge = [], [], []
    for a, b in zip(P, T):
        on = a[:, 0] <= x
        if on.all():
            p.append(a), t.append(b)
        elif on.any():
            q, r, new = [], [], []
            for i in range(3):
                j = (i + 1) % 3
                if on[i]:
                    q.append(a[i]), r.append(b[i])
                if on[i] != on[j]:
                    f = (x - a[i, 0]) / (a[j, 0] - a[i, 0])
                    q.append(a[i] + f * (a[j] - a[i])), r.append(b[i] + f * (b[j] - b[i])), new.append(q[-1])
            for k in range(1, len(q) - 1):
                p.append(np.array([q[0], q[k], q[k + 1]])), t.append(np.array([r[0], r[k], r[k + 1]]))
            edge.append(new)
    return np.array(p), np.array(t), np.array(edge).reshape(-1, 2, 3)


def paint(P, T, see, px=1500):
    """flat fins (x, y) laid on a grid of `px` to a fish's length: where the picture is there (its alpha), and each point's place on it"""
    import cv2
    lo = P[..., :2].reshape(-1, 2).min(0) - 0.01
    w, h = (np.ptp(P[..., :2].reshape(-1, 2), axis=0) * px + 0.02 * px).astype(int) + 2
    on, uv = np.zeros((h, w), np.float32), np.zeros((h, w, 2), np.float32)
    H, W = see.shape
    for a, b in zip(P, T):
        q = (a[:, :2] - lo) * px
        m = np.zeros((h, w), np.uint8)
        cv2.fillConvexPoly(m, np.round(q).astype(np.int32), 1)
        y, x = np.nonzero(m)
        k = np.linalg.lstsq(np.c_[q, np.ones(3)], b, rcond=None)[0]
        u = np.c_[x, y, np.ones(len(x))] @ k
        v = see[np.clip((u[:, 1] * H).astype(int), 0, H - 1), np.clip((u[:, 0] * W).astype(int), 0, W - 1)]
        new = v > on[y, x]
        on[y[new], x[new]], uv[y[new], x[new]] = v[new], u[new]
    return on, uv, lo, px


def cutout(P, T, see):
    """flat fins cut out along their painted edge: triangles seen from both sides, a hair apart"""
    import cv2
    import mapbox_earcut as earcut
    on, uv, lo, px = paint(P, T, see)
    m = (cv2.GaussianBlur(on, (0, 0), 2.5) > 0.42).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    p, t = [], []
    for c in cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
        if cv2.contourArea(c) < 150:
            continue
        c = cv2.approxPolyDP(c, 2.2, True)[:, 0]
        if len(c) < 3:
            continue
        i = earcut.triangulate_float64(c.astype(np.float64), np.array([len(c)], np.uint32)).reshape(-1, 3)
        # (its place on the picture: of the nearest point that is there)
        near = np.stack(ndi.distance_transform_edt(on < 0.3, return_indices=True)[1], -1)
        u = uv[tuple(near[c[:, 1], c[:, 0]].T)]
        q = np.c_[c / px + lo, np.zeros(len(c))]
        a, b = q[i], u[i]
        w = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])[:, 2] < 0
        a[w], b[w] = a[w][:, ::-1], b[w][:, ::-1]
        for z, r in ((0.0022, 1), (-0.0022, -1)):
            e = a[:, ::r].copy()
            e[..., 2] = z
            p.append(e), t.append(b[:, ::r])
    return np.concatenate(p), np.concatenate(t)


def source(kit):
    """the kit's own mesh, whole: triangles in lengths of the fish, their places on its picture, the part of each"""
    j, b = json.loads((PREP / f'{kit}.json').read_text()), (PREP / f'{kit}.bin').read_bytes()
    p, uv, fin, i = (np.frombuffer(b, '<u4' if k == 'index' else '<f4', j['at'][k]['bytes'] // 4, j['at'][k]['at']) for k in ('position', 'uv', '_fin', 'index'))
    i = i.reshape(-1, 3).astype(int)
    p = p.reshape(-1, 3).astype(float)
    return p[i] / np.ptp(p[:, 0]), uv.reshape(-1, 2).astype(float)[i], np.floor(fin.reshape(-1, 3)[i[:, 0], 0] + 0.5).astype(int)


def body(name, head=True, fins=False, cut=0.245):
    """a kind's near level (its source with the head off: what the remesher takes down is always the source) as loose triangles (n, 3, 3) in lengths of the fish, and their places on its picture. `head` off: cut behind the gill, the
    cut closed with a flat face of flesh. Its tail (and with `fins` the back's and belly's) cut out along its edge; no breast fins"""
    f = pack()
    k, g = f['head']['kinds'][name], f['head']['near']
    a = {q['name']: np.frombuffer(f['b'], {'i16': '<i2', 'u16': '<u2', 'i8': 'i1', 'u8': 'u1'}[q['type']], g['corners'] * q['size'], f['at'] + q['at']).reshape(-1, q['size']) for q in g['arrays']}
    s, c = k['levels'][0]
    i = np.frombuffer(f['b'], '<u2', c, f['at'] + g['index'][0] + 2 * s).reshape(-1, 3).astype(int)
    P, T, part = a['a0'][:, :3][i] / 32767 * 2, (a['a2'] / 65535)[i], (a['a1'][:, 3].astype(int) >> 3)[i[:, 0]]
    if not head:
        P, T, part = source(k['kit'])
    see = np.asarray(Image.open(KIT / f"{k['kit']}_1024.png").convert('RGBA'))[..., 3] / 255
    flat = part == FLAT
    x = P[flat].mean(1)[:, 0]
    tail = np.zeros(len(P), bool)
    tail[flat] = x < P[..., 0].min() + 0.21
    a, b = cutout(P[tail], T[tail], see)
    skin = (part == BACK) if not head else (part != FLAT) & (part != BREAST)
    P0, T0 = P[skin], T[skin]
    if fins:
        q = [cutout(P[flat & ~tail & w], T[flat & ~tail & w], see) for w in (P.mean(1)[:, 1] > 0, P.mean(1)[:, 1] <= 0)]
        a, b = np.concatenate([a, *(e[0] for e in q)]), np.concatenate([b, *(e[1] for e in q)])
    P, T = np.concatenate([P0, a]), np.concatenate([T0, b])
    if not head:
        P, T, e = clip(P, T, cut)
        mid = e.reshape(-1, 3).mean(0)
        r = np.ptp(e.reshape(-1, 3), 0)[1:] / 2
        v = np.stack([np.tile(mid, (len(e), 1)), e[:, 0], e[:, 1]], 1)
        w = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])[:, 0] < 0
        v[w] = v[w][:, [0, 2, 1]]
        t = np.stack([FLESH[0] + (FLESH[1] - FLESH[0]) * (0.5 + 0.48 * (v[..., 2] - mid[2]) / r[1]), FLESH[2] + (FLESH[3] - FLESH[2]) * (0.5 - 0.48 * (v[..., 1] - mid[1]) / r[0])], -1)
        P, T = np.concatenate([P, v]), np.concatenate([T, t])
    x = P[..., 0]
    return P - [(x.min() + x.max()) / 2, 0, 0], T


def smooth(P):
    """each corner's normal: of all that meets there at less than a right angle"""
    fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    u = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-20)
    _, inv = np.unique(np.round(P.reshape(-1, 3) * 20000).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    at = [[] for _ in range(inv.max() + 1)]
    for c, v in enumerate(inv):
        at[v].append(c // 3)
    N = np.zeros((len(P) * 3, 3))
    for c, v in enumerate(inv):
        q = np.array(at[v])
        q = q[u[q] @ u[c // 3] > 0.3]
        N[c] = fn[q].sum(0)
    return (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-20)).reshape(-1, 3, 3)


def noise(h, w, cell, seed):
    g, out, amp = np.random.default_rng(seed), 0, 1.0
    for o in range(4):
        c = max(cell / 2 ** o, 1.5)
        a = np.asarray(Image.fromarray(g.random((int(h / c) + 3, int(w / c) + 3)).astype(np.float32), 'F').resize((w, h), Image.BICUBIC))
        out, amp = out + amp * a, amp * 0.55
    return (out - out.min()) / np.ptp(out)


def ramp(t, stops):
    t = np.clip(t, 0, 1)
    x, c = np.array([s[0] for s in stops]), np.stack([hexlin(s[1]) for s in stops])
    return np.stack([np.interp(t, x, c[:, k]) for k in range(3)], -1)


def skin(name, how, seed=5, silver=0.0):
    """its picture (linear, 640 x 1,024) as it comes off the fire, how high each point of it stands (px), how rough it is, and how much of its own silver is left (`silver` of the flank). `how`: fried, smoked"""
    kit = pack()['head']['kinds'][name]['kit']
    a = np.asarray(Image.open(KIT / f'{kit}_1024.png').convert('RGBA')).astype(float) / 255
    c = lin(a[..., :3])
    h, w = c.shape[:2]
    l = c @ [0.2126, 0.7152, 0.0722]
    wide = ndi.gaussian_filter(l, 7)
    fine = np.clip(l / np.maximum(wide, 0.012), 0.35, 2.2)               # (its scales, its stripes' edges)
    t = t0 = np.clip(wide / 0.5, 0, 1) ** 0.62
    blot, spot = noise(h, w, 90, seed), noise(h, w, 16, seed + 1)
    if how == 'fried':
        # (gold where it was silver, the back's dark brown kept, scorched here and there; blisters and crumbs of crust)
        # (its own stripes drawn out: they are what tells a fried mackerel from a stick at two metres)
        bars = np.clip(ndi.gaussian_filter(l, 2.5) / np.maximum(ndi.gaussian_filter(l, (12, 26)), 0.01), 0.35, 1.8)
        t = np.clip(0.06 + 0.92 * t + 0.42 * (bars - 1) + 0.12 * (blot - 0.5) + 0.06 * (spot - 0.5), 0, 1)
        col = ramp(t, ((0, '#170a04'), (0.3, '#3e1d0a'), (0.62, '#7e4517'), (0.85, '#a36727'), (1, '#ba8843'))) * (0.5 + 0.5 * fine)[..., None]
        burnt = np.clip((noise(h, w, 46, seed + 2) - 0.76) / 0.14, 0, 1)
        col = col * (1 - 0.4 * burnt[..., None])
        rough, high = 0.40 + 0.22 * spot + 0.15 * burnt, 1.6 * fine + 5 * spot + 2 * noise(h, w, 5, seed + 3)
    else:
        # (bronze over the flank, the back near black, soot in patches; the silver shows through where it was rubbed)
        t = np.clip(0.04 + 0.92 * t + 0.30 * (blot - 0.55), 0, 1)
        col = ramp(t, ((0, '#120b07'), (0.3, '#2b1a10'), (0.62, '#5d3e24'), (0.85, '#8a6136'), (1, '#ad814e'))) * (0.36 + 0.64 * fine)[..., None]
        soot = np.clip((noise(h, w, 60, seed + 2) - 0.58) / 0.2, 0, 1)
        col = col * (1 - 0.65 * soot[..., None])
        rough, high = 0.36 + 0.3 * soot + 0.08 * spot, 2.2 * fine + 3 * noise(h, w, 24, seed + 3)
    bare = np.clip(t0 * 2.2 - 1.05, 0, 1) * np.clip(noise(h, w, 70, seed + 6) * 2.6 - 0.95, 0, 1) * silver
    col = col * (1 - bare[..., None]) + np.array([0.36, 0.315, 0.245]) * (0.45 + 0.55 * np.minimum(fine, 1.5))[..., None] * bare[..., None]
    # the cut: flesh, darker to its edge, the backbone's pale dot
    y0, y1, x0, x1 = (int(v * n) for v, n in ((FLESH[2], h), (FLESH[3], h), (FLESH[0], w), (FLESH[1], w)))
    gy, gx = np.mgrid[y0 - 6:y1 + 6, x0 - 6:x1 + 6]
    r = np.hypot((gx - (x0 + x1) / 2) / (x1 - x0) * 2, (gy - (y0 + y1) / 2) / (y1 - y0) * 2)
    k = noise(*r.shape, 14, seed + 4)
    meat = ramp(0.85 - 0.75 * np.clip(r, 0, 1) ** 3 + 0.5 * (k - 0.5), ((0, '#2a1207'), (0.35, '#94602f'), (1, '#dcbc92')) if how == 'fried' else ((0, '#1c0f08'), (0.5, '#5a2f1a'), (1, '#8d5636')))
    bone = np.clip((0.16 - np.hypot((gx - (x0 + x1) / 2) / (x1 - x0) * 2, (gy - (y0 + y1) / 2) / (y1 - y0) * 2 + 0.12)) / 0.05, 0, 1)[..., None]
    # (and the hollow it was gutted from, towards its belly)
    hole = np.clip((1 - np.hypot((gx - (x0 + x1) / 2) / (x1 - x0) * 2 / 0.30, ((gy - (y0 + y1) / 2) / (y1 - y0) * 2 - 0.50) / 0.36)) / 0.25, 0, 1)[..., None]
    meat = meat * (1 - hole) + hexlin('#2b120a') * hole
    s = (slice(max(0, y0 - 6), min(h, y1 + 6)), slice(max(0, x0 - 6), min(w, x1 + 6)))
    fit = (slice(0, s[0].stop - s[0].start), slice(0, s[1].stop - s[1].start))
    col[s] = (meat * (1 - bone) + hexlin('#c9a878') * bone)[fit]
    high[s], rough[s], bare[s] = (6 * k)[fit], 0.6, 0
    return np.clip(col, 0.003, 0.8), high, np.clip(rough - 0.06 * bare, 0.15, 0.95), bare


def slope(height, k):
    gy, gx = np.gradient(height)
    n = np.stack([-gx * k, gy * k], -1)
    return n / np.sqrt(1 + (n ** 2).sum(-1, keepdims=True))


def load(tag):
    """a made one: P (n, 3, 3), T (n, 3, 2), its corners' normals, its picture (linear), how high (px), how rough, how silver"""
    z = np.load(OUT / f'{tag}.npz')
    return tuple(z[k].astype(np.float64) for k in ('p', 't', 'n', 'c', 'h', 'r', 'm'))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for tag, name, how, head, fins in (('mackerel-fried', 'mackerel', 'fried', 0, 0), ('mackerel-smoked', 'mackerel', 'smoked', 0, 0), ('sardinella-smoked', 'sardinella', 'smoked', 1, 0),
                                       ('bonga-smoked', 'bonga', 'smoked', 1, 0), ('sardinella-fried', 'sardinella', 'fried', 1, 1), ('anchovy-fried', 'anchovy', 'fried', 1, 1)):
        P, T = body(name, head, fins)
        c, high, rough, bare = skin(name, how, silver={'mackerel-smoked': 0.7, 'mackerel-fried': 0.35, 'sardinella-smoked': 0.4}.get(tag, 0.0))
        np.savez_compressed(OUT / f'{tag}.npz', p=P.astype(np.float32), t=T.astype(np.float32), n=smooth(P).astype(np.float32), c=c.astype(np.float32), h=high.astype(np.float32), r=rough.astype(np.float32), m=bare.astype(np.float32))
        Image.fromarray(np.round(srgb(c) * 255).astype(np.uint8)).save(OUT / f'{tag}.png')
        Image.fromarray(np.round(np.clip((high - high.min()) / np.ptp(high), 0, 1) * 255).astype(np.uint8)).save(OUT / f'{tag}_h.png')
        print(f'{tag:18s} {len(P):5d} triangles, {np.ptp(P.reshape(-1, 3), 0).round(3)} of its length')
