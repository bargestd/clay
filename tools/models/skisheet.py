"""The jet ski's cut steps (tools/models/skicut.mjs) as near as the player's camera is, in one of her paints: what of her goes to corners
first is seen from two metres, not from her whole length away. Run by Blender, a picture a step and a side:

  blender -b -P tools/models/skisheet.py -- <dir> <name> <paint 0..2> <out dir> <step ...>      (a step: all, 14000 ..)
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
D, NAME, JOB, OUT, STEPS = Path(argv[0]).resolve(), argv[1], int(argv[2]), Path(argv[3]), argv[4:]
OUT.mkdir(parents=True, exist_ok=True)
# where the camera is and what it looks at (hers: bow at -x, y up, m)
VIEWS = {'bow': ((-3.0, 1.1, 1.3), (-1.25, 0.5, 0.1)), 'bars': ((0.35, 1.75, 0.75), (-0.5, 0.95, 0)), 'stern': ((3.0, 1.35, 1.2), (1.2, 0.45, 0.1)), 'side': ((-0.6, 1.0, 2.7), (-0.5, 0.55, 0)), 'whole': ((2.6, 2.0, 3.0), (0, 0.5, 0))}
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in type(sc.render).bl_rna.properties['engine'].enum_items} or bpy.app.version >= (5, 0) else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = 900, 640
sc.view_settings.view_transform = 'Standard'
w = sc.world = bpy.data.worlds.new('w')
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.62, 0.8, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle = 3.2, 0.01
sun.rotation_euler = (math.radians(48), 0, math.radians(-35))
sc.collection.objects.link(sun)
cam = sc.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.angle, cam.data.clip_start = math.radians(56), 0.05
sc.collection.objects.link(cam)


def image(path, data):
    a = np.frombuffer(path.read_bytes(), np.uint8)
    s = int(math.sqrt(len(a) / 4))
    a = a.reshape(s, s, 4)[::-1].astype(np.float32) / 255
    a[..., 3] = 1
    im = bpy.data.images.new(path.name, s, s, alpha=True, is_data=data)
    im.pixels.foreach_set(a.ravel())
    im.pack()
    return im


lin = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
hex_ = lambda h: lin(np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255)
job = json.loads((D / f'{NAME}_jobs.json').read_text())[JOB]
PAINT = np.array([[1, 1, 1], *(hex_(job[k]) for k in ('main', 'second', 'trim', 'under', 'mats', 'dots'))])
ink = bpy.data.materials.new('ink')
ink.use_nodes = True
ink.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*hex_(job['ink']), 1)
m = bpy.data.materials.new('m')
m.use_nodes = True
t, b = m.node_tree, m.node_tree.nodes['Principled BSDF']


def tex(path, data):
    n = t.nodes.new('ShaderNodeTexImage')
    n.image = image(path, data)
    return n.outputs['Color']


mul, col, sep, nm = t.nodes.new('ShaderNodeMix'), t.nodes.new('ShaderNodeVertexColor'), t.nodes.new('ShaderNodeSeparateColor'), t.nodes.new('ShaderNodeNormalMap')
mul.data_type, mul.blend_type, col.layer_name = 'RGBA', 'MULTIPLY', 'paint'
mul.inputs[0].default_value = 1
t.links.new(tex(D / f'{NAME}_plain_color.rgba', False), mul.inputs[6])
t.links.new(col.outputs[0], mul.inputs[7])
t.links.new(mul.outputs[2], b.inputs['Base Color'])
t.links.new(tex(D / f'{NAME}_plain_orm.rgba', True), sep.inputs[0])
t.links.new(sep.outputs[1], b.inputs['Roughness'])
t.links.new(sep.outputs[2], b.inputs['Metallic'])
t.links.new(tex(D / f'{NAME}_normal0.rgba', True), nm.inputs['Color'])
t.links.new(nm.outputs[0], b.inputs['Normal'])


def mesh(name):
    raw = (D / f'{name}.bin').read_bytes()
    nv, ni = np.frombuffer(raw, '<u4', 2, 4)
    p, n = (np.frombuffer(raw, '<f4', nv * 3, 12 + k * nv * 12).reshape(-1, 3) for k in (0, 1))
    uv, i = np.frombuffer(raw, '<f4', nv * 2, 12 + nv * 24).reshape(-1, 2), np.frombuffer(raw, '<u4', ni, 12 + nv * 32).astype(np.int64)
    own = D / f'{name}.grp'
    g = np.frombuffer(own.read_bytes(), np.uint8) if own.exists() else np.zeros(nv, np.uint8)
    me = bpy.data.meshes.new(name)
    up = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
    me.from_pydata(up(p).tolist(), [], i.reshape(-1, 3).tolist())
    q = uv[i].copy()
    q[:, 1] = 1 - q[:, 1]
    me.uv_layers.new(name='uv').data.foreach_set('uv', q.astype(np.float32).ravel())
    me.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[PAINT[g], np.ones(nv)].astype(np.float32).ravel())
    me.materials.append(m if own.exists() else ink)
    me.polygons.foreach_set('use_smooth', np.ones(ni // 3, bool))
    me.normals_split_custom_set_from_vertices(up(n).tolist())
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    return o


for s in STEPS:
    all_ = [mesh(f'{NAME}cut_{s}')] + ([mesh(f'{NAME}name_{JOB}')] if (D / f'{NAME}name_{JOB}.bin').exists() else [])
    for v, (at, to) in VIEWS.items():
        a, c = (Vector((q[0], -q[2], q[1])) for q in (at, to))
        cam.location, cam.rotation_euler = a, (c - a).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = str(OUT / f'{s}_{v}.png')
        bpy.ops.render.render(write_still=True)
    for o in all_:
        bpy.data.objects.remove(o)
