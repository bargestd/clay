"""The shapes of what presses into the sand, seen from below, off the game's own models: Adam's shoes and his foot
(public/data/v1/npc/shoes, npc/human), the animals' hooves, paws and claws (public/data/v1/animals); the tyres' treads and the plain
dents drawn here. One square a shape: how far below its rim the sole reaches (red: 255 the lowest point, 0 three
centimetres and more above it, or no sole), and how the sand it pushes out lies round it (green: 255 the crest).

    uv run --no-project --with numpy --with pillow --with scipy python tools/shore/printbake.py [--sheet OUT.png]

Out: public/textures/prints.bin (each shape's square's sides, along and across, over the mark's length, a tyre's over its width: two f32;
then W x H x 2 bytes a shape, its toe up the rows; both in SHAPES' order; src/render/shore/sandWindow.ts reads it).
"""
import json, pathlib, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).resolve().parents[2]
NPC, ANI = ROOT / 'public/data/v1/npc', ROOT / 'public/data/v1/animals'
W, H = 64, 128            # texels across and along
DEEP = 0.03               # m of sole above its lowest point that is kept
LONG, WIDE = 1.44, 0.72   # the square's sides over the mark's length


def raster(pos, tri, x0, z0, w, d):
    """the lowest surface over a W x H grid of the rectangle (x across, z along), NaN where there is none"""
    out = np.full((H, W), np.inf)
    p = np.c_[(pos[:, 0] - x0) / w * W - 0.5, (pos[:, 2] - z0) / d * H - 0.5, pos[:, 1]]
    for a, b, c in p[tri]:
        i0, i1 = max(0, int(np.ceil(min(a[0], b[0], c[0])))), min(W - 1, int(np.floor(max(a[0], b[0], c[0]))))
        j0, j1 = max(0, int(np.ceil(min(a[1], b[1], c[1])))), min(H - 1, int(np.floor(max(a[1], b[1], c[1]))))
        if i0 > i1 or j0 > j1:
            continue
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-12:
            continue
        i, j = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1))
        u = ((i - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (j - a[1])) / det
        v = ((b[0] - a[0]) * (j - a[1]) - (i - a[0]) * (b[1] - a[1])) / det
        y = np.where((u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6), a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]), np.inf)
        s = out[j0:j1 + 1, i0:i1 + 1]
        np.minimum(s, y, out=s)
    return out


def finish(low, size, long=LONG, wide=WIDE):
    """red and green from the lowest surface (m), size the mark's length"""
    y = low - np.nanmin(np.where(np.isfinite(low), low, np.nan))
    red = np.clip(1 - y / DEEP, 0, 1)
    red[~np.isfinite(low)] = 0
    red = nd.gaussian_filter(red, 0.6)
    return np.stack([red, rim(red > 0.35, size, long, wide)], -1)


def rim(inside, size, long=LONG, wide=WIDE):
    """what is pushed out: a crest 9 mm from the edge, gone by 4 cm (sand lies at 34 degrees at the most), or by a fifth of a small
    mark"""
    k = min(1.0, size / 0.2)
    d = nd.distance_transform_edt(~inside, sampling=(size * long / H, size * wide / W)) / k
    r = np.where(d < 0.009, d / 0.009, np.exp(-((d - 0.009) / 0.012) ** 1.3))
    return np.where(inside, 0, r)


def sole(pos, tri, only, turn=True):
    """the foot whose points `only` keeps: turned so its toe points up the rows (its own long axis; not where it is as broad as
    long: `turn`), its middle in the middle"""
    keep = only(pos)
    t = tri[keep[tri].all(1)]
    v = pos[np.unique(t)]
    v = v[v[:, 1] < v[:, 1].min() + 0.035]
    a = np.array([0.0, 1.0])
    if turn:
        P = v[:, [0, 2]]
        d = P - P.mean(0)
        _, e = np.linalg.eigh(d.T @ d)
        a = e[:, 1] if e[1, 1] > 0 else -e[:, 1]
    b = np.array([a[1], -a[0]])
    q = np.c_[pos[:, [0, 2]] @ b, pos[:, 1], pos[:, [0, 2]] @ a]
    lo = q[np.unique(t)]
    lo = lo[lo[:, 1] < lo[:, 1].min() + 0.02]
    size, across = np.ptp(lo[:, 2]), np.ptp(lo[:, 0])
    wide = max(WIDE, across / size + 0.4)
    x0, z0 = (lo[:, 0].min() + lo[:, 0].max()) / 2 - size * wide / 2, (lo[:, 2].min() + lo[:, 2].max()) / 2 - size * LONG / 2
    return finish(raster(q, t, x0, z0, size * wide, size * LONG), size, LONG, wide), size, across, wide


