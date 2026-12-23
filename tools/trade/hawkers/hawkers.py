"""What Accra's hawkers and head porters carry, and the bofrot and nkate cake heaps of the stands (19 Dec 2026;
docs/worklog/markets-hawkers.md). Every load stands with its foot at y 0 on the head ring, its middle over the head.

  atlas()    the family's one picture: bofrot and nkate cake out of Kobina's photographs (their light taken out), timber
             from market_stock.glb, bark and weave from CC0 scans, the goods in plastic from bake.py
  load_*()   the pieces, near and mid from the same numbers

  uv run --no-project --with numpy --with pillow python tools/trade/hawkers/hawkers.py
"""
import io
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import bottles as bt  # noqa: E402
from common import CACHE, CLEAR, PLAIN, ROOT, TEX, Mesh, check, trp1  # noqa: E402

D = CACHE / 'hawkers'
REF = Path('/Users/kobina/Documents/models and refs')
S = 1024
G = 8                                                   # the gutter round a chart (px)
to_lin = lambda a: np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
to_srgb = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
opened = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(np.float64) / 255
fit = lambda a, w, h: np.asarray(Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float64) / 255


def blur(a, r):
    """a Gaussian blur of `r` pixels, near enough: three boxes one after another, the edges held"""
    k = max(1, round(r))
    for ax in (0, 1):
        for _ in range(3):
            q = np.pad(a, [(k + 1, k) if i == ax else (0, 0) for i in range(a.ndim)], 'edge').cumsum(ax)
            n = a.shape[ax]
            a = (np.take(q, np.arange(2 * k + 1, 2 * k + 1 + n), ax) - np.take(q, np.arange(n), ax)) / (2 * k + 1)
    return a


# ---------------------------------------------------------------- the picture
class Atlas:
    def __init__(self):
        self.col, self.nrm, self.orm = np.full((S, S, 3), 0.5), np.full((S, S, 2), 0.5), np.ones((S, S, 3)) * [1, 0.7, 0]
        self.mask, self.h = np.zeros((S, S)), np.ones((S, S))
        self.x = self.y = self.row = 0
        self.at = {}

    def put(self, name, col, nrm=None, rough=0.6, occ=1.0, mask=0.0):
        """a chart laid in (tallest first), its edges run out into the gutter; its place as u0, v0, u1, v1"""
        h, w = col.shape[:2]
        if self.x + w + 2 * G > S:
            self.x, self.y, self.row = 0, self.y + self.row, 0
        assert self.y + h + 2 * G <= S, f'{name}: the picture is full'
        x, y = self.x, self.y
        pad = lambda a: np.pad(a, ((G, G), (G, G)) + ((0, 0),) * (a.ndim - 2), 'edge')
        sl = np.s_[y:y + h + 2 * G, x:x + w + 2 * G]
        self.col[sl] = pad(col[..., :3])
        self.nrm[sl] = 0.5 if nrm is None else pad(nrm[..., :2])
        self.orm[sl] = pad(np.stack([np.broadcast_to(occ, (h, w)), np.broadcast_to(rough, (h, w)), np.zeros((h, w))], -1))
        self.mask[sl] = pad(np.broadcast_to(mask, (h, w)))
        self.x, self.row = x + w + 2 * G, max(self.row, h + 2 * G)
        self.at[name] = ((x + G) / S, (y + G) / S, (x + G + w) / S, (y + G + h) / S)

    def save(self):
        px = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
        Image.fromarray(px(np.concatenate([self.col, self.mask[..., None]], -1))).save(D / 'layer0_albedo.png')
        half = lambda a: Image.fromarray(px(a)).resize((512, 512), Image.LANCZOS)
        half(np.concatenate([self.nrm, self.h[..., None]], -1)).save(D / 'layer0_normal.png')
        half(self.orm).save(D / 'layer0_orm.png')


def bumps(lum, k, r=1.0):
    """a normal from a picture's own brightness (the small relief a photograph holds)"""
    h = lum - blur(lum, 8)
    h = blur(h, r)
    gy, gx = np.gradient(h)
    return np.stack([0.5 - gx * k, 0.5 + gy * k], -1)


def flat_light(a, r, keep=0.15):
    """a photograph's own light taken out: each place's brightness over that of its surroundings (linear in and out)"""
    lum = a.mean(-1)
    low = blur(lum, r)
    return a * ((np.median(low) / np.maximum(low, 0.02)) ** (1 - keep))[..., None]


def tame(f, colour, keep=0.5, knee=1.5):
    """a photograph's surface as a plain colour with its own marks: the glints pulled in under `knee` times its middle
    brightness, its tint `keep` its own and the rest `colour`'s (linear)"""
    colour = np.array(colour)
    lum = f.mean(-1) / np.median(f.mean(-1))
    soft = np.where(lum > 1, 1 + (knee - 1) * (1 - np.exp(-(lum - 1) / (knee - 1))), lum)
    hue = f / np.maximum(f.mean(-1, keepdims=True), 1e-3)
    hue = np.minimum(hue / np.median(hue, axis=(0, 1)), 1.6)
    return np.clip(colour * (keep * hue + 1 - keep) * soft[..., None], 0, 1)


def glb_image(path, k):
    b = Path(path).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    v = j['bufferViews'][j['images'][k]['bufferView']]
    o = 28 + n + v.get('byteOffset', 0)
    return Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB')


def strip(im, a, b, wide, w, h):
    """a plank out of a picture: from `a` to `b` along its middle, `wide` pixels across, laid flat as w x h"""
    (ax, ay), (bx, by) = a, b
    L = math.hypot(bx - ax, by - ay)
    ux, uy = (bx - ax) / L, (by - ay) / L
    q = [(ax + uy * wide / 2, ay - ux * wide / 2), (ax - uy * wide / 2, ay + ux * wide / 2), (bx - uy * wide / 2, by + ux * wide / 2), (bx + uy * wide / 2, by - ux * wide / 2)]
    return np.asarray(im.transform((w, h), Image.QUAD, [c for p in q for c in p], Image.BICUBIC)).astype(np.float64) / 255


SACHETS = ('belvik', 'fire')                          # Royal Belvik and Fire Spring: Kobina's two waters
BALLS = [(608, 192, 148), (570, 472, 146), (852, 365, 142)]


