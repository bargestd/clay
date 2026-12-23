"""The pieces' own pictures (19 Dec 2026): the hung clothes, shoes from the side and from above, sachet strips, bags, in one
shot of 1024 (atlas.json says where each lies); the second-hand heap from above and a bale's side, a shot each. And the
shoes' low meshes (src/shoes.npz), reduced here, their pictures laid on by pieces.py.

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/shops/atlas.py -- [atlas,heap,bale,low]
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import goods  # noqa: E402
import kit  # noqa: E402
from kit import garment, mat, mesh, plain, put, s_box, shoe, tube  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
K = 256.0                       # px a metre of the canvas
WHERE = {}
SHOE = [('sneakers', '#b3262a'), ('suede-sneaker', '#e4e1da'), ('cebo', None), ('clogs', '#d9486e'), ('flip-flops', '#1f4fa3'), ('high-heels', None), ('leather-shoes', '#5c3018'), ('slides', '#c93a2e')]
GAR = [('dress-wax', 8, 8), ('dress-wax2', 180, 8), ('jeans', 352, 8), ('khaki', 510, 8), ('kaba', 668, 8), ('tee-red', 856, 8),
       ('polo-stripe', 8, 360), ('shirt-wax2', 200, 360), ('tee-black', 392, 360), ('jersey', 584, 360)]


def at(px, py):
    return px / K, (1024 - py) / K


def atlas():
    for name, px, py in GAR:
        me, by = garment(name)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        lo, hi = co.min(0), co.max(0)
        s = 300 / K
        x, z = at(px, py)
        # (its own metres (x, z) lie at px = ox + x * 300, py = oy - z * 300)
        ox, oy = px - lo[0] * 300, py + hi[2] * 300
        put(me, (ox / K, .3, (1024 - oy) / K), scale=s)
        WHERE[name] = dict(ox=float(ox), oy=float(oy), k=300, lo=lo.tolist(), hi=hi.tolist(), w=float((hi[0] - lo[0]) * 300), h=float((hi[2] - lo[2]) * 300))
    for i, (m, t) in enumerate(SHOE):
        me = shoe(m, 'L', t)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        hi = co.max(0)
        s = 500 / K
        # from its side, the toe to the right: 135 x up to 80
        px, py = 12 + (i % 4) * 152 + 68, 608 + (i // 4) * 92 + 80
        x, z = at(px, py)
        put(me, (x, .4, z), math.pi / 2, scale=s)
        # from above, the toe down
        tx, ty = 12 + i * 76 + 32, 800 + 68
        x, z = at(tx, ty)
        o = put(me, (x, .6, z), scale=s)
        o.rotation_euler = (math.pi / 2, 0, 0)                     # (its sole away from us, the toe down)
        WHERE[f'shoe{i}'] = dict(side=[px, py], top=[tx, ty], k=500, h=float(hi[2]), w=float(hi[0] * 2))
    # sachet strips: 0.3 m of four, 0.7 m long
    rnd = random.Random(12)
    s = 300 / K
    for g in range(2):
        for i in range(4):
            pid = goods.SACHETS[[0, 3, 5, 7, 9, 2, 1, 6][g * 4 + i]]
            for j in range(9 if i % 3 else 8):
                px, py = 792 + g * 108 + (i + .5) * .075 * 300, 368 + (j + 1) * 23.4
                x, z = at(px, py)
                put(goods.sachet(*pid), (x, .1, z), rnd.gauss(0, .05), rnd.gauss(0, .04), scale=s)
        WHERE[f'sachets{g}'] = dict(box=[792 + g * 108, 368, 792 + g * 108 + 90, 368 + 211], strips=[8, 9, 9, 8])
    for g, c in enumerate(('#7a2f1c', '#1b1a1c', '#b5893a')):
        px, py = 72 + g * 120, 1010
        x, z = at(px, py)
        s = 360 / K
        P, F = s_box(.24, .19, .09, .018)
        P[:, 0] *= 1 - .18 * (P[:, 2] / .19)
        put(plain('bag' + c, P, F, c, rough=.45), (x, .2, z), scale=s)
        P, F = s_box(.2, .07, .012, .004)
        put(plain('flap' + c, P, F, c, rough=.4), (x, .2 - .06 * s, z + .1 * s), scale=s)
        P, F = s_box(.03, .02, .006, .002)
        put(plain('clasp', P, F, '#d8b34a', rough=.3, metal=1), (x, .2 - .075 * s, z + .1 * s), scale=s)
        WHERE[f'bag{g}'] = dict(foot=[px, py], k=360)
    kit.shoot(kit.SRC / 'shots/atlas', 0, 4, 0, 4, 512, 24)
    (kit.SRC / 'atlas.json').write_text(json.dumps(WHERE, indent=1))


def heap():
    """1.3 x 0.86 m of thrown clothes, looked down on"""
    from patterns import GARMENTS
    rnd = random.Random(21)
    names = [n for n in GARMENTS if n not in ('vest',)]
    for k in range(95):
        n = rnd.choice(names)
        me, _ = garment(n)
        me = me.copy()
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        p = co.reshape(-1, 3).copy()
        p -= p.mean(0)
        # (rumpled: folded on itself along two lines, then ruffled)
        for _ in range(2):
            a = rnd.uniform(0, 6.28)
            d = np.array([math.cos(a), 0, math.sin(a)])
            t, c = p @ d, rnd.uniform(.02, .16)
            over = t > c
            p[over] -= np.outer(2 * (t[over] - c), d) * .8
            p[over, 1] -= .02
        for _ in range(5):
            f, a, q = rnd.uniform(9, 34), rnd.uniform(0, 6.28), rnd.uniform(0, 6.28)
            ph = (p[:, 0] * math.cos(a) + p[:, 2] * math.sin(a)) * f + q
            p[:, 1] += .10 / f * np.sin(ph + 1.2 * np.sin(ph * .37 + q))
            p[:, 0] += .10 / f * np.cos(ph) * math.cos(a)
            p[:, 2] += .10 / f * np.cos(ph) * math.sin(a)
        me.vertices.foreach_set('co', p.reshape(-1).astype(np.float32))
        me.update()
        put(me, (rnd.uniform(-.1, 1.4), .5 - k * .016, rnd.uniform(-.1, .96)), roll=rnd.uniform(0, 6.28), scale=.8)
    kit.shoot(kit.SRC / 'shots/heap', 0, 1.3, 0, .86, 640, 24)


def bale():
    """a bale's long side, 0.9 x 0.45: clothes pressed hard, straps round them"""
    rnd = random.Random(33)
    t = 0
    while t < .47:
        h = rnd.uniform(.009, .02)
        x = -.05
        while x < .95:
            w = rnd.uniform(.16, .4)
            put(goods.fold_mesh(rnd.choice(['own', 'plain', 'wax']) + str(rnd.randrange(14)), rnd, w, h, .12), (x + w / 2, .1 + rnd.random() * .012, t), 0, rnd.gauss(0, .012))
            x += w * .96
        t += h * .86
    for x in (.11, .34, .57, .8):
        P, F = s_box(.016, .5, .004)
        put(plain('strap', P, F, '#2f6fc0', rough=.35), (x, .03, -.02))
    for z in (.14, .31):
        P, F = s_box(1, .014, .004)
        put(plain('straph', P, F, '#e9e7df', rough=.35), (.45, .034, z))
    kit.shoot(kit.SRC / 'shots/bale', 0, .9, 0, .45, 900, 24)