def shoe(model):
    """the left shoe of a pair in Adam's wardrobe, its whole mesh"""
    d = NPC / 'shoes' / model
    m = json.load(open(d / 'shoe.json'))['sides'][0]
    f = (d / 'mesh.bin').read_bytes()
    pos = np.frombuffer(f, '<f4', m['vertices'] * 3, m['at']['pos']).reshape(-1, 3).astype(float)
    tri = np.frombuffer(f, '<u4', m['triangles'] * 3, m['at']['index']).reshape(-1, 3)
    print(f'  {model}', end='')
    return sole(pos, tri, lambda p: p[:, 1] < 9)


def cut(made, kind):
    """what the wardrobe's shoes do not model under them (nobody sees it until it is pressed into sand): the trainer's tread, zigzag
    bars 15 mm apart and 5 mm deep inside a plain edge, its inner side drawn in along the arch;
    the leather shoe's heel, 9 mm lower than its arch"""
    r, size, across, wide = made
    red = r[..., 0].copy()
    x, z = np.meshgrid(((np.arange(W) + 0.5) / W - 0.5) * size * wide, ((np.arange(H) + 0.5) / H - 0.5) * size * LONG)
    on, t = red > 0.35, z / size + 0.5            # (t 0 the heel, 1 the toe)
    band = lambda a, b, w: np.clip((t - a) / w, 0, 1) * np.clip((b - t) / w, 0, 1)
    # (the inner side is where x is least: the left foot's, seen from under)
    waist = band(0.27, 0.52, 0.10)
    if kind == 'trainer':
        inner = 0.017 * np.sin(np.pi * np.clip((t - 0.2) / 0.45, 0, 1)) ** 2
        red *= np.clip((x + across / 2 - inner) / 0.004, 0, 1)
        on = on & (x + across / 2 > inner)
    if kind == 'trainer':
        edge = nd.distance_transform_edt(on, sampling=(size * LONG / H, size * wide / W))
        saw = np.abs(((x / 0.026) % 1) * 2 - 1)
        p = ((z + 0.008 * saw) / 0.0155) % 1
        groove = np.clip((0.5 - np.abs(p - 0.5) * 2 * 1.0) * 4 + 0.2, 0, 1) * np.clip((edge - 0.006) / 0.003, 0, 1)
        red -= on * 0.17 * groove * (1 - 0.7 * waist)
    else:
        red -= on * 0.3 * band(0.27, 0.60, 0.05)
    red = np.clip(nd.gaussian_filter(red, 0.45), 0, 1)
    return np.stack([red, rim(red > 0.35, size, LONG, wide)], -1), size, across, wide


def bare():
    """Adam's own left foot (base.bin, HBAS: src/human/contract.ts renderTopology)"""
    f = (NPC / 'human/base.bin').read_bytes()
    n, m = np.frombuffer(f, '<u4', 2, 8)
    pos = np.frombuffer(f, '<f4', n * 3, 24).reshape(-1, 3).astype(float)
    q = np.frombuffer(f, '<u2', m * 4, 24 + 12 * n).reshape(-1, 4)
    tri = np.concatenate([q[:, :3], q[q[:, 3] != 0xffff][:, [0, 2, 3]]])
    print('  base', end='')
    return sole(pos, tri, lambda p: (p[:, 0] > 0) & (p[:, 1] < p[:, 1].min() + 0.09))


def beast(name, high=0.05, turn=True):
    j = json.load(open(ANI / 'animals.json'))['models'][name]
    l = j['levels'][0]
    with open(ANI / 'animals.bin', 'rb') as f:
        f.seek(l['v']); vb = f.read(l['nv'] * 24)
        f.seek(l['i']); ib = f.read(l['ni'] * 2)
    pos = np.ndarray((l['nv'], 3), '<i2', vb, 0, (24, 2)).astype(float) * 1e-4
    tri = np.frombuffer(ib, '<u2').reshape(-1, 3)
    lo = pos[:, 1] < pos[:, 1].min() + 0.06
    zm = np.median(pos[lo, 2])
    print(f'  {name}', end='')
    return sole(pos, tri, lambda p: (p[:, 0] > 0) & ((p[:, 2] > zm) | (j['plan'] == 'bird')) & (p[:, 1] < p[:, 1].min() + high), turn)


