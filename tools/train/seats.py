"""Kobina's two seat models (his drive, 29 Dec 2026: "Train seats.zip", "Modern Bus Seat.zip") each joined into one .glb with its pictures, in metres, standing on
its middle, for tools/models/source.py and then his remesher (tools/models/stepdown.mjs).
  Blender -b -P tools/train/seats.py -- <unpacked dir> <bench|bus> <out.glb>"""
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector
src, kind, out = sys.argv[sys.argv.index('--') + 1:]
src = Path(src).resolve()
F, S = 'SM_Trains_combo_T_Seat_frame_', 'SM_Trains_combo_T_Train_seat_clean_'
# (part: colour, normal, roughness, metal; or a plain colour, its roughness, its metal)
PARTS = {'bench': {'model_0': (F + 'BaseColor.100.png', F + 'Normal.1001.png', F + 'Roughness.100.png', F + 'Metallic.1001.png'), 'model_1': (S + 'BaseColor.1001.png', S + 'Normal.1001.png', 0.92, 0.0)},
         'bus': {'model_0': ((0.050, 0.055, 0.062), None, 0.5, 0.0), 'model_1': ('TextureSeats.png', None, 0.92, 0.0), 'model_2': ((0.30, 0.31, 0.32), None, 0.38, 0.8), 'model_3': ((0.30, 0.31, 0.32), None, 0.38, 0.8)}}[kind]
bpy.ops.wm.read_factory_settings(use_empty=True)
for name, (col, nrm, rough, metal) in PARTS.items():
    bpy.ops.wm.obj_import(filepath=str(src / f'{name}.obj'))
    o = bpy.context.selected_objects[0]
    m = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; b = T.nodes['Principled BSDF']
    def pic(file, data):
        im = bpy.data.images.load(str(src / file)); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        if im.size[0] > 2048: im.scale(2048, 2048)
        im.pack(); n = T.nodes.new('ShaderNodeTexImage'); n.image = im; return n.outputs[0]
    if isinstance(col, str): T.links.new(pic(col, False), b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*col, 1)
    if nrm: k = T.nodes.new('ShaderNodeNormalMap'); T.links.new(pic(nrm, True), k.inputs['Color']); T.links.new(k.outputs[0], b.inputs['Normal'])
    for v, slot in ((rough, 'Roughness'), (metal, 'Metallic')):
        if isinstance(v, str): T.links.new(pic(v, True), b.inputs[slot])
        else: b.inputs[slot].default_value = v
    if kind == 'bus' and name == 'model_1': o.data.flip_normals()      # (the cushion came inside out)
    o.data.materials.clear(); o.data.materials.append(m)
O = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.context.view_layer.update()
P = [o.matrix_world @ v.co for o in O for v in o.data.vertices]
k = 0.01 if kind == 'bench' else 1.0
lo, hi = (Vector([f(p[i] for p in P) for i in range(3)]) for f in (min, max))
# (the bench is 1.47 m wide as it came: two of them would leave no aisle in a car 2.74 m wide inside)
N = Matrix.Diagonal((1, 0.70 if kind == 'bench' else 1, 1, 1))
for o in O: o.matrix_world = N @ Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))) @ o.matrix_world
print('SIZE', kind, [round(v * k, 3) for v in hi - lo], 'triangles', sum(len(p.vertices) - 2 for o in O for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=str(Path(out).resolve()), export_format='GLB', export_image_format='AUTO', export_apply=True)
