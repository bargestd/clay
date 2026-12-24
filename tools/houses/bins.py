"""Kobina's waste bin models for the waste bins (src/render/wasteBins.ts), 14 Dec 2026, read from his drive as they are
(never written there):

  wheelie  wheelie_bin_game_asset.glb   BLENDERBROCPT on Sketchfab, CC BY 4.0: a 240 L wheelie bin (black, grey lid)
  drv      trash_bin_drv.glb            romullus on Sketchfab, CC BY-SA 4.0: a smaller wheelie bin (green, worn)
  prop     Prop_Trash_Bin.zip           an OBJ and its colour map, no licence in the file (asked of Kobina)
  skip     Dumpster Container - Game ready scan.zip   an OBJ scan with 4k colour, normal, roughness and occlusion maps,
                                        no licence in the file (asked); the "(1)" zip holds the same six files byte for byte

(credits in ATTRIBUTION.md). Their geometry in metres and turned to the props' way (three.js axes, y up; the front,
the side a bin shows the street, towards -Z; the foot on y = 0, the footprint centred on x = 0, z = 0). Each turned,
never mirrored: a front at Blender -y becomes (-x, z, y).

  wheelie  scaled to 1.07 m high (a 240 L bin: 580 x 740 x 1070 mm)
  drv      as the file has it (0.54 x 0.64 x 0.99 m: a 140 L bin)
  prop     cm to m (0.59 x 0.62 x 1.03 m)
  skip     cm to m, then 1.6 times (the scan is a 2.1 m roll-off box; Accra's communal skips, the chain-lift kind the
           assembly's skip trucks carry, are 3 to 4 m long, 8 to 12 m3: this one becomes 3.4 x 1.95 x 1.57 m, 10 m3),
           its long side turned to run along x (a skip stands with its long side to the street)

Out, in pipeline/cache/bins (the scratch the other bins tools read; git-ignores it):

  <name>_src.bin    "ACS1", u32 vertices, u32 triangles, float32 positions xyz, uvs (v down the image), u32 indices,
                    u32 layer a triangle: what the remesher reads (tools/houses/binremesh)
  <name>_geo.bin    "BNG1", u32 vertices, u32 indices, float32 positions xyz, normals xyz, uvs, u32 indices: the model
                    as it is, for the near level of the two whose triangles are few enough (prop, skip)
  dims.json         each model's size (m) in the props' frame

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/houses/bins.py -- <dir the OBJ zips were unzipped in>

The OBJ zips are unzipped by tools/houses/bintex.py's caller into <dir>/prop and <dir>/skip (see the worklog).
"""
import bpy, json, struct, sys
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC = Path(args[0]) if args else ROOT / 'pipeline/cache/bins/src'
OUT = ROOT / 'pipeline/cache/bins'
OUT.mkdir(parents=True, exist_ok=True)

# name, file, layer, fit ('height', m) or ('scale', k), turn a quarter (the skip's long side to x)
MODELS = [
    ('wheelie', '/Volumes/Arx 1T/wheelie_bin_game_asset.glb', 0, ('height', 1.07), False),
    ('drv', '/Volumes/Arx 1T/trash_bin_drv.glb', 1, ('scale', 1.0), False),
    ('prop', str(SRC / 'prop/model_0.obj'), 2, ('scale', 0.01), False),
    ('skip', str(SRC / 'skip/model_0.obj'), 3, ('scale', 0.016), True),
]


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if path.endswith('.glb'):
        bpy.ops.import_scene.gltf(filepath=path)
    else:
        # (both OBJs are z up, as Blender is: read as they are)
        bpy.ops.wm.obj_import(filepath=path, up_axis='Z', forward_axis='Y')
    bpy.context.view_layer.update()
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def gather(objs):
    """the triangles in Blender world space (modifiers applied): per corner position, normal, uv"""
    dg = bpy.context.evaluated_depsgraph_get()
    tris = []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        mw = o.matrix_world
        nm = mw.to_3x3().inverted().transposed()
        uvl = me.uv_layers.active.data
        cn = me.corner_normals if hasattr(me, 'corner_normals') else None
        for t in me.loop_triangles:
            corners = []
            for li, vi in zip(t.loops, t.vertices):
                n = cn[li].vector if cn is not None else me.loops[li].normal
                corners.append((mw @ me.vertices[vi].co, (nm @ Vector(n)).normalized(), tuple(uvl[li].uv)))
            tris.append(corners)
        ev.to_mesh_clear()
    return tris