def hoof():
    """the horse's, off its model, whose foot is a flat plate: the wall round it goes in deeper than the sole, the frog in the middle of the heel
    stands down to it"""
    r, size, across, wide = beast('horse_bay')
    x, y = np.meshgrid((np.arange(W) + 0.5) / W * wide - wide / 2, (np.arange(H) + 0.5) / H * LONG - LONG / 2)
    inside = r[..., 0] > 0.35
    d = nd.distance_transform_edt(inside, sampling=(LONG / H, wide / W))
    wall = np.exp(-(d / 0.1) ** 3)
    frog = np.clip(1 - np.abs(x) / np.clip(0.02 + (0.12 - y) * 0.32, 0.001, 0.2), 0, 1) * (y < 0.1) * (y > -0.46)
    red = np.where(inside, np.maximum(0.62, np.maximum(wall, 0.62 + 0.4 * np.minimum(frog * 2, 1))), r[..., 0])
    r[..., 0] = nd.gaussian_filter(red, 0.7)
    return r, size, across, wide


def pads(kind):
    """a paw and a cloven hoof as they are underneath (the models' are smooth there): in lengths of the mark, toe up"""
    x, y = np.meshgrid((np.arange(W) + 0.5) / W * 1.2 - 0.6, (np.arange(H) + 0.5) / H * LONG - LONG / 2)
    red = np.zeros((H, W))

    def oval(cx, cy, rx, ry, turn, deep, sharp=2.0):
        c, s = np.cos(turn), np.sin(turn)
        u, v = ((x - cx) * c + (y - cy) * s) / rx, (-(x - cx) * s + (y - cy) * c) / ry
        np.maximum(red, deep * np.clip(1.25 * (1 - np.hypot(u, v) ** sharp), 0, 1), out=red)

    if kind == 'paw':
        for m in (-1, 1):
            oval(m * 0.115, 0.31, 0.092, 0.15, m * 0.1, 1.0)
            oval(m * 0.30, 0.1, 0.09, 0.145, m * 0.32, 0.95)
            oval(m * 0.12, -0.27, 0.16, 0.15, m * -0.5, 0.9)
            oval(m * 0.13, 0.475, 0.018, 0.035, 0, 0.7)
        oval(0, -0.17, 0.2, 0.17, 0, 1.0)
        shape = 0.095
    else:
        for m in (-1, 1):
            half = np.clip(1 - np.hypot((x - m * 0.045) / 0.31, (y + 0.02) / 0.5) ** 4, 0, 1) * 3
            point = np.clip((0.52 - y - np.abs(x - m * 0.12) * 1.5) * 6, 0, 1)
            red = np.maximum(red, np.clip(half * point, 0, 1) * (x * m > 0.032) * (0.86 + 0.14 * np.clip(np.abs(x) / 0.3, 0, 1)))
        red = nd.gaussian_filter(red, 0.8)
        shape = 0.1
    return np.stack([red, rim(red > 0.3, shape, LONG, 1.2)], -1), shape, shape * 0.85, 1.2


def tread(kind):
    """a tyre: across the rows its width and a hand's breadth of rim (the square is 1.8 widths wide), along them one repeat, 1.6 widths long"""
    x, y = np.meshgrid((np.arange(W) + 0.5) / W * 1.8 - 0.9, (np.arange(H) + 0.5) / H)
    body = 1 / (1 + np.exp((np.abs(x) - 0.47) * 60)) * (1 - 0.35 * np.clip(np.abs(x) * 2, 0, 1) ** 4)
    if kind == 'car':
        groove = np.maximum(np.exp(-((np.abs(x) - 0.12) / 0.022) ** 2), np.exp(-((np.abs(x) - 0.3) / 0.02) ** 2))
        sipe = np.exp(-(((y * 8 + np.abs(x) * 1.5 + (x > 0) * 0.5) % 1 - 0.5) / 0.1) ** 2) * (np.abs(x) > 0.13)
        body = body * (1 - 0.4 * np.maximum(groove, 0.7 * sipe))
    elif kind == 'quad':
        # (knobs: pairs of slanted lugs, their mates half a step on the other side, a row of blocks down the middle)
        s = (y * 4 + (x > 0) * 0.5 + np.abs(x) * 0.7) % 1
        lug = nd.gaussian_filter(((s < 0.42) & (np.abs(x) > 0.16)) | (((y * 4 + 0.2) % 1 < 0.45) & (np.abs(x) < 0.11)), 0.9, output=float, mode='wrap')
        body = body * (0.42 + 0.58 * np.clip(lug * 1.1, 0, 1))
    else:
        body = body * (0.75 + 0.25 * np.cos(x * 40) * np.cos(y * 2 * np.pi * 10))
    d = np.abs(x) - 0.5
    green = np.where(d < 0, 0, np.where(d < 0.05, d / 0.05, np.exp(-((d - 0.05) / 0.1) ** 1.3)))
    return np.stack([body, green], -1), 0, 0, 1.8


