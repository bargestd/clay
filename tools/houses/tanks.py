"""Kobina's overhead water tanks (overhead_water_tank.glb, Pixel_Monster on Sketchfab, CC BY 4.0: ATTRIBUTION.md) for
the roof tanks (src/render/roofTanks.ts). The file holds two worn 1000 L tanks side by side, one black and one white,
the same geometry on two parts of one texture set (1024 px: colour, metal-roughness, normal). Out:

  public/textures/tanks.bin      the two tanks (black, white): each stood on y 0 about its axis, three.js axes (y up),
                                 metres, as in the file (1.14 m across, 1.23 m high)
  public/textures/tank_albedo.ktx2, tank_orm.ktx2, tank_normal.ktx2   his textures as they are, mipmapped

tanks.bin: "TNK1", u32 models; per model u32 vertices, u32 indices; then per model float32 position xyz, normal xyz,
uv (glTF's: v down the image) and u16 indices, each block padded to 4 bytes.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/houses/tanks.py -- [path/to/overhead_water_tank.glb]
"""
import bpy, bmesh, json, os, struct, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC = Path(args[0] if args else '/Volumes/Arx 1T/overhead_water_tank.glb')
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
OUT.mkdir(parents=True, exist_ok=True)

# ---- the geometry, from Blender's import (the file's nodes applied)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SRC))
o = [x for x in bpy.context.scene.objects if x.type == 'MESH'][0]
bpy.context.view_layer.objects.active = o
o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = o.data
me.calc_loop_triangles()
uvl = me.uv_layers.active.data
try:
    me.calc_normals_split()
except AttributeError:
    pass                                                      # (Blender 4.1+: corner normals always there)
cn = me.corner_normals if hasattr(me, 'corner_normals') else None


def tank(black: bool):
    """one tank's triangles (the black one east of x -5.5, the white west: seen in the game, 11 Dec), stood on y 0
    about its own axis, three.js axes"""
    tris = [t for t in me.loop_triangles if (sum(me.vertices[v].co.x for v in t.vertices) / 3 > -5.5) == black]
    vs = [me.vertices[v].co for t in tris for v in t.vertices]
    cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2
    cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2
    z0 = min(v.z for v in vs)
    key, pos, nrm, uv, idx = {}, [], [], [], []
    for t in tris:
        for li, vi in zip(t.loops, t.vertices):
            co = me.vertices[vi].co
            n = cn[li].vector if cn is not None else me.loops[li].normal
            u = uvl[li].uv
            # (Blender z up, -y ahead; three y up, -z ahead: x, z, -y; glTF's v runs down the image)
            p = (round(co.x - cx, 5), round(co.z - z0, 5), round(-(co.y - cy), 5))
            nn = (round(n.x, 4), round(n.z, 4), round(-n.y, 4))
            uu = (round(u.x, 6), round(1.0 - u.y, 6))
            k = p + nn + uu
            if k not in key:
                key[k] = len(pos)
                pos.append(p); nrm.append(nn); uv.append(uu)
            idx.append(key[k])
    # (three's winding: Blender's counter-clockwise faces stay so under x, z, -y, a rotation)
    return pos, nrm, uv, idx


models = [tank(True), tank(False)]
blob = bytearray(b'TNK1') + struct.pack('<I', len(models))
for pos, nrm, uv, idx in models:
    blob += struct.pack('<II', len(pos), len(idx))
pad = lambda: blob.extend(b'\0' * (-len(blob) % 4))
for pos, nrm, uv, idx in models:
    for i in range(len(pos)):
        blob += struct.pack('<8f', *pos[i], *nrm[i], *uv[i])
    blob += struct.pack(f'<{len(idx)}H', *idx)
    pad()
(OUT / 'tanks.bin').write_bytes(bytes(blob))
for i, (pos, nrm, uv, idx) in enumerate(models):
    xs = [p[0] for p in pos]; ys = [p[1] for p in pos]
    print(f'TANK {i}: {len(pos)} vertices, {len(idx) // 3} triangles, {max(xs) - min(xs):.3f} m across, {max(ys):.3f} m high')

# ---- his textures as they are, from the file's own bytes
data = SRC.read_bytes()
jl = struct.unpack_from('<I', data, 12)[0]
gj = json.loads(data[20:20 + jl])
bin0 = 20 + jl + 8
mat = gj['materials'][0]
pbr = mat['pbrMetallicRoughness']
tex = {'albedo': pbr['baseColorTexture']['index'], 'orm': pbr['metallicRoughnessTexture']['index'], 'normal': mat['normalTexture']['index']}
tmp = OUT / '_tank_src'
tmp.mkdir(exist_ok=True)
for name, ti in tex.items():
    img = gj['images'][gj['textures'][ti]['source']]
    bv = gj['bufferViews'][img['bufferView']]
    png = tmp / f'{name}.png'
    png.write_bytes(data[bin0 + bv.get('byteOffset', 0): bin0 + bv.get('byteOffset', 0) + bv['byteLength']])
    out = OUT / f'tank_{name}.ktx2'
    # (the colour and the metal-roughness ETC1S, a tenth of UASTC's size; the normal map UASTC with RDO and zstd: ETC1S
    # blocks break a normal map's directions)
    if name == 'normal':
        enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map']
    else:
        enc = ['-q', '255', '-comp_level', '2'] + (['-srgb'] if name == 'albedo' else ['-linear'])
    subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-file', str(png), '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
    print(f'TEX {name}: {out.stat().st_size // 1024} KB')
for f in tmp.iterdir():
    f.unlink()
tmp.rmdir()
print(f'BIN {(OUT / "tanks.bin").stat().st_size} bytes')
