"""A whole stand of recipes.json seen without Blender (19 Dec 2026), and its triangles against the budgets.

  python tools/trade/market/stand.py out.jpg [id,id] ["high front"] [--px=600] [--seed=0] [--stock=1] [--mid]
"""
import json
import sys

import quick
from kit import *
from quick import VIEWS, view

opt = {a.split('=')[0]: a.split('=')[-1] for a in sys.argv[1:] if a.startswith('--')}
args = [a for a in sys.argv[1:] if not a.startswith('--')]
px, stock, lv = int(opt.get('--px', 600)), float(opt.get('--stock', 1)), 'mid' if '--mid' in opt else 'near'
where, lay = {}, {}
for f in sorted(OUT.parent.glob('*/pieces.json')):
    for p in json.loads(f.read_text()):
        where.setdefault(p['name'], (f.parent, p))
quick.LAY.clear()


def layer(fam, k):
    if (fam, k) not in lay:
        n = lay[(fam, k)] = len(lay)
        a, b, o = (np.asarray(Image.open(fam / f'layer{k}_{m}.png')).astype(float) / 255 for m in ('albedo', 'normal', 'orm'))
        quick.LAY[n] = (np.concatenate([lin(a[..., :3]), a[..., 3:]], -1), b, o)
    return lay[(fam, k)]


def turned(t, a, b):
    t, a, b = (math.radians(x) for x in (t, a, b))
    ry = np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]])
    rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    return ry @ np.array([[math.cos(b), -math.sin(b), 0], [math.sin(b), math.cos(b), 0], [0, 0, 1]]) @ rx


def tris(n, k):
    fam, p = where[n]
    return len(read(fam / p[k])[4]) // 3


def stand(r, seed):
    g, parts, base = np.random.default_rng(seed + 11), [[], [], [], [], []], 0
    pal = {s: r['colours'][s][seed % len(r['colours'][s])] for s in 'abc' if r['colours'].get(s)}
    for p in r['pieces']:
        names = p.get('any') or [p['piece']]
        n, c, j = names[int(g.integers(len(names)))], g.random(), g.uniform(-1, 1, 3)
        if c > p.get('chance', 1) or stock < p.get('stock', 0) or (lv == 'mid' and (p.get('chance', 1) < 0.5 or p.get('stock', 0) > 0.7)):
            continue
        fam, pc = where[n]
        P, N, T, A, I = (np.array(x) for x in read(fam / pc[lv]))
        J, s = p.get('jitter', [0, 0]), p.get('scale', 1)
        s = np.array(s if isinstance(s, list) else [s] * 3, float)
        R = turned(p.get('turn', 0) + j[2] * J[1], *p.get('tilt', [0, 0]))
        P = (P * s) @ R.T + p.get('at', [0, 0, 0]) + np.array([j[0] * J[0], 0, j[1] * J[0]])
        N = (N / s) @ R.T
        own = A[:, 7].copy()
        for q, key in enumerate('abc', 1):
            v = p.get('paint', {}).get(key, key.upper())
            if v in ('A', 'B', 'C'):
                A[own == q, 7] = 'ABC'.index(v) + 1
            elif (own == q).any():                                          # (a colour of its own: a fourth slot here)
                A[own == q, 7] = 4
                A[own == q, 4:7] = [int(v[k:k + 2], 16) for k in (1, 3, 5)]
        for k in np.unique(A[:, 0]):
            on = (A[:, 0] == k) & np.isin(A[:, 1], (TEX, CLOTH, BED))
            if on.any():
                A[on, 0] = layer(fam, int(k)) + 100
        A[A[:, 0] >= 100, 0] -= 100
        for k, x in enumerate((P, N, T, A, I + base)):
            parts[k].append(x)
        base += len(P)
    return [np.concatenate(x) for x in parts], {k + 1: hexlin(v) for k, v in ((('a', 'b', 'c').index(s), v) for s, v in pal.items())}


rows = []
for r in json.loads((Path(__file__).parent / 'recipes.json').read_text()):
    miss = [n for p in r['pieces'] for n in (p.get('any') or [p['piece']]) if n not in where]
    most = sum(max(tris(n, 'near') for n in (p.get('any') or [p['piece']]) if n in where) for p in r['pieces'])
    mean = sum(p.get('chance', 1) * np.mean([tris(n, 'near') for n in (p.get('any') or [p['piece']]) if n in where]) for p in r['pieces'])
    mid = sum(tris((p.get('any') or [p['piece']])[0], 'mid') for p in r['pieces'] if p.get('chance', 1) >= 0.5 and p.get('stock', 0) <= 0.7)
    far = sum(8 if 'cone' in q else 10 for q in r['far'])
    print(f"{r['id']:18} near {mean:5.0f} (most {most})  mid {mid:4}  far {far:3} {'MISSING ' + str(miss) if miss else ''}")
    if args and (len(args) < 2 or r['id'] in args[1].split(',')):
        a, paints = stand(r, int(opt.get('--seed', 0)))
        rows.append(np.concatenate([view(a, *VIEWS[v], px, paints) for v in (args[2] if len(args) > 2 else 'high front').split()], 1))
if rows:
    W = max(1, round(math.sqrt(len(rows) * 1.5 * px / rows[0].shape[1])))
    while len(rows) % W:
        rows.append(np.zeros_like(rows[0]))
    Image.fromarray((srgb(np.concatenate([np.concatenate(rows[i:i + W], 1) for i in range(0, len(rows), W)], 0)) * 255).astype(np.uint8)).save(args[0], quality=92)