def atlas():
    A = Atlas()
    src = D / 'src'
    bake = lambda n, w, h: (fit(filled(src / f'bake_{n}.png'), w, h), fit(opened(src / f'bake_{n}_n.png'), w, h))

    def filled(p):
        """a render whose empty ground takes the colour of the nearest of it in its row (no dark line at an edge)"""
        im = np.asarray(Image.open(p).convert('RGBA')).astype(np.float64) / 255
        a, c = im[..., 3], im[..., :3].copy()
        for y in range(len(c)):
            on = np.where(a[y] > 0.98)[0]
            if len(on):
                near = on[np.clip(np.searchsorted(on, np.arange(len(a[y]))), 0, len(on) - 1)]
                left = on[np.clip(np.searchsorted(on, np.arange(len(a[y])), 'right') - 1, 0, len(on) - 1)]
                x = np.arange(len(a[y]))
                c[y] = np.where((np.abs(near - x) < np.abs(left - x))[:, None], c[y, near], c[y, left])
        rows = np.where((a > 0.98).any(1))[0]
        return c[np.clip(np.arange(len(c)), rows[0], rows[-1])]

    # --- tallest first: the goods in plastic
    c, n = bake('chips', 128, 350)
    A.put('chips', c, n, 0.22)
    for k in bt.NAMES:
        c, n = bake(k, round(2040 * bt.widest(k)), round(1000 * bt.B[k]['H']))
        n[..., 0] = 0.5                                  # (round already: the model's own shape)
        A.put(k, c, n, 0.12)
    # --- yam skin: a brown bark, fine and long, over the model's length
    b = opened(ROOT / 'tools/veg/barks/bark_brown_02_diff_2k.jpg')[300:1500, 200:1100]
    b = flat_light(to_lin(b), 60)
    lum = b.mean(-1, keepdims=True)
    # (its furrows shallower than a tree's: skin, not bark; blotched paler where it rubbed in the sack)
    big = fit(np.repeat(np.random.default_rng(4).random((9, 7))[..., None], 3, -1), b.shape[1], b.shape[0])[..., :1]
    b = np.clip((lum / lum.mean()) ** 0.22 * (0.72 + 0.6 * big) * np.array([0.270, 0.165, 0.092]), 0.01, 1)
    b = fit(to_srgb(b), 176, 240)
    A.put('yam', b, bumps(b.mean(-1), 3), 0.92)
    c, n = bake('crinkle', 160, 160)
    A.put('crinkle', c, n, 0.25)
    A.put('basket', *paint_grey(*bake('basket', 248, 124)), 0.45, mask=1.0)
    # --- bofrot: three of the photograph's balls, seen from over them
    im = to_lin(opened(REF / 'bofrot-feat.webp'))
    for k, (x, y, r) in enumerate(BALLS):
        c = im[y - r:y + r, x - r:x + r]
        yy, xx = np.mgrid[-1:1:2 * r * 1j, -1:1:2 * r * 1j]
        d = np.hypot(xx, yy)
        # (its light from above taken out, then each corner of the square takes the rim's colour)
        f = flat_light(c, r * 0.28, 0.1)
        f = tame(f, [(0.34, 0.125, 0.030), (0.42, 0.175, 0.045), (0.27, 0.088, 0.022)][k], 0.35, 1.45)
        kk = np.minimum(1, 0.86 / np.maximum(d, 1e-6))
        iy, ix = ((yy * kk + 1) / 2 * (2 * r - 1)).astype(int), ((xx * kk + 1) / 2 * (2 * r - 1)).astype(int)
        f = np.clip(f[iy, ix], 0, 1)
        c = fit(to_srgb(f), 200, 200)
        A.put(f'ball{k}', c, bumps(c.mean(-1), 5), 0.38)
    # --- nkate cake: a slab's face and its cut edge
    im = to_lin(opened(REF / '79F15C97-B343-40FA-BE65-DB7411F1322C.jpeg'))
    f = flat_light(im[965:1215, 225:540], 40, 0.1)
    f = tame(f, (0.40, 0.175, 0.042), 0.5, 2.1)
    c = fit(to_srgb(f), 264, 192)
    A.put('nkate', c, bumps(c.mean(-1), 7), 0.22)
    f = flat_light(im[1208:1262, 880:1060], 30, 0.2)
    f = tame(f, (0.50, 0.27, 0.09), 0.4, 1.6)
    A.put('nkate_edge', fit(to_srgb(f), 120, 36), None, 0.45)
    # --- the sack: a polypropylene weave (a CC0 hessian scan, whitened), its print worn at the creases
    w = opened(ROOT / 'public/data/v1/npc/fabrics/hessian_380/diff.jpg').mean(-1)
    w = np.tile(w, (2, 2))[:640, :1024]
    w = w / blur(w, 20)
    p = np.asarray(Image.open(src / 'print_sack.png')).astype(np.float64) / 255
    rng = np.random.default_rng(3)
    wear = fit(np.repeat(rng.random((40, 64))[..., None], 3, -1), 1024, 640)[..., 0]
    a = p[..., 3] * np.clip(1.25 - 0.9 * np.clip(wear - 0.45, 0, 1), 0, 1) * 0.92
    body = np.array([0.66, 0.645, 0.59]) * (0.55 + 0.45 * w)[..., None] * (0.92 + 0.12 * wear)[..., None]
    sk = body * (1 - a[..., None]) + to_lin(p[..., :3]) * a[..., None] * (0.7 + 0.3 * w[..., None])
    c = fit(to_srgb(np.clip(sk, 0, 1)), 316, 201)
    A.put('sack', c, bumps(c.mean(-1), 2.5), 0.62)
    for k in SACHETS:
        c, n = bake('sachet-' + k, 120, 133)
        A.put('sachet-' + k, c, n, 0.14)
    warm = lambda c: to_srgb(np.clip(to_lin(c) * [1.22, 1.0, 0.72], 0, 1))
    c, n = bake('bread_top', 272, 116)
    c = warm(c)
    n[..., 1] = 1 - n[..., 1]                            # (rendered from over it with its far side down: turned back)
    A.put('bread_top', c[::-1], n[::-1], 0.28)
    c, n = bake('bread_side', 272, 106)
    A.put('bread_side', warm(c), n, 0.28)
    # --- raw timber: two planks of the market stock's crates, lighter and yellower (new sawn wawa)
    im = glb_image(REF / 'market_stock.glb', 0)
    for k, (a, b, wide) in enumerate((((52, 88), (135, 332), 40), ((512, 226), (706, 122), 40))):
        c = to_lin(strip(im, a, b, wide, 300, 40))
        c = flat_light(c, 24, 0.5)
        lum = c.mean(-1, keepdims=True)
        c = to_srgb(np.clip((lum / np.median(lum)) ** 0.8 * np.array([0.50, 0.335, 0.175]), 0, 1))
        A.put(f'wood{k}', c, bumps(c.mean(-1), 4), 0.75)
    # --- the head ring's cloth: a wax print, drawn as the printers draw it, on a CC0 plain weave, rolled round
    A.put('cloth', *wax(), 0.82)
    A.save()
    (D / 'charts.json').write_text(json.dumps(A.at, indent=1))
    return A.at


def paint_grey(c, n):
    lum = to_lin(c).mean(-1)
    g = np.clip(0.214 * lum / np.percentile(lum, 80), 0, 1)
    return to_srgb(np.repeat(g[..., None], 3, -1)), n


def wax():
    W, H = 900, 375
    im = Image.new('RGB', (W, H), (236, 160, 28))
    d = ImageDraw.Draw(im)
    for i in range(-1, 11):
        for j in range(-1, 8):
            x, y = i * 90 + (45 if j % 2 else 0), j * 60 + 20
            d.ellipse([x - 30, y - 30, x + 30, y + 30], fill=(120, 34, 20))
            d.ellipse([x - 24, y - 24, x + 24, y + 24], fill=(244, 206, 92))
            for k in range(8):
                a = k * math.pi / 4
                d.ellipse([x + 15 * math.cos(a) - 5, y + 15 * math.sin(a) - 5, x + 15 * math.cos(a) + 5, y + 15 * math.sin(a) + 5], fill=(26, 60, 110))
            d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(190, 48, 26))
            d.ellipse([x + 40, y + 6, x + 50, y + 16], fill=(120, 34, 20))
    c = to_lin(np.asarray(im).astype(np.float64) / 255)
    w = np.tile(opened(ROOT / 'public/data/v1/npc/fabrics/rough_linen/diff.jpg').mean(-1), (2, 2))[:H, :W]
    # (rolled: folds run slantwise along it, darker in their hollows)
    y, x = np.mgrid[0:H, 0:W]
    fold = 0.5 + 0.5 * np.sin((x * 0.55 + y) / H * 2 * math.pi * 3 + 0.9 * np.sin(x / W * 6 * math.pi))
    c = c * (w / blur(w, 20))[..., None] * (0.45 + 0.55 * fold ** 0.6)[..., None]
    gy, gx = np.gradient(fold)
    n = np.stack([0.5 - gx * 10, 0.5 + gy * 10], -1)
    return fit(to_srgb(np.clip(c, 0, 1)), 400, 64), fit(np.dstack([n, n[..., :1]]), 400, 64)