dims = {}
for name, path, layer, (how, k), turn in MODELS:
    tris = gather(load(path))
    if turn:
        # (a quarter turn about z: Blender y (the scan's length) to x)
        tris = [[(Vector((p.y, -p.x, p.z)), Vector((n.y, -n.x, n.z)), u) for p, n, u in t] for t in tris]
    pts = [c[0] for t in tris for c in t]
    mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
    s = k / (mx.z - mn.z) if how == 'height' else k
    cx, cy = (mn.x + mx.x) / 2, (mn.y + mx.y) / 2

    # Blender (z up, front -y) to three (y up, front -Z): (-x, z, y), a half turn, never a mirror
    def place(p):
        return (-(p.x - cx) * s, (p.z - mn.z) * s, (p.y - cy) * s)

    def place_dir(d):
        v = Vector((-d.x, d.z, d.y))
        return tuple(v.normalized()) if v.length > 1e-9 else (0.0, 1.0, 0.0)

    key, pos, nrm, uv, idx = {}, [], [], [], []
    for t in tris:
        for p, n, u in t:
            P = place(p); N = place_dir(n)
            kk = (round(P[0], 5), round(P[1], 5), round(P[2], 5), round(N[0], 4), round(N[1], 4), round(N[2], 4), round(u[0], 6), round(1 - u[1], 6))
            if kk not in key:
                key[kk] = len(pos)
                pos.append(kk[0:3]); nrm.append(kk[3:6]); uv.append(kk[6:8])
            idx.append(key[kk])
    lo = [min(p[i] for p in pos) for i in range(3)]; hi = [max(p[i] for p in pos) for i in range(3)]
    ulo = [min(u[i] for u in uv) for i in range(2)]; uhi = [max(u[i] for u in uv) for i in range(2)]
    dims[name] = {'size': [hi[i] - lo[i] for i in range(3)], 'min': lo, 'max': hi, 'triangles': len(idx) // 3, 'vertices': len(pos), 'uv': [ulo, uhi]}
    print(f'{name}: {len(idx) // 3} triangles, {len(pos)} vertices, size {tuple(round(hi[i] - lo[i], 3) for i in range(3))}, '
          f'box {tuple(round(x, 3) for x in lo)}..{tuple(round(x, 3) for x in hi)}, uv {ulo}..{uhi}')
    with open(OUT / f'{name}_src.bin', 'wb') as f:
        f.write(b'ACS1' + struct.pack('<II', len(pos), len(idx) // 3))
        for p in pos: f.write(struct.pack('<3f', *p))
        for u in uv: f.write(struct.pack('<2f', *u))
        f.write(struct.pack(f'<{len(idx)}I', *idx))
        f.write(struct.pack(f'<{len(idx) // 3}I', *([layer] * (len(idx) // 3))))
    with open(OUT / f'{name}_geo.bin', 'wb') as f:
        f.write(b'BNG1' + struct.pack('<II', len(pos), len(idx)))
        for p in pos: f.write(struct.pack('<3f', *p))
        for n in nrm: f.write(struct.pack('<3f', *n))
        for u in uv: f.write(struct.pack('<2f', *u))
        f.write(struct.pack(f'<{len(idx)}I', *idx))
(OUT / 'dims.json').write_text(json.dumps(dims, indent=1))
print(json.dumps({k: [round(x, 3) for x in v['size']] for k, v in dims.items()}))