def smear():
    """a foot dragged: deep in the middle, shallow at its ends; along it the drag's own length"""
    x, y = np.meshgrid((np.arange(W) + 0.5) / W * 1.8 - 0.9, (np.arange(H) + 0.5) / H * 1.2 - 0.1)
    e = np.clip(np.minimum(y / 0.18, (1 - y) / 0.1), 0, 1)
    red = np.clip(1.15 - (np.abs(x) / 0.5) ** 3, 0, 1) * (e * e * (3 - 2 * e)) * (0.8 + 0.2 * np.sin(x * 37 + 1.3) * np.sin(x * 21))
    d = np.maximum(np.abs(x) - 0.5, np.maximum(-y, y - 1) * 2)
    green = np.where(d < 0, 0, np.where(d < 0.06, d / 0.06, np.exp(-((d - 0.06) / 0.12) ** 1.3)))
    # (what a foot drags goes ahead of it)
    return np.stack([red, green * (0.5 + 0.5 * np.clip(y, 0, 1))], -1), 0, 0, 1.8


def dent(p=2.0, ring=1.0):
    """a plain dent, round; p how flat its floor is"""
    x, y = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, (np.arange(H) + 0.5) / H * 2 - 1)
    r = np.hypot(x, y) * LONG * 1.0
    red = np.clip(1 - r ** p, 0, 1)
    d = r - 1
    return np.stack([red, ring * np.where(d < 0, 0, np.where(d < 0.12, d / 0.12, np.exp(-((d - 0.12) / 0.14) ** 1.3)))], -1), 0, 0, 1.44


# (along, a square is LONG of the mark's length; a tyre's one repeat, REPEAT of its width; a smear's 1.2 of the way it went)
REPEAT = 1.6
SHAPES = [
    ('trainer', lambda: cut(shoe('skate-shoes'), 'trainer')), ('leather', lambda: cut(shoe('leather-shoes'), 'leather')), ('flat', lambda: shoe('flip-flops')), ('bare', bare),
    ('hoof', hoof), ('cloven', lambda: pads('cloven')), ('paw', lambda: pads('paw')), ('claw', lambda: beast('hen_brown', 0.03, False)),
    ('smear', smear), ('dent', dent), ('car', lambda: tread('car')), ('quad', lambda: tread('quad')), ('bike', lambda: tread('bike')),
    ('drop', lambda: dent(1.2, 0.8)), ('plain', lambda: dent(6.0, 1.0)), ('spare', lambda: dent(3.0, 0.0)),
]
LONGS = {'smear': 1.2, 'car': REPEAT, 'quad': REPEAT, 'bike': REPEAT}

if __name__ == '__main__':
    pics, dims = [], []
    for name, make in SHAPES:
        r, size, across, wide = make()
        if size:
            print(f' -> {name}: {size * 100:.1f} x {across * 100:.1f} cm')
        pics.append(np.clip(np.round(r * 255), 0, 255).astype(np.uint8))
        dims.append((LONGS.get(name, LONG), wide))
    a = np.stack(pics)
    out = ROOT / 'public/textures/prints.bin'
    out.write_bytes(np.array(dims, '<f4').tobytes() + a.tobytes())
    print(out.relative_to(ROOT), a.shape, out.stat().st_size)
    if '--sheet' in sys.argv:
        k = 4
        im = Image.new('RGB', (W * k * 8, H * k * 2))
        for n in range(len(a)):
            t = np.concatenate([a[n], np.zeros((H, W, 1), np.uint8)], -1)[::-1]
            im.paste(Image.fromarray(t).resize((W * k, H * k), Image.BICUBIC), (n % 8 * W * k, n // 8 * H * k))
        im.save(sys.argv[sys.argv.index('--sheet') + 1])