# ---------------------------------------------------------------- the shapes
U = {}


def rect(name, u0=0.0, v0=0.0, u1=1.0, v1=1.0):
    a, b, c, d = U[name]
    return a + (c - a) * u0, b + (d - b) * v0, a + (c - a) * u1, b + (d - b) * v1


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def frame(up, turn):
    """the turn that stands y on `up`, turned about it"""
    up = unit(np.asarray(up, float))
    x = np.cross([0, 0, 1.0], up)
    x = unit(x) if np.linalg.norm(x) > 1e-3 else np.array([1.0, 0, 0])
    z = np.cross(x, up)
    c, s = math.cos(turn), math.sin(turn)
    return np.stack([x * c + z * s, up, z * c - x * s], 1)


def lay(m, pos, nrm, uv, idx, R=np.eye(3), at=(0, 0, 0), occ=255, **k):
    """a part turned, moved and added; its triangles made to face their normals"""
    p, n = np.asarray(pos, float) @ R.T + at, unit(np.asarray(nrm, float)) @ R.T
    i = np.asarray(idx).reshape(-1, 3)
    f = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]])
    keep = np.linalg.norm(f, axis=1) > 1e-10
    i, f = i[keep], f[keep]
    away = np.einsum('ij,ij->i', f, n[i].mean(1)) < 0
    i[away] = i[away][:, ::-1]
    m.add(p, n, uv, i.reshape(-1), occ=occ(p) if callable(occ) else occ, **k)


def grid_idx(nx, ny):
    return [q for j in range(ny) for i in range(nx) for a in [j * (nx + 1) + i] for q in (a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1)]


def deep(y0, y1, low=95):
    """how open a place of a heap is, by its height in it"""
    return lambda p: np.clip(low + (255 - low) * np.clip((p[:, 1] - y0) / max(y1 - y0, 1e-6), 0, 1) ** 0.7, 0, 255).astype(np.uint8)


def ball(m, at, r, axis, turn, k, near, occ):
    """a ball but for what is under it (from along `axis` to well past its waist), its photograph laid over it"""
    n = 6 if near else 5
    rings = [0.0, 0.78, 1.5, 2.25] if near else [0.0, 0.95, 2.0]
    pos, nrm, uv = [(0, 1, 0)], [(0, 1, 0)], [(0.5, 0.5)]
    for q, t in enumerate(rings[1:]):
        for e in range(n):
            a = 2 * math.pi * (e + 0.5 * q) / n
            d = (math.sin(t) * math.cos(a), math.cos(t), math.sin(t) * math.sin(a))
            pos.append(d)
            nrm.append(d)
            s = min(t / rings[-1], 1) ** 0.85 * 0.47
            uv.append((0.5 + s * math.cos(a), 0.5 + s * math.sin(a)))
    idx = [x for e in range(n) for x in (0, 1 + e, 1 + (e + 1) % n)]
    for q in range(len(rings) - 2):
        b = 1 + q * n
        idx += [x for e in range(n) for x in (b + e, b + n + e, b + (e + 1) % n, b + (e + 1) % n, b + n + e, b + n + (e + 1) % n)]
    u = rect(f'ball{k % 3}')
    uv = [(u[0] + (u[2] - u[0]) * a, u[1] + (u[3] - u[1]) * b) for a, b in uv]
    lay(m, np.array(pos) * r * [1, 0.93, 1.03], nrm, uv, idx, frame(axis, turn), at, occ, kind=TEX)


def heap_spots(rng, rx, rz, layers, near):
    """balls heaped as they lie: rows of them touching, each layer in the hollows of the one under it and a ball
    narrower all round, over a dark mound (what is seen between them); none where others cover them: each ball's (middle, radius, axis, turn,
    picture), the heap's height, the mound's outline"""
    R = 0.036 if near else 0.050
    step, up = 2 * R * 0.96, R * (1.5 if near else 1.22)
    if not near:
        layers -= 1
    spots = []
    for q in range(layers):
        ax, az = rx - R - q * R * 0.95, rz - R - q * R * 0.95
        for j in range(-4, 5):
            z = (j + (0.333 * (q % 3))) * step * 0.866
            for i in range(-5, 6):
                x = (i + 0.5 * ((j + q) % 2)) * step
                if (x / max(ax, R * 0.5)) ** 2 + (z / max(az, R * 0.5)) ** 2 <= 1.03:
                    spots.append((q, x, z))
    got = []
    for q, x, z in spots:
        over = sum(1 for r, u, v in spots if r == q + 1 and math.hypot(u - x, v - z) < step * 0.8)
        edge = (x / (rx - R)) ** 2 + (z / (rz - R)) ** 2 > 0.50 if q == 0 else True
        if over < 3 or edge:
            got.append((q, x, z))
    h = R + (layers - 1) * up
    # (inside the balls' middles at every height, its top under the last layer's)
    top = R * 0.6 + (layers - 2) * up
    prof = [(max(0.02, 1 - (1.75 * R + 0.95 * R * y / up) / rx), max(0.02, 1 - (1.75 * R + 0.95 * R * y / up) / rz), y) for y in ((0, top * 0.5, top) if near else (0, top))]
    out = []
    for q, x, z in got:
        c = np.array([x, R * 0.93 + q * up, z]) + [rng.uniform(-0.004, 0.004), 0, rng.uniform(-0.004, 0.004)]
        axis = unit(np.array([x / rx * 0.8, 0.9, z / rz * 0.8]))
        out.append((c, R * rng.uniform(0.95, 1.07), axis + rng.normal(0, 0.12, 3), rng.uniform(0, 6.28), int(rng.integers(3))))
    return out, h, prof


def heap(m, rng, at, rx, rz, layers, near):
    got, h, prof = heap_spots(rng, rx, rz, layers, near)
    R = 0.036 if near else 0.050
    core = Mesh()
    n = 10 if near else 6
    # (narrower at mid, where fewer and larger balls leave its foot open)
    cx, cz = (rx, rz) if near else (rx * 0.72, rz * 0.72)
    ring = lambda q, e: (cx * prof[q][0] * math.cos(2 * math.pi * e / n), prof[q][2], cz * prof[q][1] * math.sin(2 * math.pi * e / n))
    for e in range(n):
        for q in range(len(prof) - 1):
            core.quad([ring(q, e + 1), ring(q, e), ring(q + 1, e), ring(q + 1, e + 1)], kind=PLAIN, colour='#5a2f14', gloss=40, occ=80)
        core.add([ring(len(prof) - 1, e + 1), ring(len(prof) - 1, e), (0, h - R, 0)], [(0, 1, 0)] * 3, [(0, 0)] * 3, [0, 1, 2], kind=PLAIN, colour='#5a2f14', gloss=40, occ=90)
    core.p = [np.asarray(c, np.float32) + np.asarray(at, np.float32) for c in core.p]
    m.join(core)
    for c, r, axis, turn, k in got:
        ball(m, c + at, r, axis, turn, k, near, deep(at[1], at[1] + h, 130))