def low():
    """what pieces.py makes its light meshes from: each shoe's dense shell (points), each garment's outline laid on its simulated
    cloth and cut into few triangles, front and back"""
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    from patterns import GARMENTS, X0, X1, Z0, Z1
    out = {}
    for i, (m, t) in enumerate(SHOE):
        o = put(shoe(m, 'L', t).copy())
        bpy.context.view_layer.objects.active = o
        for q in bpy.context.selected_objects:
            q.select_set(False)
        o.select_set(True)
        r = o.modifiers.new('r', 'REMESH')
        r.mode, r.voxel_size = 'VOXEL', .004
        bpy.ops.object.convert(target='MESH')
        out[f'shoe{i}'] = np.array([v.co[:] for v in o.data.vertices], np.float32)
        print('LOW', m, len(o.data.vertices), flush=True)
    for name, *_ in GAR:
        z = np.load(kit.SRC / 'garments' / f'{name}.npz')
        pat = np.stack([X0 + z['uv'][:, 0] * (X1 - X0), Z0 + z['uv'][:, 1] * (Z1 - Z0)], 1)
        line = [p for p, k in GARMENTS[name][0]]
        loop = line + [(-x, y) for x, y in reversed(line) if x > 1e-6]
        n = len(loop)
        top, foot = max(y for _, y in loop), min(y for _, y in loop)
        inner = [(x, top + (foot - top) * f) for f in (.35, .62, .85) for x in (-.11, 0, .11)]
        if 'jeans' in name or name == 'khaki':
            inner = [(x, y) for x in (-.13, .13) for y in (-.2, -.6, -.85)]
        v, _, f, *_ = delaunay_2d_cdt([Vector(p) for p in loop + inner], [(k, (k + 1) % n) for k in range(n)], [list(range(n))], 1, 1e-6)
        v = np.array([p[:] for p in v])
        nf = int(z['faces'][:z['front']].max()) + 1
        for side, pick in (('f', np.arange(nf)), ('b', np.unique(z['faces'][z['front']:]))):
            j = [pick[np.argmin(((pat[pick] - p) ** 2).sum(1))] for p in v]
            out[f'{name}-{side}'] = z['pos'][j].astype(np.float32)
        out[f'{name}-t'] = np.array([q for q in f if len(q) == 3], np.int32)
        out[f'{name}-n'] = np.array([n])
        print('LOW', name, len(v), len(f), flush=True)
    np.savez(kit.SRC / 'low.npz', **out)


if __name__ == '__main__':
    for a in (args[0].split(',') if args else ('atlas', 'heap', 'bale', 'low')):
        kit.start()
        globals()[a]()
