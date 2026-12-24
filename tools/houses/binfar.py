"""The waste bins' far level (src/render/wasteBins.ts): a box made in code, textured with pictures of each bin's
middle level (tools/houses/binremesh, its colour baked from Kobina's textures) taken straight at each side, so at a
distance it reads as his bin for 12 triangles, cut to its outline. As tools/houses/acfar.py does for the AC units,
with two changes: the pictures are emission renders (the texture's own values, no light: the game lights the box), and
the alpha carries both the outline and the paint mask (tools/houses/bintex.py): 0 outside the outline, 0.5 + 0.5 x
mask inside, so a far bin wears its own paint like the near one. The skip is shot with its refuse heaped in it
(tools/houses/binproc.py fill_mid). Out:

  pipeline/cache/bins/far_<model>_<side>_{c,m}.png   front, back, side, top: colour, paint mask
  pipeline/cache/bins/far.json                      each box (three's axes: min corner, size), as the pictures frame it

then tools/houses/binpack.py packs them. The drum's far form is a plain painted prism and the litter has none.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/houses/binfar.py
"""
import bpy, json, struct
from pathlib import Path

import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/bins'
PX = 128
MID = 256


def mesh_from(path, rgba=None, mask=False):
    b = path.read_bytes()
    nv, ni = struct.unpack('<II', b[4:12]); o = 12
    pos = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    o += nv * 12
    if b[:4] == b'ACM1':
        uv = np.frombuffer(b, np.float32, nv * 2, o).reshape(-1, 2); o += nv * 8
        idx = np.frombuffer(b, np.uint32, ni, o).reshape(-1, 3); col = None
    else:
        col = np.frombuffer(b, np.uint8, nv * 8, o).reshape(-1, 8); o += nv * 8
        idx = np.frombuffer(b, np.uint32, ni, o).reshape(-1, 3); uv = None
    me = bpy.data.meshes.new(path.stem)
    # (three (x, y up, z) to Blender (x, -z, y))
    me.from_pydata([(p[0], -p[2], p[1]) for p in pos], [], [tuple(int(i) for i in t) for t in idx])
    mat = bpy.data.materials.new(path.stem); mat.use_nodes = True
    nt = mat.node_tree; nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission'); outn = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(em.outputs[0], outn.inputs[0])
    if uv is not None:
        uvl = me.uv_layers.new()
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = me.loops[li].vertex_index
                uvl.data[li].uv = (uv[v][0], 1 - uv[v][1])
        t = np.frombuffer(rgba.read_bytes(), np.uint8).reshape(MID, MID, 4).astype(np.float32) / 255
        img = bpy.data.images.new(path.stem, MID, MID)
        px = np.ones((MID, MID, 4), np.float32)
        px[..., :3] = t[..., 3:4] if mask else t[..., :3]
        img.pixels = px[::-1].ravel()
        img.colorspace_settings.name = 'sRGB'
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; tn.interpolation = 'Closest' if mask else 'Linear'
        nt.links.new(tn.outputs['Color'], em.inputs['Color'])
    else:
        ca = me.color_attributes.new('c', 'BYTE_COLOR', 'POINT')
        for k in range(nv):
            c = (0.0, 0.0, 0.0) if mask else tuple(col[k, :3] / 255)
            ca.data[k].color_srgb = (*c, 1)
        an = nt.nodes.new('ShaderNodeVertexColor'); an.layer_name = 'c'
        nt.links.new(an.outputs['Color'], em.inputs['Color'])
    me.materials.append(mat)
    ob = bpy.data.objects.new(path.stem, me); bpy.context.scene.collection.objects.link(ob)
    return [Vector((p[0], -p[2], p[1])) for p in pos]


boxes = {}
for name in ('wheelie', 'drv', 'prop', 'skip'):
    shots = {}
    for mask in (False, True):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        pts = mesh_from(DIR / f'{name}_mid.bin', DIR / f'{name}_mid_color.rgba', mask)
        if name == 'skip':
            pts += mesh_from(DIR / 'fill_mid.bin', None, mask)
        sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.device = 'CPU'
        sc.render.film_transparent = True
        sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
        sc.render.image_settings.color_mode = 'RGBA'
        sc.world = bpy.data.worlds.new('w'); sc.world.color = (0, 0, 0)
        mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
        c = (mn + mx) / 2; d = mx - mn
        cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'
        co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
        far = d.length * 3
        # (the props' front is -Z in three, +y in Blender here: its pictures from outside each side)
        views = {
            'front': (Vector((0, 1, 0)), Vector((0, 0, 1)), d.x, d.z),
            'back': (Vector((0, -1, 0)), Vector((0, 0, 1)), d.x, d.z),
            'side': (Vector((1, 0, 0)), Vector((0, 0, 1)), d.y, d.z),
            'top': (Vector((0, 0, 1)), Vector((0, 1, 0)), d.x, d.y),
        }
        for side, (n, up, w, h) in views.items():
            co.location = c + n * far
            co.rotation_euler = Matrix((up.cross(n), up, n)).transposed().to_euler()
            cam.ortho_scale = max(w, h)
            sc.render.resolution_x = PX if w >= h else max(8, round(PX * w / h))
            sc.render.resolution_y = PX if h > w else max(8, round(PX * h / w))
            cam.clip_start = far * 0.1; cam.clip_end = far * 3
            f = DIR / f'far_{name}_{side}_{"m" if mask else "c"}.png'
            sc.render.filepath = str(f)
            bpy.ops.render.render(write_still=True)
    # (the box in three's axes: its min corner and size, what the pictures cover)
    boxes[name] = {'min': [mn.x, mn.z, -mx.y], 'size': [d.x, d.z, d.y]}
    print(f'FAR {name}: {d.x:.3f} x {d.y:.3f} x {d.z:.3f} m')
(DIR / 'far.json').write_text(json.dumps(boxes, indent=1))
