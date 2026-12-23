"""Whole stands for looking at them before the game (docs/worklog/markets-stands.md), 19 Dec 2026: each recipe laid out as
tools/trade/pack.py and wasm/accra-trade do, every piece from the family it is made in, written as one piece a variation
into a folder tools/trade/render.py reads (look.py --from=). Not shipped.

  uv run --no-project --with numpy --with pillow python tools/trade/stands/assemble.py <out folder> [stock 0..1] [recipe...]
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import CACHE, read, rgb, trp1  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
stock, only = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0, sys.argv[3:]
where, layers = {}, {}
for f in sorted(CACHE.glob('*/pieces.json')):
    for p in json.loads(f.read_text()):
        where.setdefault(p['name'], (f.parent, p))


def layer(fam, k):
    if (fam, k) not in layers:
        n = layers[(fam, k)] = len(layers)
        for m in ('albedo', 'normal', 'orm'):
            Image.open(fam / f'layer{k}_{m}.png').save(out / f'layer{n}_{m}.png', compress_level=1)
    return layers[(fam, k)]


rows = []
for r in json.loads((Path(__file__).parent / 'recipes.json').read_text()):
    if only and r['id'] not in only:
        continue
    for seed in range(3):
        g = np.random.default_rng(seed * 101 + 7)
        pal = {s: r['colours'][s][seed % len(r['colours'][s])] for s in 'abc' if r['colours'].get(s)}
        for lv in ('near', 'mid'):
            parts, tri, miss, g = [], 0, [], np.random.default_rng(seed * 101 + 7)
            for p in r['pieces']:
                names = p.get('any') or [p['piece']]
                n, c, j = names[int(g.integers(len(names)))], g.random(), g.uniform(-1, 1, 3)
                if c > p.get('chance', 1) and seed or stock < p.get('stock', 0):
                    continue
                if n not in where:
                    miss.append(n)
                    continue
                fam, pc = where[n]
                P, N, T, A, I = (x.copy() for x in read(fam / pc[lv]))
                J = p.get('jitter', [0, 0])
                t = math.radians(p.get('turn', 0) + j[2] * J[1])
                a, b = (math.radians(x) for x in p.get('tilt', [0, 0]))
                R = np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]]) @ np.array([[math.cos(b), -math.sin(b), 0], [math.sin(b), math.cos(b), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
                s = p.get('scale', 1)
                P = (P * np.array(s if isinstance(s, list) else [s] * 3)) @ R.T + np.array(p.get('at', [0, 0, 0])) + [j[0] * J[0], 0, j[1] * J[0]]
                own = A[:, 7].copy()
                for k, w in enumerate('abc', 1):
                    on = own == k
                    if on.any():
                        v = p.get('paint', {}).get(w, w.upper())
                        v = v if v[0] == '#' else pal.get(v.lower(), '#ffffff')
                        # (the paint goes into the vertex's own colour, all in slot A: look at them with --a=#ffffff)
                        A[on, 7] = 1
                        A[on, 4:7] = rgb(v)
                tx = np.isin(A[:, 1], (0, 3, 4))
                for k in np.unique(A[tx, 0]):
                    A[tx & (A[:, 0] == k), 0] = 100 + layer(fam, int(k))
                A[tx, 0] -= 100
                parts.append((P, N @ R.T, T, A, I))
                tri += len(I) // 3
            o, nv = [[], [], [], [], []], 0
            for q in parts:
                for k in range(4):
                    o[k].append(q[k])
                o[4].append(q[4] + nv)
                nv += len(q[0])
            name = f"{r['id']}-{seed}" + ('-mid' if lv == 'mid' else '')
            trp1(out / f'{name}.bin', tuple(np.concatenate(x) for x in o))
            rows.append({'name': name, 'near': f'{name}.bin', 'mid': f'{name}.bin'})
            print(f'{name:22} {tri:5}', 'missing: ' + ', '.join(miss) if miss else '')
(out / 'pieces.json').write_text(json.dumps(rows))