def basin(m, r, h, near, colour='#ffffff', paint=1, foot=0.62, gloss=165):
    """a plastic bowl with a rolled rim, inside and out"""
    n = 16 if near else 9
    f = r * foot
    prof = [(f, 0), (r * 0.86, h * 0.45), (r * 0.965, h * 0.93), (r * 1.0, h * 0.95), (r * 1.0, h), (r * 0.955, h), (r * 0.85, h * 0.5)] if near else \
        [(f, 0), (r * 0.93, h * 0.6), (r, h), (r * 0.94, h * 0.9)]
    m.lathe([(0, 0.0), (f, 0)], n, kind=PLAIN, colour=colour, paint=paint, gloss=gloss, occ=120)
    m.lathe(prof, n, kind=PLAIN, colour=colour, paint=paint, gloss=gloss)
    y = h * (0.42 if near else 0.55)
    m.lathe([(r * 0.90, y), (0, y)], n, kind=PLAIN, colour=colour, paint=paint, gloss=gloss, occ=90)


def bottle(m, name, at, turn, near, lean=(0, 1, 0), occ=255, low=0.0, size=1.0):
    """a bottle in its own outline (bottles.py), its picture on each half of it (so its label reads from both sides);
    `low`: what is under this height is hidden and is not made"""
    b, H, R = bt.B[name], bt.B[name]['H'], bt.widest(name)
    cr, ch, _ = b['cap']
    ys = bt.rings(name, 11) if near else bt.rings(name, 6)
    ys = [low] + [y for y in ys if y > low + 0.004]
    prof = [(float(bt.radius(name, y)[0]), y) for y in ys] + [(cr, H - ch), (cr, H)]
    if not near:
        prof = [prof[0]] + [p for p in prof[1:-2] if p[1] > low + 0.02 and p[0] > 0.016] + [(cr, H)]
    half = 3 if near else 2
    pos, nrm, uv, idx = [], [], [], []
    u = rect(name)
    P = np.array(prof)
    d = np.gradient(P, axis=0)
    w = unit(np.stack([d[:, 1], -d[:, 0]], -1))
    w[-1] = (0.98, 0.2)
    for s in (0, 1):
        b0 = len(pos)
        for (r, y), (nr, ny) in zip(prof, w):
            for e in range(half + 1):
                a = math.pi * e / half
                c, si = math.cos(a), math.sin(a) * (1 if s else -1)
                c = c if s else -c
                pos.append((r * c, y, r * si))
                nrm.append((nr * c, ny, nr * si))
                # (the picture is the bottle seen flat on: a place's place across it; seen from outside, its right is +u)
                f = 0.485 * r / R * c
                f = 0.5 + f if s else 0.5 - f
                uv.append((u[0] + (u[2] - u[0]) * f, u[3] - (u[3] - u[1]) * min(y / H, 0.995)))
        idx += [b0 + q for q in grid_idx(half, len(prof) - 1)]
    # (the cap's top)
    b0, sides = len(pos), 6 if near else 4
    for e in range(sides):
        a = 2 * math.pi * e / sides
        pos.append((cr * math.cos(a), H, cr * math.sin(a)))
        nrm.append((0, 1, 0))
        uv.append((u[0] + (u[2] - u[0]) * (0.5 + 0.12 * math.cos(a)), u[1] + (u[3] - u[1]) * (0.03 + 0.015 * math.sin(a))))
    idx += [b0 + q for e in range(1, sides - 1) for q in (0, e, e + 1)]
    lay(m, np.array(pos) * size, nrm, uv, idx, frame(lean, turn), at, occ, kind=TEX)


def pillow(m, name, at, w, h, t, R, near, occ, both=True, nx=2, ny=2):
    """a filled pack: a sheet w x h, bulged `t`, its picture on its face (and its back)"""
    if not near:
        nx = ny = 1
    u = rect(name)
    for s in (1, -1) if both else (1,):
        pos, nrm, uv = [], [], []
        for j in range(ny + 1):
            for i in range(nx + 1):
                a, b = 2 * i / nx - 1, 2 * j / ny - 1
                e = (1 - a * a) * (1 - b * b)
                pos.append((a * w / 2, s * (t * e if near else t * 0.35 if both else 0), -b * h / 2))
                nrm.append((a * 0.45, s, -b * 0.3))
                uv.append((u[0] + (u[2] - u[0]) * (0.5 + s * 0.5 * a), u[3] - (u[3] - u[1]) * (b + 1) / 2))
        lay(m, pos, nrm, uv, grid_idx(nx, ny), R, at, occ, kind=TEX)


def shard(m, at, w, l, t, curl, R, cut, near, occ):
    """a piece of nkate cake: a slab cut slantwise and curled as it cooled, its edges showing the nuts"""
    seg = 2 if near else 1
    skew, a0, b0 = cut[0] * w, cut[1], cut[2]
    u = rect('nkate', a0, b0, a0 + 0.55, b0 + 0.6)
    e0 = rect('nkate_edge')
    line = []
    for k in range(seg + 1):
        f = k / seg - 0.5
        th = curl * f
        x = l * f if abs(curl) < 1e-3 else l / curl * math.sin(th)
        y = 0 if abs(curl) < 1e-3 else l / curl * (1 - math.cos(th))
        line.append((x, y, th))
    def face(s):
        pos, nrm, uv = [], [], []
        for k, (x, y, th) in enumerate(line):
            for z in (-1, 1):
                pos.append((x - math.sin(th) * t / 2 * s + skew * z / 2, y + math.cos(th) * t / 2 * s, z * w / 2))
                nrm.append((-math.sin(th) * s, math.cos(th) * s, 0))
                uv.append((u[0] + (u[2] - u[0]) * k / seg, u[1] + (u[3] - u[1]) * (z + 1) / 2))
        return pos, nrm, uv
    top, bot = face(1), face(-1)
    idx = [q for k in range(seg) for q in (2 * k, 2 * k + 1, 2 * k + 3, 2 * k, 2 * k + 3, 2 * k + 2)]
    lay(m, *top, idx, R, at, occ, kind=TEX)
    if near:
        lay(m, *bot, idx, R, at, occ, kind=TEX)
    # (the cut round it)
    tp, bp = np.array(top[0]), np.array(bot[0])
    for side, zz in ((0, -1), (1, 1)):
        if not near and side:
            continue
        pos = [q for k in range(seg + 1) for q in (tp[2 * k + side], bp[2 * k + side])]
        uv = [q for k in range(seg + 1) for q in ((e0[0] + (e0[2] - e0[0]) * k / seg, e0[1]), (e0[0] + (e0[2] - e0[0]) * k / seg, e0[3]))]
        lay(m, pos, [(0, 0, zz)] * len(pos), uv, idx, R, at, occ, kind=TEX)
    if near:
        for k, s in ((0, -1), (seg, 1)):
            pos = [tp[2 * k], bp[2 * k], tp[2 * k + 1], bp[2 * k + 1]]
            uv = [(e0[0], e0[1]), (e0[0], e0[3]), (e0[0] + (e0[2] - e0[0]) * 0.6, e0[1]), (e0[0] + (e0[2] - e0[0]) * 0.6, e0[3])]
            lay(m, pos, [(s, 0, 0)] * 4, uv, [0, 1, 3, 0, 3, 2], R, at, occ, kind=TEX)


