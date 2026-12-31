"""Does the plan close? The mall's floor is flooded from the court, stopped by its walls, its gates and its shops' sides: where it runs past the floors laid there is a slot one sees through.
   uv run --offline --no-project --with shapely --with numpy python tools/mall/slots.py [plan.json]"""
import json, math, sys, numpy as np, shapely
from collections import deque
from shapely.geometry import Polygon
from shapely.ops import unary_union
p = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'src/mall/plan.json')); s = .04
pr = lambda r: Polygon([(r[2*i], r[2*i+1]) for i in range(len(r)//2)]); U = [u for u in p['units'] if not u.get('up')]; ids = [(u['id'], pr(u['ring'])) for u in U]
lines = [w[:4] for w in p['walls']]+[g[:4] for g in p['gates']]
for u in U:
    r = u['ring']; n = len(r)//2; lines += [[r[2*k], r[2*k+1], r[(2*k+2) % (2*n)], r[(2*k+3) % (2*n)]] for k in range(n)]
tri = lambda f: [t for i in range(0, len(f)-5, 6) if (t := Polygon([(f[i], f[i+1]), (f[i+2], f[i+3]), (f[i+4], f[i+5])])).area > 1e-6]
floor = unary_union([t for k in ('court', 'hall', 'ways') for t in tri(p[k])]).buffer(.3)
x0, y0, x1, y1 = [int(v)-2 for v in unary_union([q for _, q in ids]+[floor]).bounds]; W, H = int((x1+4-x0)/s), int((y1+4-y0)/s); stop = np.zeros((H, W), bool)
for a in lines:
    t = np.linspace(0, 1, int(math.hypot(a[2]-a[0], a[3]-a[1])/.012)+2); stop[((a[1]+(a[3]-a[1])*t-y0)/s).astype(int), ((a[0]+(a[2]-a[0])*t-x0)/s).astype(int)] = 1
# (only what lies past the floors but within 1.5 m of them is looked into)
yy, xx = np.mgrid[0:H, 0:W]; X, Y = x0+(xx+.5)*s, y0+(yy+.5)*s; inn = shapely.contains_xy(floor, X, Y); near = shapely.contains_xy(floor.buffer(1.5), X, Y) & ~inn
c = np.array(p['courtRing']).reshape(-1, 2).mean(0); q = deque([(int((c[1]-y0)/s), int((c[0]-x0)/s))]); seen = np.zeros_like(stop); seen[q[0]] = 1
while q:
    i, j = q.popleft()
    for k, l in ((i+1, j), (i-1, j), (i, j+1), (i, j-1)):
        if 0 <= k < H and 0 <= l < W and not seen[k, l] and not stop[k, l] and (inn[k, l] or near[k, l]): seen[k, l] = 1; q.append((k, l))
bad = seen & near; g = unary_union([shapely.box(x-s*.6, y-s*.6, x+s*.6, y+s*.6) for x, y in zip(X[bad], Y[bad])]) if bad.any() else None
out = [c for c in getattr(g, 'geoms', [g]) if c.area > .03] if g is not None else []
print(f'{seen.sum()*s*s:.0f} m2 of floor reached, {len(out)} slots')
for c in sorted(out, key=lambda c: -c.area)[:30]: print('  ', [round(v, 1) for v in c.bounds], f'{c.area:.2f} m2 by', [i for i, r in ids if r.distance(c) < .3])
