"""The steps of tools/models/stepdown.mjs drawn beside the source: run twice by it, first by Blender (a picture a step and a
side, as large as the model is seen at its nearest on a screen 1600 wide), then by plain Python (the sheet, and how far each
step is from the source: `outline`, the share of the outline's pixels that moved, and `look`, how different what is inside it is,
0 to 100)."""
import json
import math
import struct
import sys
from pathlib import Path

VIEWS = {'front': (-1, 0.35, 0.75), 'side': (0.05, 0.12, 1), 'back': (1, 0.4, 0.7), 'top': (0.02, 1, 0.12), 'under': (-0.6, -0.7, 0.8), 'other': (0.4, 0.3, -1), 'end': (1, 0.1, 0.01)}
FOCAL = 800 / math.tan(math.radians(31))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
D, NAME, AT, STEPS = Path(argv[0]).resolve(), argv[1], float(argv[2]), argv[4:]
SIDES = [v for v in argv[3].split(',') if v] or ['front', 'side', 'back', 'top', 'under']
SHOTS = D / f'{NAME}_steps'

try:
    import bpy
except ImportError:
    bpy = None

if bpy:
    import numpy as np
    from mathutils import Vector
    SHOTS.mkdir(exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene

    def image(path, w, h, data):
        im = bpy.data.images.new(path.name, w, h, alpha=True, is_data=data)
        a = np.frombuffer(path.read_bytes(), np.uint8).reshape(h, w, 4)[::-1].astype(np.float32) / 255
        a = a.copy()
        a[..., 3] = 1
        im.pixels.foreach_set(a.ravel())
        im.pack()
        return im

    def material(name, col, nrm, orm):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        t = m.node_tree
        b = t.nodes['Principled BSDF']

        def tex(im):
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = im
            return n
        t.links.new(tex(col).outputs['Color'], b.inputs['Base Color'])
        s = t.nodes.new('ShaderNodeSeparateColor')
        t.links.new(tex(orm).outputs['Color'], s.inputs[0])
        t.links.new(s.outputs[1], b.inputs['Roughness'])
        t.links.new(s.outputs[2], b.inputs['Metallic'])
        q = t.nodes.new('ShaderNodeNormalMap')
        t.links.new(tex(nrm).outputs['Color'], q.inputs['Color'])
        t.links.new(q.outputs[0], b.inputs['Normal'])
        return m

    def mesh(name, p, uv, idx, mats, of, nrm=None):
        """ours (y up) to Blender's (z up)"""
        me = bpy.data.meshes.new(name)
        P = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
        me.from_pydata(P.tolist(), [], idx.reshape(-1, 3).tolist())
        l = me.uv_layers.new(name='uv')
        t = uv[idx].copy()
        t[:, 1] = 1 - t[:, 1]
        l.data.foreach_set('uv', t.astype(np.float32).ravel())
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', of.astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(of), bool))
        if nrm is not None:
            n = np.stack([nrm[:, 0], -nrm[:, 2], nrm[:, 1]], 1)
            me.normals_split_custom_set_from_vertices(n.tolist())
        me.update()
        o = bpy.data.objects.new(name, me)
        sc.collection.objects.link(o)
        return o

    about = json.loads((D / f'{NAME}_src.json').read_text())
    b = (D / f'{NAME}_src.bin').read_bytes()
    nv, nt = struct.unpack('<II', b[4:12])
    f = lambda at, n, d: np.frombuffer(b, d, n, at)
    p, uv = f(12, nv * 3, '<f4').reshape(-1, 3), f(12 + nv * 12, nv * 2, '<f4').reshape(-1, 2)
    idx, of = f(12 + nv * 20, nt * 3, '<u4').astype(np.int64), f(12 + nv * 20 + nt * 12, nt, '<u4')
    mats = [material(f'src{k}', *(image(D / f'{NAME}_{t}{k}.rgba', *m[t], t != 'albedo') for t in ('albedo', 'normal', 'orm'))) for k, m in enumerate(about['materials'])]
    # (the source by its own normals; without any, smooth but for edges sharper than 40 degrees, as his remesher takes it)
    own = D / f'{NAME}_nrm.bin'
    n = np.frombuffer(own.read_bytes(), '<f4').reshape(-1, 3) if own.exists() else None
    src = mesh('src', p, uv, idx, mats, of, n)
    if n is None:
        bpy.context.view_layer.objects.active = src
        src.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=1e-5)
        bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    all_ = {'src': src}
    for s in STEPS:
        b = (D / f'{NAME}_{s}.bin').read_bytes()
        nv, ni = struct.unpack('<II', b[4:12])
        q, n = np.frombuffer(b, '<f4', nv * 3, 12).reshape(-1, 3), np.frombuffer(b, '<f4', nv * 3, 12 + nv * 12).reshape(-1, 3)
        t, i = np.frombuffer(b, '<f4', nv * 2, 12 + nv * 24).reshape(-1, 2), np.frombuffer(b, '<u4', ni, 12 + nv * 32).astype(np.int64)
        px = int(math.sqrt((D / f'{NAME}_{s}_color.rgba').stat().st_size / 4))
        m = material(f'm{s}', *(image(D / f'{NAME}_{s}_{k}.rgba', px, px, k != 'color') for k in ('color', 'normal', 'orm')))
        all_[s] = mesh(s, q, t, i, [m], np.zeros(ni // 3), n)
    lo, hi = p.min(0), p.max(0)
    c, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2
    size = min(1600, max(48, int(math.ceil(2 * r * FOCAL / AT / 8) * 8)))
    sc.render.resolution_x = sc.render.resolution_y = size
    for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            sc.render.engine = e
            break
        except TypeError:
            pass
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.95, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 3.2, 0.01
    sun.rotation_euler = (math.radians(48), 0, math.radians(35))
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    dist = max(AT, r * 1.6)
    cam.data.angle = 2 * math.atan(r * 1.04 / dist)
    cam.data.clip_start, cam.data.clip_end = 0.05, 1000
    for v in SIDES:
        d = np.array(VIEWS[v], float)
        d /= np.linalg.norm(d)
        w3 = Vector((d[0], -d[2], d[1]))
        cam.location = Vector((c[0], -c[2], c[1])) + w3 * dist
        cam.rotation_euler = (-w3).to_track_quat('-Z', 'Y').to_euler()
        for tag, o in all_.items():
            for x in all_.values():
                x.hide_render = x is not o
            sc.render.filepath = str(SHOTS / f'{tag}_{v}.png')
            bpy.ops.render.render(write_still=True)
else:
    import numpy as np
    from PIL import Image, ImageDraw
    out = {}
    ref = {v: np.asarray(Image.open(SHOTS / f'src_{v}.png').convert('RGBA'), float) for v in SIDES}
    n = next(iter(ref.values())).shape[0]
    cell = min(n, 460)
    tri = {s: struct.unpack('<I', (D / f'{NAME}_{s}.bin').read_bytes()[8:12])[0] // 3 for s in STEPS}
    rows = ['src', *STEPS]
    sheet = Image.new('RGB', (cell * len(SIDES), (cell + 18) * len(rows)), (58, 62, 66))
    pen = ImageDraw.Draw(sheet)
    for y, tag in enumerate(rows):
        moved, look, edge, inside = 0, 0, 0, 0
        for x, v in enumerate(SIDES):
            im = Image.open(SHOTS / f'{tag}_{v}.png').convert('RGBA')
            a, b = np.asarray(im, float), ref[v]
            A, B = a[..., 3] > 127, b[..., 3] > 127
            moved += (A ^ B).sum()
            edge += (B[1:] ^ B[:-1]).sum() + (B[:, 1:] ^ B[:, :-1]).sum()
            both = A & B
            look += np.abs(a[..., :3] - b[..., :3]).mean(-1)[both].sum() / 255
            inside += both.sum()
            sheet.paste(im.resize((cell, cell), Image.LANCZOS) if cell < n else im, (x * cell, y * (cell + 18) + 18), (im.resize((cell, cell), Image.LANCZOS) if cell < n else im))
        label = f'{json.loads((D / f"{NAME}_src.json").read_text())["triangles"]} triangles, as it came' if tag == 'src' else f'{tri[tag]} triangles'
        if tag != 'src':
            out[tag] = {'outline': round(float(moved / max(edge, 1)), 2), 'look': round(float(100 * look / max(inside, 1)), 2)}
            label += f'   outline {out[tag]["outline"]} px   look {out[tag]["look"]}'
        pen.text((6, y * (cell + 18) + 3), label, (235, 235, 235))
    sheet.save(D / f'{NAME}_steps.jpg', quality=88)
    print(json.dumps(out))
