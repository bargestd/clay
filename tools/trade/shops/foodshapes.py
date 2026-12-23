"""The food pack's shapes, one mesh an item (19 Dec 2026): `food_pack.glb` ("Food pack" by Pasha on Sketchfab, CC BY 4.0) is
117 meshes merged by material, its goods touching; here it is taken apart into loose parts and put together again by where
they stand. Shapes only: its pictures are real products' and none of them is read.

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/shops/foodshapes.py -- "<his folder>/food_pack.glb"
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stock  # noqa: E402

OUT = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/shops/src'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
P, T, off = [], [], 0
for o in bpy.context.scene.objects:
    if o.type != 'MESH' or not len(o.data.polygons):
        continue
    me = o.data
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    W = np.array(o.matrix_world)
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', t)
    P.append(co.reshape(-1, 3) @ W[:3, :3].T + W[:3, 3])
    T.append(t.reshape(-1, 3) + off)
    off += n
P, T = np.concatenate(P), np.concatenate(T)
_, f, inv = np.unique(np.round(P * 500).astype(np.int64), axis=0, return_index=True, return_inverse=True)
T, V = inv.reshape(-1)[T], P[f]
T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
_, k = np.unique(np.sort(T, 1), axis=0, return_index=True)            # (faces laid twice, back to back)
T = T[np.sort(k)]
par = np.arange(len(V))
while True:
    m, old = np.minimum.reduce([par[T[:, c]] for c in range(3)]), par.copy()
    for c in range(3):
        np.minimum.at(par, T[:, c], m)
    par = par[par]
    if (par == old).all():
        break
u, li = np.unique(par[T[:, 0]], return_inverse=True)
lo = np.full((len(u), 3), 1e9)
hi = -lo
for c in range(3):
    np.minimum.at(lo, li, V[T[:, c]])
    np.maximum.at(hi, li, V[T[:, c]])
g = np.arange(len(u))


def find(a):
    while g[a] != a:
        g[a] = g[g[a]]
        a = g[a]
    return a


idx = np.argsort(lo[:, 0])
for ii, a in enumerate(idx):
    for b in idx[ii + 1:]:
        if lo[b, 0] > hi[a, 0] - 0.02:
            break
        ov = np.minimum(hi[a], hi[b]) - np.maximum(lo[a], lo[b])
        s = np.minimum(hi[a] - lo[a], hi[b] - lo[b])
        if ov[0] > 0.5 * s[0] - 0.01 and ov[1] > 0.5 * s[1] - 0.01 and ov[2] > -0.03:
            g[find(a)] = find(b)
_, it = np.unique(np.array([find(a) for a in range(len(u))])[li], return_inverse=True)
use = sorted({int(p[1][5:]) for fam in (stock.PROVISIONS, stock.COSMETICS, stock.PHONES) for p in fam if p[1].startswith('pack:')})
out = {}
for k in use:
    t = T[it == k]
    vi, ti = np.unique(t, return_inverse=True)
    p = V[vi]
    a, b = p.min(0), p.max(0)
    out[f'p{k}'] = (p - [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]).astype(np.float32)
    out[f't{k}'] = ti.reshape(-1, 3).astype(np.int32)
    print('SHAPE', k, (b - a).round(2), len(t))
np.savez(OUT / 'shapes.npz', **out)
