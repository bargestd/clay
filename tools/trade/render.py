"""Pieces of a family as they will look, in Blender, for looking at them before the game (19 Dec 2026): the layers' colour,
normals and roughness, the paint slots in colours A, B, C, glass clear, under an Accra noon sun.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/render.py -- <family> <out.png> [piece,piece...] [--mid] [--a=#hex --b=#hex --c=#hex] [--view=front|high|below|side|back]
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CACHE, read, rgb  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
opt = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in args if a.startswith('--'))
pos = [a for a in args if not a.startswith('--')]
fam, out = pos[0], pos[1]
want = pos[2].split(',') if len(pos) > 2 else None
D = CACHE / fam
paint = [None, opt.get('a', '#c0392b'), opt.get('b', '#f0ead8'), opt.get('c', '#2a6f9e')]
lin = lambda c: [(v / 255 / 12.92 if v <= 10 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in rgb(c)]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
mats = {}


def mat(layer, kind, slot, col, gloss):
    key = (layer if kind in (0, 3, 4) else -1, kind, slot, col, gloss)
    if key in mats:
        return mats[key]
    m = bpy.data.materials.new(str(key))
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    own = lin(paint[slot]) if slot else [1, 1, 1]
    if kind in (0, 3, 4):
        def tex(k, cs):
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = bpy.data.images.load(str(D / f'layer{layer}_{k}.png'), check_existing=True)
            n.image.colorspace_settings.name = cs
            n.image.alpha_mode = 'CHANNEL_PACKED'
            return n
        a = tex('albedo', 'sRGB')
        mul = t.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs[7].default_value = (*[v * 4.67 * w for v, w in zip(own, lin('#%02x%02x%02x' % col))], 1) if slot else (*lin('#%02x%02x%02x' % col), 1)
        mul.clamp_result = False
        t.links.new(a.outputs[0], mul.inputs[6])
        if slot:
            t.links.new(a.outputs[1], mul.inputs[0])
        else:
            mul.inputs[0].default_value = 1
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
        c = [v * w for v, w in zip(own, lin('#%02x%02x%02x' % col))]
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Roughness'].default_value = 0.95 - 0.8 * gloss / 255
        if kind == 2:
            b.inputs['Alpha'].default_value = 0.25
    mats[key] = m
    return m


x = 0.0
lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
for p in json.loads((D / 'pieces.json').read_text()):
    if want and p['name'] not in want:
        continue
    P, N, T, A, I = read(D / p['mid' if 'mid' in opt else 'near'])
    w = np.ptp(P[:, 0])
    P = P + [x - P[:, 0].min(), 0, 0]
    x += w + 0.25
    # (three's frame to Blender's: x, -z, y)
    V = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
    for i in range(3):
        lo[i], hi[i] = min(lo[i], V[:, i].min()), max(hi[i], V[:, i].max())
    me = bpy.data.meshes.new(p['name'])
    F = I.reshape(-1, 3)
    me.from_pydata(V.tolist(), [], F.tolist())
    uv = me.uv_layers.new()
    uv.data.foreach_set('uv', np.stack([T[I, 0], 1 - T[I, 1]], 1).astype(np.float32).reshape(-1))
    slots = {}
    for f, t in zip(me.polygons, F):
        a = A[t[0]]
        m = mat(int(a[0]), int(a[1]), int(a[7]), tuple(int(v) for v in a[4:7]), int(a[3]))
        if m.name not in slots:
            slots[m.name] = len(me.materials)
            me.materials.append(m)
        f.material_index = slots[m.name]
        f.use_smooth = True
    me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).tolist())
    sc.collection.objects.link(bpy.data.objects.new(p['name'], me))
g = bpy.data.meshes.new('g')
g.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
gm = bpy.data.materials.new('g')
gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.28, 0.2, 0.14, 1)
g.materials.append(gm)
sc.collection.objects.link(bpy.data.objects.new('g', g))
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
sun.data.energy, sun.data.angle = 4, 0.01
sun.rotation_euler = (math.radians(38), math.radians(-18), math.radians(20))
sc.collection.objects.link(sun)
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.95, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
sc.collection.objects.link(cam)
sc.camera = cam
c, r = (lo + hi) / 2, (hi - lo).length / 2
d = Vector({'front': (0.35, 1, 0.3), 'high': (0.5, 1, 0.9), 'below': (0.3, 0.55, -0.35), 'side': (1, 0.2, 0.25), 'back': (-0.4, -1, 0.35)}[opt.get('view', 'front')]).normalized()
cam.data.lens = 50
cam.data.clip_start = 0.005
at = c + d * r * 3.1
at.z = max(at.z, 0.12)
cam.location = at
cam.rotation_euler = (c - at).to_track_quat('-Z', 'Y').to_euler()
sc.render.engine = 'CYCLES'
sc.cycles.samples = 24
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1100, 750
sc.view_settings.view_transform = 'AgX'
sc.render.threads_mode, sc.render.threads = 'FIXED', 4
sc.render.filepath = str(Path(out).resolve())
bpy.ops.render.render(write_still=True)
