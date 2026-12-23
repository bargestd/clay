"""A fast look at pieces and whole recipes of any family, without Blender: the market family's rasteriser
(tools/trade/market/quick.py `view`, called as it is), no cast shadows. look.py judges.

  uv run --no-project --with numpy --with pillow --with scipy --with opencv-python-headless python tools/trade/booths/quick.py out.jpg "item,item" ["front left back high below"] [--mid] [--px=520] [--seed=0] [--crop=x0,y0,z0,x1,y1,z1]
  an item: a piece, or a recipe `@id`
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent / 'market'))
import quick as Q  # noqa: E402
from common import CACHE, ROOT, read, rgb  # noqa: E402

if Path(Q.__file__).parent.name != 'market':
    raise SystemExit('the market family\'s quick.py was not the one found')
V = dict(Q.VIEWS, front=(12, 8), left=(-40, 14), right=(40, 14), back=(200, 15), high=(25, 48), below=(20, -28), eye=(0, 3), side=(-90, 8), other=(90, 8))
opt = {a.split('=')[0]: a.split('=')[-1] for a in sys.argv[1:] if a.startswith('--')}
args = [a for a in sys.argv[1:] if not a.startswith('--')]
px, mid, seed = int(opt.get('--px', 520)), '--mid' in opt, int(opt.get('--seed', 0))
pieces, fams = {}, {}
for f in sorted(CACHE.glob('*/pieces.json')):
    fams[f.parent] = len(fams)
    for p in json.loads(f.read_text()):
        pieces[p['name']] = dict(p, dir=f.parent)
recipes = {r['id']: r for f in sorted((ROOT / 'tools/trade').glob('*/recipes.json')) for r in json.loads(f.read_text())}
Q.LAY = {}


def load(d):
    b = fams[d] * 10
    if b in Q.LAY:
        return
    for f in d.glob('layer*_albedo.png'):
        k = int(f.name[5])
        a = [np.asarray(Image.open(d / f'layer{k}_{n}.png').resize((s, s), Image.LANCZOS)).astype(float) / 255 for n, s in (('albedo', 1024), ('normal', 512), ('orm', 512))]
        Q.LAY[b + k] = (np.concatenate([Q.lin(a[0][..., :3]), a[0][..., 3:] if a[0].shape[-1] > 3 else np.zeros((1024, 1024, 1))], -1), a[1], a[2])


def matrix(p):
    t = math.radians(p.get('turn', 0))
    a, b = (math.radians(x) for x in p.get('tilt', [0, 0]))
    ry = np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]])
    rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    rz = np.array([[math.cos(b), -math.sin(b), 0], [math.sin(b), math.cos(b), 0], [0, 0, 1]])
    return ry @ rz @ rx


def build(item):
    col = {k.upper(): opt.get('--' + k, v) for k, v in (('a', '#0d5557'), ('b', '#f3ead2'), ('c', '#ee6a4d'))}
    rows = [{'piece': item}]
    if item[0] == '@':
        r = recipes[item[1:]]
        pal = r.get('colours', {})
        col = {k.upper(): opt.get('--' + k) or (pal.get(k) or ['#cccccc'])[seed % max(1, len(pal.get(k, [])))] for k in 'abc'}
        rows = r['pieces']
    paints, out, n, tris = {}, [[], [], [], [], []], 0, 0
    rng = np.random.default_rng(seed)
    for i, p in enumerate(rows):
        name = p['any'][0 if mid else int(rng.integers(len(p['any'])))] if 'any' in p else p['piece']
        if name not in pieces:
            print('not made:', name)
            continue
        q = pieces[name]
        load(q['dir'])
        P, N, T, A, I = (a.copy() for a in read(q['dir'] / ((q.get('mid') if mid else None) or q['near'])))
        tris += len(I) // 3
        s = p.get('scale', 1)
        s = np.array(s if isinstance(s, list) else [s] * 3, float)
        R = matrix(p)
        P = (P * s) @ R.T + np.array(p.get('at', [0, 0, 0]))
        N = (N / s) @ R.T
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        A = A.astype(int)
        A[:, 0] += fams[q['dir']] * 10
        g = p.get('paint', {})
        for k, w in enumerate('abc', 1):
            h = g.get(w, w.upper())
            paints[10 * i + 10 + k] = Q.hexlin(col.get(h, h))
        painted = A[:, 7] > 0
        A[painted, 7] += 10 * i + 10
        if mid:
            c = A[:, 4:7].astype(float)
            F = I.reshape(-1, 3)
            I = F[~((A[:, 1] == 2) & (c.max(1) - c.min(1) < 0.16 * np.maximum(c.max(1), 1)) & ~painted)[F[:, 0]]].reshape(-1)
        for k, a in enumerate((P, N, T, A)):
            out[k].append(a)
        out[4].append(I + n)
        n += len(P)
    print(item, tris, 'triangles')
    return [np.concatenate(a) for a in out], paints


items, vs = args[1].split(','), (args[2] if len(args) > 2 else 'front left back high').split()
rows = []
for it in items:
    arr, paints = build(it)
    if '--crop' in opt:
        c = [float(x) for x in opt['--crop'].split(',')]
        F = arr[4].reshape(-1, 3)
        m = arr[0][F].mean(1)
        F = F[((m >= c[:3]) & (m <= c[3:])).all(1)]
        use, inv = np.unique(F, return_inverse=True)
        arr = [a[use] for a in arr[:4]] + [inv.reshape(-1)]
    rows += [Q.view(arr, *V[v], px, paints) for v in vs]
n = int(opt.get('--cols', min(len(rows), 3)))
while len(rows) % n:
    rows.append(np.zeros_like(rows[0]))
full = np.concatenate([np.concatenate(rows[i:i + n], 1) for i in range(0, len(rows), n)], 0)
im = Image.fromarray((Q.srgb(full) * 255).astype(np.uint8))
d = ImageDraw.Draw(im)
for i in range(len(items) * len(vs)):
    d.text(((i % n) * px + 4, (i // n) * px + 4), f'{items[i // len(vs)]} {vs[i % len(vs)]}', fill=(255, 255, 255))
im.save(args[0], quality=92)