def pile(rng, n, rx, rz, a, b, t, dome=0.0, tries=60):
    """flat things dropped one by one where they lie lowest: their middles, the way up each lies, their turns"""
    N = 72
    g = np.zeros((N, N))
    xs = np.linspace(-1, 1, N)
    X, Z = np.meshgrid(xs * rx, xs * rz, indexing='ij')
    out = []
    for _ in range(n):
        best = None
        for _ in range(tries):
            r, th, tu = math.sqrt(rng.random()), rng.random() * 2 * math.pi, rng.random() * 2 * math.pi
            x, z = r * math.cos(th) * max(rx - a * 0.35, 0.01), r * math.sin(th) * max(rz - a * 0.35, 0.01)
            c, s = math.cos(tu), math.sin(tu)
            q = np.abs((X - x) * c - (Z - z) * s) / a * 2, np.abs((X - x) * s + (Z - z) * c) / b * 2
            f = (q[0] < 1) & (q[1] < 1)
            if f.sum() < 4:
                continue
            h = g[f]
            y = np.percentile(h, 80)
            k = y + dome * r * r
            if best is None or k < best[0]:
                best = (k, x, y, z, tu, f)
        _, x, y, z, tu, f = best
        M = np.stack([X[f] - x, Z[f] - z, np.ones(f.sum())], 1)
        gx, gz, c0 = np.linalg.lstsq(M, g[f], rcond=None)[0]
        gx, gz = np.clip([gx, gz], -0.45, 0.45)
        up = unit(np.array([-gx + rng.normal(0, 0.06), 1, -gz + rng.normal(0, 0.06)]))
        y = np.percentile(g[f], 55) + t / 2
        out.append((np.array([x, y, z]), up, tu))
        g[f] = np.maximum(g[f], y + t / 2 + gx * (X[f] - x) + gz * (Z[f] - z))
    return out


# ---------------------------------------------------------------- the pieces
def head_ring(near):
    """the kahyire: a cloth rolled and wound into a ring, the head's width across; heavier where its end is tucked in.
    What it carries stands 30 mm over the crown (LOAD in src/render/tradeLoads.ts) and presses its top flat just under that:
    left round it came up through a pan's floor"""
    flat = lambda y, a=0.020, top=0.0296: y if y < a else top - (top - a) * math.exp((a - y) / (top - a))
    m = Mesh()
    nu, nv = (12, 6) if near else (7, 4)
    R, r = 0.058, 0.024
    u = rect('cloth')
    pos, nrm, uv = [], [], []
    for i in range(nu + 1):
        a = 2 * math.pi * i / nu
        rr = r * (1 + 0.12 * math.sin(2 * a + 0.6) + 0.10 * math.cos(a))
        for j in range(nv + 1):
            b = 2 * math.pi * j / nv
            c, s = math.cos(b), math.sin(b)
            pos.append(((R + rr * c * 1.15) * math.cos(a), flat(0.0195 + rr * s * 0.82), (R + rr * c * 1.15) * math.sin(a)))
            nrm.append((c * math.cos(a), s, c * math.sin(a)))
            uv.append((u[0] + (u[2] - u[0]) * i / nu, u[1] + (u[3] - u[1]) * j / nv))
    lay(m, pos, nrm, uv, grid_idx(nv, nu), kind=TEX, occ=lambda p: np.clip(150 + 105 * (p[:, 1] / 0.04), 0, 255).astype(np.uint8))
    return m


def water_spots():
    """a basin full of half litres of Royal Belvik stood close in rings"""
    rng, out = np.random.default_rng(11), []
    for r, n, a0 in ((0.146, 12, 0.2), (0.073, 6, 0.5), (0.0, 1, 0.0)):
        for e in range(n):
            a = a0 + 2 * math.pi * e / n
            x, z = r * math.cos(a) + rng.normal(0, 0.0015), r * math.sin(a) + rng.normal(0, 0.0015)
            out.append(dict(name='water', at=(x, 0.054, z), turn=rng.uniform(0, 6.28), size=1.0, seed=100 + len(out),
                            lean=(x * 0.55 + rng.normal(0, 0.02), 1, z * 0.55 + rng.normal(0, 0.02))))
    return out


def drink_spots():
    """the soft drinks, a few of each, the tall ones in the middle"""
    rng, out = np.random.default_rng(5), []
    ring = ['citro', 'asase', 'sika', 'sobolo', 'citro', 'kola', 'asase', 'sobolo', 'sika', 'citro', 'kola']
    for r, names, a0 in ((0.138, ring, 0.1), (0.066, ['kola', 'citro', 'sobolo', 'kola', 'sika'], 0.4)):
        for e, k in enumerate(names):
            a = a0 + 2 * math.pi * e / len(names)
            x, z = r * math.cos(a) + rng.normal(0, 0.002), r * math.sin(a) + rng.normal(0, 0.002)
            # (its label outwards, near enough)
            out.append(dict(name=k, at=(x, 0.052, z), turn=-a + math.pi / 2 + rng.normal(0, 0.5), size=1.0, seed=200 + len(out),
                            lean=(x * 0.75 + rng.normal(0, 0.035), 1, z * 0.75 + rng.normal(0, 0.035))))
    return out


def sachet_spots():
    """sachets heaped in a basin; a hawker sells one water or the other, some both: two in three here are Fire Spring"""
    rng, out = np.random.default_rng(8), []
    laid = pile(rng, 34, 0.215, 0.215, 0.15, 0.13, 0.024, 0.07)
    # (who lies on top, seen from above: the ones nobody sees are not made)
    X, Z = np.meshgrid(np.linspace(-0.23, 0.23, 93), np.linspace(-0.23, 0.23, 93), indexing='ij')
    top, own = np.full(X.shape, -1.0), np.full(X.shape, -1)
    for k, (at, up, tu) in enumerate(laid):
        c, s = math.cos(tu), math.sin(tu)
        f = (np.abs((X - at[0]) * c - (Z - at[2]) * s) < 0.072) & (np.abs((X - at[0]) * s + (Z - at[2]) * c) < 0.062)
        y = at[1] - (up[0] * (X - at[0]) + up[2] * (Z - at[2])) / up[1]
        f &= y > top
        top[f], own[f] = y[f], k
    for k, (at, up, tu) in enumerate(laid):
        at = at + [0, 0.060, 0]
        if (own == k).sum() < 90:
            continue
        out.append(dict(at=at, up=up, turn=tu, k=k, seed=300 + k, brand=SACHETS[0 if k % 3 == 2 else 1]))
    return out


def load_water(near):
    """the basin of Royal Belvik, its half litres stood upright in it (accra-road-w-vendors-5-large.jpg)"""
    m = Mesh()
    basin(m, 0.235, 0.125, near)
    for k, s in enumerate(water_spots()):
        # (the mid level: one in two of the rim's, all the middle's)
        if not near and k < 12 and k % 2 == 1:
            continue
        bottle(m, s['name'], s['at'], s['turn'], near, s['lean'], deep(0.06, 0.2, 90), 0.02)
    return m


def load_drinks(near):
    """soft drinks, an energy drink and malt, stood and leaning in a basin"""
    m = Mesh()
    basin(m, 0.225, 0.12, near)
    for k, s in enumerate(drink_spots()):
        if not near and k in (2, 6, 9, 14):
            continue
        bottle(m, s['name'], s['at'], s['turn'], near, s['lean'], deep(0.06, 0.16, 95), 0.02)
    return m


def load_sachets(near):
    """sachets of water heaped in a basin"""
    m = Mesh()
    basin(m, 0.235, 0.12, near)
    own = len(m.p)
    for s in sachet_spots():
        at, up, tu = s['at'], s['up'], s['turn']
        if not near and s['k'] % 5 == 1:
            continue
        pillow(m, 'sachet-' + s['brand'], at, 0.135, 0.15, 0.017, frame(up, tu), near, deep(0.06, 0.17, 100), both=False)
        if near and at[1] > 0.12:
            pillow(m, 'sachet-' + s['brand'], at - up * 0.002, 0.135, 0.15, 0.012, frame(-up, tu), False, 150, both=False)
    # (none through the basin's side)
    for k in range(own, len(m.p)):
        q = np.array(m.p[k])
        d = np.hypot(q[:, 0], q[:, 2])
        room = np.where(q[:, 1] < 0.122, 0.235 * (0.85 + 0.21 * (np.clip(q[:, 1], 0.05, 0.12) / 0.12 - 0.5)) - 0.006, 9)
        q[:, [0, 2]] *= np.minimum(1, room / np.maximum(d, 1e-6))[:, None]
        m.p[k] = q
    return m


