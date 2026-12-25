"""The fishing boat's near parts as near as the player's camera is (tools/models/skisheet.py is the jet ski's): each step of her outside and
of what is in her beside the source's.

  blender -b -P tools/models/shipsheet.py -- <dir> <out dir> <outside:inside ...>      (src:src, 6200:6500, 3500:3500 ..)
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
D, OUT, STEPS = Path(argv[0]).resolve(), Path(argv[1]), argv[2:]
OUT.mkdir(parents=True, exist_ok=True)
VIEWS = {'rail': ((0.4, 2.9, 4.2), (-0.6, 1.5, 1.2)), 'deck': ((3.9, 3.9, 1.7), (0.9, 1.0, -0.3)), 'ring': ((1.9, 2.4, 3.9), (1.2, 1.5, 1.6)), 'house': ((0.9, 3.4, 2.6), (-1.4, 2.4, 0.2)), 'bow': ((-6.4, 2.6, 2.4), (-3.4, 1.8, 0.2))}
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE' if bpy.app.version >= (5, 0) else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = 900, 640
sc.view_settings.view_transform = 'Standard'
w = sc.world = bpy.data.worlds.new('w')
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.62, 0.8, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle = 3.2, 0.01
sun.rotation_euler = (math.radians(48), 0, math.radians(35))
sc.collection.objects.link(sun)
cam = sc.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.angle, cam.data.clip_start = math.radians(56), 0.05
sc.collection.objects.link(cam)
up = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)


def image(path, data):
    a = np.frombuffer(path.read_bytes(), np.uint8)
    s = int(math.sqrt(len(a) / 4))
    a = a.reshape(s, s, 4)[::-1].astype(np.float32) / 255
    a[..., 3] = 1
    im = bpy.data.images.new(path.name, s, s, alpha=True, is_data=data)
    im.pixels.foreach_set(a.ravel())
    im.pack()
    return im


def material(col, nrm):
    m = bpy.data.materials.new(col)
    m.use_nodes = True
    t, b = m.node_tree, m.node_tree.nodes['Principled BSDF']
    c, n, k = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeNormalMap')
    c.image, n.image = image(D / col, False), image(D / nrm, True)
    t.links.new(c.outputs[0], b.inputs['Base Color'])
    t.links.new(n.outputs[0], k.inputs['Color'])
    t.links.new(k.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.7
    return m


def mesh(name):
    raw = (D / f'{name}.bin').read_bytes()
    if raw[:4] == b'ACM1':
        nv, ni = np.frombuffer(raw, '<u4', 2, 4)
        p, n = (np.frombuffer(raw, '<f4', nv * 3, 12 + k * nv * 12).reshape(-1, 3) for k in (0, 1))
        uv, i = np.frombuffer(raw, '<f4', nv * 2, 12 + nv * 24).reshape(-1, 2), np.frombuffer(raw, '<u4', ni, 12 + nv * 32).astype(np.int64)
        m = material(f'{name}_color.rgba', f'{name}_normal.rgba')
    else:
        nv, nt = np.frombuffer(raw, '<u4', 2, 4)
        ni, n = nt * 3, None
        p, uv = np.frombuffer(raw, '<f4', nv * 3, 12).reshape(-1, 3), np.frombuffer(raw, '<f4', nv * 2, 12 + nv * 12).reshape(-1, 2)
        i = np.frombuffer(raw, '<u4', ni, 12 + nv * 20).astype(np.int64)
        whose = name.split('_')[0]
        m = material(f'{whose}_albedo0.rgba', f'{whose}_normal0.rgba')
        n = np.frombuffer((D / f'{whose}_nrm.bin').read_bytes(), '<f4')
        n = n.reshape(-1, 3) if len(n) == nv * 3 else None
    me = bpy.data.meshes.new(name)
    me.from_pydata(up(p).tolist(), [], i.reshape(-1, 3).tolist())
    q = uv[i].copy()
    q[:, 1] = 1 - q[:, 1]
    me.uv_layers.new(name='uv').data.foreach_set('uv', q.astype(np.float32).ravel())
    me.materials.append(m)
    me.polygons.foreach_set('use_smooth', np.ones(ni // 3, bool))
    if n is not None:
        me.normals_split_custom_set_from_vertices(up(n).tolist())
    else:
        me.set_sharp_from_angle(angle=math.radians(40))
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    return o


for s in STEPS:
    a, b = s.split(':')
    all_ = [mesh(f'shipout_{a}'), mesh(f'shipin_{b}')]
    for v, (at, to) in VIEWS.items():
        f, c = (Vector((q[0], -q[2], q[1])) for q in (at, to))
        cam.location, cam.rotation_euler = f, (c - f).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = str(OUT / f'{a}_{v}.png')
        bpy.ops.render.render(write_still=True)
    for o in all_:
        bpy.data.objects.remove(o)
