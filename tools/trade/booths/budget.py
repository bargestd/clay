"""What each recipe of this family draws, counted as tools/trade/pack.py counts it, without writing the pack (19 Dec 2026).

  uv run --no-project --with numpy python tools/trade/booths/budget.py
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import CACHE, read  # noqa: E402

P = {p['name']: dict(p, dir=f.parent) for f in CACHE.glob('*/pieces.json') for p in json.loads(f.read_text())}


def tri(p, lv):
    a = read(p['dir'] / (p.get(lv) or p['near']))
    f, at = a[4].reshape(-1, 3), a[3]
    if lv == 'near':
        return len(f)
    c = at[:, 4:7].astype(float)
    return int((~((at[:, 1] == 2) & (c.max(1) - c.min(1) < 0.16 * np.maximum(c.max(1), 1)) & (at[:, 7] == 0))[f[:, 0]]).sum())


for r in json.loads(Path(__file__).with_name('recipes.json').read_text()):
    n = m = 0
    miss, parts = [], []
    for q in r['pieces']:
        k = q['any'][0] if 'any' in q else q['piece']
        if k not in P:
            miss.append(k)
            continue
        n += tri(P[k], 'near')
        if q.get('chance', 1) >= 0.5 and q.get('stock', 0) <= 0.7:
            m += tri(P[k], 'mid')
            parts.append((tri(P[k], 'mid'), k))
    far = sum(8 if 'cone' in q else 10 for q in r.get('far', []))
    print(f"{r['id']:28} near {n:5}  mid {m:4}  far {far:3}" + ('   OVER ' + ', '.join(f'{k} {t}' for t, k in sorted(parts)[::-1][:6]) if n > 5000 or m > 600 or far > 24 else '') + ('   not made: ' + ', '.join(miss) if miss else ''))