def basket(m, r, h, near, foot=0.8):
    """a round laundry basket, its slots in its picture, inside and out"""
    n, part = (12, 4) if near else (8, 4)
    u = rect('basket', 0.035, 0, 0.94, 1)
    per = n // part
    for ins in (False, True):
        rr = 0.985 if ins else 1.0
        for p in range(part):
            pos, nrm, uv = [], [], []
            for j, (f, y) in enumerate(((foot, 0.0), (1.0, h))):
                for e in range(per + 1):
                    a = 2 * math.pi * (p * per + e) / n
                    s = -1 if ins else 1
                    pos.append((r * f * rr * math.cos(a), max(y, 0.004 * ins), r * f * rr * math.sin(a)))
                    nrm.append((s * math.cos(a), -0.2 * s, s * math.sin(a)))
                    uv.append((u[0] + (u[2] - u[0]) * e / per, u[3] - (u[3] - u[1]) * j))
            lay(m, pos, nrm, uv, grid_idx(per, 1), kind=TEX, paint=1, occ=150 if ins else 255)
    m.lathe([(0, 0), (r * foot, 0)], n, kind=PLAIN, colour='#b8b8b8', paint=1, gloss=110, occ=130)
    m.lathe([(r * foot * 0.99, 0.005), (0, 0.005)], n, kind=PLAIN, colour='#b8b8b8', paint=1, gloss=110, occ=90)
    m.lathe([(r, h - 0.006), (r * 1.035, h), (r * 0.985, h + 0.004)] if near else [(r, h - 0.004), (r * 1.03, h + 0.002)], n, kind=PLAIN, colour='#ffffff', paint=1, gloss=130)


def load_chips(near):
    """long clear packs of plantain chips stood round a basket, leaning out, more in the middle"""
    m, rng = Mesh(), np.random.default_rng(2)
    basket(m, 0.205, 0.15, near)
    spots = [(0.160, a) for a in np.arange(13) * 2 * math.pi / 13] + [(0.095, a) for a in np.arange(8) * math.pi / 4 + 0.2] + [(0.03, a) for a in np.arange(3) * 2 * math.pi / 3]
    for k, (r, a) in enumerate(spots):
        if not near and r < 0.09:
            continue
        tilt = 0.36 * r / 0.16 + rng.normal(0, 0.06)
        out = np.array([math.cos(a), 0, math.sin(a)])
        up = np.array([0, 1.0, 0]) * math.cos(tilt) + out * math.sin(tilt)
        face = unit(np.cross(np.cross(up, out), up))                  # (its front outwards)
        R = np.stack([unit(np.cross(face, -up)) * -1, face, -up], 1)
        if np.linalg.det(R) < 0:
            R[:, 0] *= -1
        at = out * r * 0.72 + up * 0.135 + [0, 0.012 + rng.uniform(-0.005, 0.02), 0]
        pillow(m, 'chips', at, 0.095, 0.27, 0.021, R, near, deep(0.08, 0.2, 110), both=True, ny=2)
        if not near:
            pass
    return m


def loaf(m, at, R, near, occ):
    """a loaf in its printed bag: its top and its sides from their own pictures"""
    L, W, H = 0.27, 0.115, 0.105
    s, t = rect('bread_side'), rect('bread_top')
    sec = [(-0.48, 0.0), (-0.5, 0.60), (-0.28, 0.97), (0.28, 0.97), (0.5, 0.60), (0.48, 0.0)] if near else [(-0.48, 0), (-0.42, 0.9), (0.42, 0.9), (0.48, 0)]
    n = [(-1, 0.1), (-0.85, 0.5), (-0.25, 1), (0.25, 1), (0.85, 0.5), (1, 0.1)] if near else [(-1, 0.2), (-0.5, 1), (0.5, 1), (1, 0.2)]
    top = range(1, 4) if near else range(1, 2)
    for k in range(len(sec) - 1):
        pos, nrm, uv = [], [], []
        for q in (k, k + 1):
            for x in (-0.49, 0.49):
                pos.append((x * L, sec[q][1] * H, sec[q][0] * W))
                nrm.append((x * 0.5, n[q][1], n[q][0]))
                fx = 0.5 + x if sec[k][0] + sec[k + 1][0] > 0 or k in top else 0.5 - x
                uv.append((t[0] + (t[2] - t[0]) * fx, t[1] + (t[3] - t[1]) * (0.5 + sec[q][0])) if k in top else (s[0] + (s[2] - s[0]) * fx, s[3] - (s[3] - s[1]) * sec[q][1]))
        lay(m, pos, nrm, uv, [0, 1, 3, 0, 3, 2], R, at, occ, kind=TEX)
    for x in (-0.49, 0.49):
        pos = [(x * L, b * H, a * W) for a, b in sec]
        uv = [(s[0] + (s[2] - s[0]) * (0.02 + 0.09 * abs(a + 0.5)), s[3] - (s[3] - s[1]) * b) for a, b in sec]
        lay(m, pos, [(np.sign(x), 0.2, 0)] * len(sec), uv, [q for k in range(1, len(sec) - 1) for q in (0, k, k + 1)], R, at, occ, kind=TEX)


def load_bread(near):
    """a dozen loaves of sugar bread, two deep in a wide basket"""
    m, rng = Mesh(), np.random.default_rng(9)
    basket(m, 0.25, 0.12, near)
    y = 0.055
    low = [(-0.112, 0.0, 1.57), (0.0, 0.005, 1.57), (0.112, 0.0, 1.57)]
    mid = [(-0.015, -0.118, 0.0), (0.01, 0.0, 0.04), (0.0, 0.118, -0.03)]
    for k, (x, z, tu) in enumerate(low + mid):
        loaf(m, (x, y + (0.1 if k > 2 else 0), z), frame((rng.normal(0, 0.03), 1, rng.normal(0, 0.03)), tu + rng.normal(0, 0.05)), near, deep(0.06, 0.16, 110))
    for x, z, tu in ((-0.075, 0.01, 1.42), (0.07, -0.01, 1.66)):
        loaf(m, (x, y + 0.2, z), frame((rng.normal(0, 0.02), 1, rng.normal(0, 0.02)), tu), near, 255)
    return m


def timber(m, mid, size, k=0, long='x', skip='', near=True):
    """a stick of raw timber: the grain runs along it on every face"""
    (x, y, z), (w, h, d) = mid, (s / 2 for s in size)
    f = {'z': [(w, -h, -d), (-w, -h, -d), (-w, h, -d), (w, h, -d)], 'Z': [(-w, -h, d), (w, -h, d), (w, h, d), (-w, h, d)],
         'x': [(-w, -h, -d), (-w, -h, d), (-w, h, d), (-w, h, -d)], 'X': [(w, -h, d), (w, -h, -d), (w, h, -d), (w, h, d)],
         'Y': [(-w, h, d), (w, h, d), (w, h, -d), (-w, h, -d)], 'y': [(-w, -h, -d), (w, -h, -d), (w, -h, d), (-w, -h, d)]}
    ax = 'xyz'.index(long)
    half = (w, h, d)
    for key, c in f.items():
        if key in skip:
            continue
        fa = 'xyz'.index(key.lower())
        other = [a for a in (0, 1, 2) if a not in (fa, ax)]
        sp = min(1.0, half[ax] * 2 / 0.45)
        u = rect(f'wood{k % 2}', 0, 0.04, sp, 0.96)
        uv = []
        for p in c:
            a = p[ax] / half[ax] if fa != ax else p[other[0]] / half[other[0]] * 0.05
            b = p[other[-1]] / half[other[-1]]
            uv.append((u[0] + (u[2] - u[0]) * (a + 1) / 2, u[1] + (u[3] - u[1]) * (b + 1) / 2))
        n = np.zeros(3)
        n[fa] = 1 if key.isupper() else -1
        lay(m, np.array(c) + [x, y, z], [n] * 4, uv, [0, 1, 2, 0, 2, 3], kind=TEX)


