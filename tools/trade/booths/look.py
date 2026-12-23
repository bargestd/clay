"""Pieces and whole recipes of this family (and the sisters' pieces a recipe names), seen from every side in one run of
Blender, a sheet each (19 Dec 2026). The materials are tools/trade/render.py's; glow shines, a recipe is put together as
pack.py's `matrix` does.

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/booths/look.py -- <out folder> <item> [item...] [--mid|--far] [--views=front,eye,...] [--size=780x585] [--a=#hex ...] [--night]
  an item: a piece, pieces in a row `a+b+c`, or a recipe `@id` (its far boxes too, with --far)
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import CACHE, ROOT, read, rgb  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
opt = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in args if a.startswith('--'))
pos = [a for a in args if not a.startswith('--')]
OUT = Path(pos[0])
OUT.mkdir(parents=True, exist_ok=True)
lv = 'mid' if 'mid' in opt else 'near'
LIN = lambda c: [(v / 255 / 12.92 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in rgb(c)]
pieces = {}
for f in sorted(CACHE.glob('*/pieces.json')):
    for p in json.loads(f.read_text()):
        pieces[p['name']] = dict(p, dir=f.parent)
recipes = {}
for f in sorted((ROOT / 'tools/trade').glob('*/recipes.json')):
    for r in json.loads(f.read_text()):
        recipes[r['id']] = r
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
mats = {}


def mat(d, layer, kind, colour, gloss, masked):
    key = (str(d) if kind in (0, 3, 4) else '', layer if kind in (0, 3, 4) else -1, kind, colour, gloss, masked)
    if key in mats:
        return mats[key]
    m = mats[key] = bpy.data.materials.new('m%d' % len(mats))
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    if kind in (0, 3, 4):
        def tex(k, cs):
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = bpy.data.images.load(str(d / f'layer{layer}_{k}.png'), check_existing=True)
            n.image.colorspace_settings.name = cs
            n.image.alpha_mode = 'CHANNEL_PACKED'
            return n
        a, mul = tex('albedo', 'sRGB'), t.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type, mul.clamp_result = 'RGBA', 'MULTIPLY', False
        mul.inputs[7].default_value = (*[v * (4.67 if masked else 1) for v in colour], 1)
        mul.inputs[0].default_value = 1
        t.links.new(a.outputs[0], mul.inputs[6])
        if masked:
            t.links.new(a.outputs[1], mul.inputs[0])
        t.links.new(mul.outputs[2], b.inputs['Base Color'])
        nt, nm = tex('normal', 'Non-Color'), t.nodes.new('ShaderNodeNormalMap')
        sp, cb = t.nodes.new('ShaderNodeSeparateColor'), t.nodes.new('ShaderNodeCombineColor')
        cb.inputs[2].default_value = 1
        t.links.new(nt.outputs[0], sp.inputs[0])
        t.links.new(sp.outputs[0], cb.inputs[0])
        t.links.new(sp.outputs[1], cb.inputs[1])
        t.links.new(cb.outputs[0], nm.inputs['Color'])
        t.links.new(nm.outputs[0], b.inputs['Normal'])
        o, so = tex('orm', 'Non-Color'), t.nodes.new('ShaderNodeSeparateColor')
        t.links.new(o.outputs[0], so.inputs[0])
        t.links.new(so.outputs[1], b.inputs['Roughness'])
        t.links.new(so.outputs[2], b.inputs['Metallic'])
    else:
        b.inputs['Base Color'].default_value = (*colour, 1)
        b.inputs['Roughness'].default_value = 0.95 - 0.8 * gloss / 255
        if kind == 2:
            b.inputs['Alpha'].default_value = 0.12
        if kind == 5:
            b.inputs['Emission Color'].default_value = (*colour, 1)
            b.inputs['Emission Strength'].default_value = 3 if 'night' in opt else 0.5
    return m


def matrix(p):
    t = math.radians(p.get('turn', 0))
    a, b = (math.radians(x) for x in p.get('tilt', [0, 0]))
    ry = np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]])
    rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    rz = np.array([[math.cos(b), -math.sin(b), 0], [math.sin(b), math.cos(b), 0], [0, 0, 1]])
    return ry @ rz @ rx


def add(name, p, col, coll):
    """one piece where `p` has it, its paint in `col` (A, B, C) or the recipe's own for it"""
    q = pieces[name]
    P, N, T, A, I = read(q['dir'] / (q.get(lv) or q['near']))
    s = p.get('scale', 1)
    s = np.array(s if isinstance(s, list) else [s] * 3, float)
    R = matrix(p)
    P = (P * s) @ R.T + np.array(p.get('at', [0, 0, 0]))
    N = (N / s) @ R.T
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    g = p.get('paint', {})
    own = [None] + [LIN(col[g[k]] if g.get(k) in col else g[k]) if k in g else LIN(col[k.upper()]) for k in 'abc']
    F = I.reshape(-1, 3)
    if lv == 'mid':                                     # as pack.py `thin`: a grey pane is not there in the distance
        c = A[:, 4:7].astype(float)
        F = F[~((A[:, 1] == 2) & (c.max(1) - c.min(1) < 0.16 * np.maximum(c.max(1), 1)) & (A[:, 7] == 0))[F[:, 0]]]
    if not len(F):
        return P
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], F.tolist())
    uv = me.uv_layers.new()
    J = F.reshape(-1)
    uv.data.foreach_set('uv', np.stack([T[J, 0], 1 - T[J, 1]], 1).astype(np.float32).reshape(-1))
    slots = {}
    for f, t in zip(me.polygons, F):
        a = A[t[0]]
        tint = LIN('#%02x%02x%02x' % tuple(int(v) for v in a[4:7]))
        c = tuple(round(v * w, 4) for v, w in zip(own[a[7]], tint)) if a[7] else tuple(tint)
        m = mat(q['dir'], int(a[0]), int(a[1]), c, int(a[3]), bool(a[7]))
        if m.name not in slots:
            slots[m.name] = len(me.materials)
            me.materials.append(m)
        f.material_index = slots[m.name]
        f.use_smooth = True
    me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).tolist())
    coll.objects.link(bpy.data.objects.new(name, me))
    return P


