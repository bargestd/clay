"""Pictures of the built pieces (pipeline/cache/ads/pieces/*.bin, tools/ads/stands.py) for checking: each from the
front, the back, a side and above, coloured by what each part is (the advert face magenta, glass cyan, his texture
grey, own colours as they are) and, in a second row, by how it stretches (red across, green up, yellow both, blue
neither). Run in Blender:

  Blender -b --factory-startup -P tools/ads/pieceshots.py -- <out dir> [piece names...]
"""
import json, struct, sys
from pathlib import Path
import bpy, mathutils

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/ads/pieces'
args = sys.argv[sys.argv.index('--') + 1:]
out = Path(args[0]); out.mkdir(parents=True, exist_ok=True)
names = args[1:] or sorted(p.stem for p in DIR.glob('*.bin'))


def read(name):
    b = (DIR / f'{name}.bin').read_bytes(); assert b[:4] == b'ADP1'
    nv, ni, nj = struct.unpack('<III', b[4:16]); o = 16
    meta = json.loads(b[o:o + nj]); o += nj
    vs = [struct.unpack('<10f8B', b[o + k * 48:o + k * 48 + 48]) for k in range(nv)]; o += nv * 48
    idx = struct.unpack(f'<{ni}I', b[o:o + ni * 4])
    return meta, vs, idx


def mesh(name, vs, idx, colour):
    me = bpy.data.meshes.new(name)
    # (game frame y up, -z the front: Blender z up, the front to -y)
    me.from_pydata([(v[0], v[2], v[1]) for v in vs], [], [tuple(idx[i:i + 3]) for i in range(0, len(idx), 3)])
    col = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    for k, v in enumerate(vs):
        col.data[k].color = colour(v)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def by_kind(v):
    kind = v[11]
    if kind == 2: return (1, 0, 1, 1)
    if kind == 3: return (0, 1, 1, 1)
    if kind == 1: return (v[14] / 255, v[15] / 255, v[16] / 255, 1)
    return (0.5, 0.5, 0.5, 1)


def by_flag(v):
    f = v[12] & 3
    return [(0.2, 0.3, 1, 1), (1, 0.1, 0.1, 1), (0.1, 1, 0.1, 1), (1, 1, 0.1, 1)][f]


for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    meta, vs, idx = read(name)
    a = mesh('a', vs, idx, by_kind)
    lo = mathutils.Vector([min(v[0] for v in vs), min(v[2] for v in vs), min(v[1] for v in vs)])
    hi = mathutils.Vector([max(v[0] for v in vs), max(v[2] for v in vs), max(v[1] for v in vs)])
    b = mesh('b', vs, idx, by_flag)
    b.location.x = (hi.x - lo.x) * 1.3
    scn = bpy.context.scene
    scn.render.engine = 'BLENDER_WORKBENCH'
    scn.display.shading.light = 'STUDIO'; scn.display.shading.color_type = 'VERTEX'
    scn.render.resolution_x = 1400; scn.render.resolution_y = 560
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam
    cam.data.type = 'ORTHO'
    size = max(hi - lo)
    cam.data.ortho_scale = size * 2.6; cam.data.clip_end = size * 40
    cen = (lo + hi) / 2; cen.x += (hi.x - lo.x) * 0.65
    for view, d in {'front': (0, -1, 0.15), 'back': (0, 1, 0.15), 'side': (1, 0, 0.1), 'top': (0.001, -0.3, 1)}.items():
        d = mathutils.Vector(d).normalized()
        cam.location = cen + d * size * 8
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        scn.render.filepath = str(out / f'{name}_{view}.png')
        bpy.ops.render.render(write_still=True)
    print('SHOT', name, len(idx) // 3, meta.get('w'), meta.get('h'))