def bofrot_box(m, near):
    """the bofrot seller's box (Boflot_seller_Ghana.jpg): a raw timber frame on four short legs, glass let into its
    sides, a board with a batten for its lid; returns its floor's height"""
    W, H, T, p, leg = 0.46, 0.345, 0.35, 0.034, 0.03
    X, Z = W / 2 - p / 2, T / 2 - p / 2
    for k, (sx, sz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        if near:
            timber(m, (sx * X, (leg + H) / 2 - leg / 2, sz * Z), (p, H, p), k, 'y', 'Y')
        else:
            timber(m, (sx * X, H / 2, sz * Z), (p, H, p), k, 'y', 'Yy' + ('x' if sx > 0 else 'X') + ('z' if sz > 0 else 'Z'))
    for s in (-1, 1):
        for y in (leg + 0.02, H - 0.018):
            hid = ('z' if s > 0 else 'Z') + 'xX' if not near else 'xX'
            timber(m, (0, y, s * (T / 2 - 0.013)), (W - 2 * p, 0.036 if y < 0.1 else 0.03, 0.02), 0, 'x', hid)
            timber(m, (s * (W / 2 - 0.013), y, 0), (0.02, 0.036 if y < 0.1 else 0.03, T - 2 * p), 1, 'z', ('x' if s > 0 else 'X') + 'zZ' if not near else 'zZ')
    timber(m, (0, leg + 0.012, 0), (W - 0.03, 0.012, T - 0.03), 1, 'x', 'xXzZ')
    timber(m, (0, H + 0.007, 0), (W + 0.02, 0.014, T + 0.02), 0, 'x')
    timber(m, (0, H + 0.023, 0), (W - 0.06, 0.018, 0.045), 1, 'x', 'y')
    g = dict(kind=CLEAR, colour='#dfeae6', gloss=235)
    y0, y1, x1, z1 = leg + 0.036, H - 0.032, W / 2 - p, T / 2 - p
    for s in (-1, 1):
        z, x = s * (T / 2 - 0.012), s * (W / 2 - 0.012)
        m.quad([(-s * x1, y0, z), (s * x1, y0, z), (s * x1, y1, z), (-s * x1, y1, z)], **g)
        m.quad([(x, y0, s * z1), (x, y0, -s * z1), (x, y1, -s * z1), (x, y1, s * z1)], **g)
    return leg + 0.018


BOX = dict(rx=0.178, rz=0.140)


def load_bofrot(near):
    """the bofrot heaped in the seller's box"""
    m = Mesh()
    fl = bofrot_box(m, near)
    heap(m, np.random.default_rng(6), np.array([0.0, fl, 0.0]), BOX['rx'], BOX['rz'], 4 if near else 3, near)
    return m


def tray(m, r, h, near, colour='#eef0ee', rim='#2456a0'):
    """a round enamel tray, white, its rim blue"""
    n = 18 if near else 9
    m.lathe([(0, 0), (r * 0.86, 0)], n, kind=PLAIN, colour=colour, gloss=190, occ=130)
    m.lathe([(r * 0.86, 0), (r * 0.985, h * 0.9)], n, kind=PLAIN, colour=colour, gloss=190)
    m.lathe([(r * 0.985, h * 0.9), (r, h), (r * 0.965, h)] if near else [(r * 0.985, h * 0.9), (r * 0.965, h)], n, kind=PLAIN, colour=rim, gloss=190)
    m.lathe([(r * 0.965, h), (r * 0.84, 0.008), (0, 0.008)] if near else [(r * 0.965, h), (0, 0.01)], n, kind=PLAIN, colour=colour, gloss=190, occ=215)


def nkate_spots(rng, n, rx, rz, y0, near, dome=0.045):
    """broken slabs lying on each other: each one's place, size, curl, the way it lies, how it was cut"""
    got = pile(rng, n, rx, rz, 0.105, 0.07, 0.012, dome)
    # (none higher than it lies on the pieces under it: the second highest of those within reach, not the one that sticks up)
    # (what the mid level leaves out holds nothing up)
    got = [(k, *g) for k, g in enumerate(got) if near or k % 3 != 1 or k >= n * 0.6]
    for j, (_, at, up, tu) in enumerate(got):
        under = sorted((q[1] for _, q, _, _ in got[:j] if math.hypot(q[0] - at[0], q[2] - at[2]) < 0.065), reverse=True)
        at[1] = min(at[1], (under[1] if len(under) > 1 else under[0] if under else 0.0) + 0.014)
    if not near:
        # (nor is one kept that lies high with nothing under its middle)
        held = lambda j: got[j][1][1] < 0.03 or sum(1 for _, q, _, _ in got[:j] if math.hypot(q[0] - got[j][1][0], q[2] - got[j][1][2]) < 0.05 and q[1] > got[j][1][1] - 0.03) > 0
        got = [g for j, g in enumerate(got) if held(j)]
    out = []
    for k, at, up, tu in got:
        curl = rng.choice([0.0, 0.5, 0.9, 1.5]) * rng.choice([-1, 1]) * rng.uniform(0.7, 1.2) if k > n * 0.3 else 0.15
        w, l, t = rng.uniform(0.055, 0.08), rng.uniform(0.085, 0.125), rng.uniform(0.009, 0.013)
        out.append(dict(at=at + [0, y0 + 0.006 + (0.012 * abs(curl) if near else 0.0), 0], w=w, l=l, t=t, curl=curl, R=frame(up, tu),
                        cut=(rng.uniform(-0.25, 0.25), rng.uniform(0, 0.45), rng.uniform(0, 0.35))))
    return out


def nkate(m, rng, n, rx, rz, y0, near, high, dome=0.045):
    own = len(m.p)
    for g in nkate_spots(rng, n, rx, rz, y0, near, dome):
        shard(m, g['at'], g['w'], g['l'], g['t'], g['curl'], g['R'], g['cut'], near, deep(y0, y0 + high, 115))
    m.p[own:] = [np.maximum(q, np.array([-9, y0, -9], np.float32)) for q in m.p[own:]]


def load_nkate(near):
    """nkate cake in broken slabs, heaped on an enamel tray"""
    m = Mesh()
    tray(m, 0.215, 0.035, near)
    nkate(m, np.random.default_rng(21), 30, 0.165, 0.165, 0.008, near, 0.07)
    return m


def yam(m, at, R, L, r, near, occ, rng):
    """a white yam: thick at its head, a blunt taper, its skin a rough brown"""
    n, seg = (8, 4) if near else (5, 2)
    u = rect('yam')
    prof = [(-0.5, 0.35), (-0.40, 0.88), (-0.1, 1.0), (0.28, 0.84), (0.5, 0.36)] if near else [(-0.5, 0.45), (-0.1, 1.02), (0.5, 0.45)]
    bx, bz = rng.normal(0, 0.10), rng.normal(0, 0.10)
    ph = rng.uniform(0, 6)
    pos, nrm, uv = [], [], []
    for k, (x, q) in enumerate(prof):
        sl = [0.8, 0.45, 0, -0.35, -0.8][k] if near else [0.6, 0, -0.6][k]
        for e in range(n + 1):
            a = 2 * math.pi * e / n
            w = r * q * (1 + 0.08 * math.sin(2 * a + ph) + 0.05 * math.sin(3 * a + k))
            pos.append((x * L, w * math.cos(a) + bx * r * math.cos(x * 5), w * math.sin(a) + bz * r * math.cos(x * 5)))
            nrm.append((-sl, math.cos(a), math.sin(a)))
            uv.append((u[0] + (u[2] - u[0]) * e / n, u[1] + (u[3] - u[1]) * (x + 0.5)))
    lay(m, pos, nrm, uv, grid_idx(n, seg), R, at, occ, kind=TEX)
    for k, s in ((0, -1), (seg, 1)):
        c = pos[k * (n + 1):k * (n + 1) + n]
        if s < 0:
            # (cut from the vine: pale flesh gone brown)
            lay(m, c, [(s, 0, 0)] * n, None, [q for e in range(1, n - 1) for q in (0, e, e + 1)], R, at, occ, kind=PLAIN, colour='#b79a74', gloss=20)
        else:
            lay(m, c, [(s, 0, 0)] * n, [uv[k * (n + 1) + e] for e in range(n)], [q for e in range(1, n - 1) for q in (0, e, e + 1)], R, at, occ, kind=TEX)


def load_yams(near):
    """a porter's load: yams laid across a big aluminium headpan"""
    m, rng = Mesh(), np.random.default_rng(14)
    basin(m, 0.27, 0.13, near, '#b9bcc0', 0, 0.55, 175)
    for k, (x, z, y, L, r) in enumerate(((-0.0, -0.132, 0.142, 0.37, 0.056), (0.0, 0.0, 0.118, 0.43, 0.064), (-0.01, 0.132, 0.142, 0.37, 0.058),
                                          (0.03, -0.064, 0.228, 0.43, 0.056), (-0.02, 0.062, 0.228, 0.44, 0.058), (0.0, 0.0, 0.318, 0.38, 0.052))):
        R = frame((rng.normal(0, 0.04), 1, 0), rng.normal(0, 0.14) + (math.pi if k % 2 else 0))
        yam(m, (x, y, z), R, L, r, near, deep(0.07, 0.2, 110), rng)
    return m


def load_sack(near):
    """a 50 kg sack of maize laid across the head: full in the middle, its ends drooping, its mouth sewn"""
    m = Mesh()
    nu, nv = (10, 5) if near else (5, 3)
    L, W, H = 0.80, 0.42, 0.235
    u = rect('sack')
    sq = lambda q, k: math.copysign(abs(q) ** k, q)
    ends = [[], []]
    for half in (0, 1):
        pos, nrm, uv = [], [], []
        for i in range(nu + 1):
            a = 2 * i / nu - 1
            a = sq(a, 0.8)
            e = max(1 - abs(a) ** 3.6, 0.0) ** 0.55
            for j in range(nv + 1):
                b = math.pi * (j / nv + half)
                c, s = math.cos(b), math.sin(b)
                y = sq(s, 0.75) * (0.10 + 0.90 * e)
                ww = 0.5 * W * (0.86 + 0.14 * e) * (1 + 0.02 * math.sin(7 * a + 2 * b))
                h = H / 2 * (1 + (0.16 * (1 - a * a) if y > 0 else 0)) * (1 + 0.05 * math.sin(5 * a + 3 * b) * (y > 0.01))
                droop = 0.085 * abs(a) ** 2.2 * (0.35 + 0.65 * (y + 1) / 2)
                pos.append((a * L / 2, max(H / 2 + y * h - droop, -0.012), sq(c, 0.7) * ww))
                nrm.append((a * abs(a) ** 3 * 0.9, s, c))
                # (right way up from its front on its top; from below on its underside)
                uv.append((u[0] + (u[2] - u[0]) * (0.5 - a * 0.5), u[1] + (u[3] - u[1]) * (j / nv if half == 0 else 1 - j / nv)) if half == 0
                          else (u[0] + (u[2] - u[0]) * (0.5 + a * 0.5), u[1] + (u[3] - u[1]) * (1 - j / nv)))
        lay(m, pos, nrm, uv, grid_idx(nv, nu), kind=TEX, occ=lambda p: np.clip(120 + 135 * (p[:, 1] / 0.16), 0, 255).astype(np.uint8))
        for q, k in enumerate((0, nu)):
            ends[q] += [(p, uv[0]) for p in pos[k * (nv + 1):(k + 1) * (nv + 1) - 1]]
    for q in (0, 1):
        c = [p for p, _ in ends[q]]
        lay(m, c, [(-1 if q == 0 else 1, 0, 0)] * len(c), [w for _, w in ends[q]], [k for e in range(1, len(c) - 1) for k in (0, e, e + 1)], kind=TEX, occ=200)
    return m


def bofrot_heap(near):
    """bofrot heaped for a stand: what a glass box or a tray 0.45 m wide holds"""
    m = Mesh()
    heap(m, np.random.default_rng(17), np.zeros(3), 0.212, 0.156, 4, near)
    return m


def nkate_heap(near):
    """nkate cake heaped for a stand, 0.4 m wide"""
    m = Mesh()
    nkate(m, np.random.default_rng(33), 38, 0.19, 0.13, 0.0, near, 0.09, 0.07)
    return m


SRC = {'bofrot': 'bofrot-feat.webp (Kobina\'s picture)', 'nkate': '79F15C97-….jpeg (Kobina\'s picture)', 'own': 'made in Blender (tools/trade/hawkers/bake.py)',
       'stock': 'market_stock.glb (Francesco Coldesina, CC BY 4.0)', 'cc0': 'Poly Haven CC0'}
PIECES = {
    'head-ring': (head_ring, 'own print on ' + SRC['cc0'] + ' rough_linen'),
    'load-water': (load_water, SRC['own']), 'load-sachets': (load_sachets, SRC['own']), 'load-drinks': (load_drinks, SRC['own']),
    'load-chips': (load_chips, SRC['own']), 'load-bread': (load_bread, SRC['own']),
    'load-bofrot': (load_bofrot, SRC['bofrot'] + '; ' + SRC['stock'] + '; ' + SRC['own']),
    'load-nkate': (load_nkate, SRC['nkate']), 'load-yams': (load_yams, SRC['cc0'] + ' bark_brown_02'),
    'load-sack': (load_sack, SRC['cc0'] + ' hessian_380, own print'),
    'bofrot-heap': (bofrot_heap, SRC['bofrot']), 'nkate-heap': (nkate_heap, SRC['nkate']),
}

if __name__ == '__main__':
    U.update(atlas() if '--no-atlas' not in sys.argv else json.loads((D / 'charts.json').read_text()))
    out = []
    for name, (make, src) in PIECES.items():
        near, mid = make(True), make(False)
        for lv, q in (('near', near), ('mid', mid)):
            trp1(D / f'{name}_{lv}.bin', q)
        p = near.arrays()[0]
        out.append({'name': name, 'near': f'{name}_near.bin', 'mid': f'{name}_mid.bin', 'size': [round(float(v), 3) for v in (np.ptp(p[:, 0]), p[:, 1].max(), np.ptp(p[:, 2]))],
                    'shadow': name != 'head-ring', 'source': src})
    (D / 'pieces.json').write_text(json.dumps(out, indent=1))
    sys.exit(0 if check('hawkers') else 1)