g = bpy.data.meshes.new('g')
g.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
gm = bpy.data.materials.new('g')
gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.28, 0.2, 0.14, 1)
g.materials.append(gm)
ground = bpy.data.objects.new('g', g)
sc.collection.objects.link(ground)
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
sun.data.energy, sun.data.angle = (0.02 if 'night' in opt else 4), 0.01
sun.rotation_euler = (math.radians(-38), math.radians(-18), math.radians(20))
sc.collection.objects.link(sun)
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.95, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.02 if 'night' in opt else 0.7
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
sc.collection.objects.link(cam)
sc.camera = cam
W, H = (int(v) for v in opt.get('size', '780x585').split('x'))
sc.render.engine = 'CYCLES'
sc.cycles.samples = int(opt.get('samples', 20))
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = 'AgX'
sc.render.use_persistent_data = False
sc.render.threads_mode, sc.render.threads = 'FIXED', 4
VIEWS = {'front': (0.30, 1, 0.22), 'left': (-0.9, 1, 0.25), 'side': (-1, 0.12, 0.2), 'other': (1, 0.12, 0.2), 'back': (0.45, -1, 0.3), 'high': (0.5, 1, 1.5), 'below': (0.3, 0.9, -0.45), 'straight': (0, 1, 0.02)}
views = opt.get('views', 'front,left,back,high,below,other').split(',')

for item in pos[1:]:
    coll = bpy.data.collections.new(item)
    sc.collection.children.link(coll)
    all_, ground_low = [], 0
    col = {k.upper(): opt.get(k, v) for k, v in (('a', '#0d5557'), ('b', '#f3ead2'), ('c', '#ee6a4d'))}
    if item.startswith('@'):
        r = recipes[item[1:]]
        pal = r.get('colours', {})
        n = int(opt.get('seed', 0))
        col = {k.upper(): opt.get(k) or (pal.get(k) or ['#cccccc'])[n % len(pal.get(k) or [1])] for k in 'abc'}
        if 'far' in opt:
            for q in r.get('far', []):
                me = bpy.data.meshes.new('f')
                if 'box' in q:
                    x, y, z, bw, bh, bd = q['box']
                    V = [(x + sx * bw / 2, y + sy * bh / 2, z + sz * bd / 2) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
                    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
                else:
                    x, y, z, rr, hh = q['cone']
                    V = [(x + rr * math.cos(i * math.pi / 4), y, z + rr * math.sin(i * math.pi / 4)) for i in range(8)] + [(x, y + hh, z)]
                    F = [(i, (i + 1) % 8, 8) for i in range(8)]
                c = q.get('colour', 'A')
                me.from_pydata([(a, -c_, b) for a, b, c_ in V], [], F)
                me.materials.append(mat(None, -1, 1, tuple(LIN(col.get(c, c))), 40, False))
                coll.objects.link(bpy.data.objects.new('f', me))
                all_.append(np.array(V))
        else:
            rng = np.random.default_rng(n)
            for q in r['pieces']:
                name = q['any'][0 if lv == 'mid' else int(rng.integers(len(q['any'])))] if 'any' in q else q['piece']
                if lv == 'near' and rng.random() > q.get('chance', 1):
                    continue
                if name not in pieces:
                    print('NOT MADE', name)
                    continue
                all_.append(add(name, q, col, coll))
    else:
        x = 0
        for name in item.split('+'):
            P = read(pieces[name]['dir'] / pieces[name][lv])[0]
            all_.append(add(name, {'at': [x - float(P[:, 0].min()), 0, 0]}, col, coll))
            x += float(np.ptp(P[:, 0])) + 0.12
    P = np.concatenate(all_)
    V = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
    lo, hi = Vector(V.min(0).tolist()), Vector(V.max(0).tolist())
    c, rad = (lo + hi) / 2, (hi - lo).length / 2
    for v in views:
        if v == 'eye':
            # a customer before it: 1.6 m up, 1.6 m off, looking at the window
            cam.location = Vector((c.x + 0.35, hi.y + 1.5, 1.62))
            at = Vector((c.x, 0, 1.35))
            cam.data.lens = 24
        else:
            d = Vector(VIEWS[v]).normalized()
            at = c
            cam.data.lens = 50
            cam.location = c + d * rad * float(opt.get('dist', 3.2))
            if v != 'below':
                cam.location.z = max(cam.location.z, 0.05 * rad)
        ground.hide_render = v == 'below'
        cam.data.clip_start = 0.005
        cam.rotation_euler = (at - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = str(OUT / f"{item.replace('@', 'r-').split('+')[0]}{'' if lv == 'near' else '_mid'}{'_far' if 'far' in opt else ''}{'_night' if 'night' in opt else ''}_{v}.png")
        bpy.ops.render.render(write_still=True)
    for o in list(coll.objects):
        bpy.data.objects.remove(o)
    sc.collection.children.unlink(coll)
