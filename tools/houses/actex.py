"""The AC units' textures (src/render/acUnits.ts), from Kobina's two models' own (tools/houses/acunits.py says which):
one texture array of four layers (colour 1024 px: the grilles' wires are a few pixels; normals and roughness
512 px, at eye level 3 m off the unit covers about 400 px), the layer a vertex reads given by acunits.bin:

  0  home body   his split unit's body, its maker's logo painted out (the game shows no real brand: the patch is
                 filled from round it and given back the panel's grain)
  1  home fan    his fan blades (1024 x 512 in the file, stretched to the layer: UVs are relative)
  2  ind frame   his commercial unit's frame
  3  ind body    its body, fan guards and blades

  public/textures/acunits_albedo.ktx2   colour and the cut-out alpha (grilles, blades), ETC1S, sRGB
  public/textures/acunits_normal.ktx2   normals (flat where a part has none), UASTC with RDO and zstd
  public/textures/acunits_orm.ktx2      occlusion 1, roughness, metalness: his metal-roughness maps where he has
                                        them, else his materials' factors (roughness 0.80, not metal), ETC1S
  pipeline/cache/acunits/<map><layer>.png   the layers as pictures, for the remesher's bake (tools/houses/acremesh)

  uv run --no-project --with pillow --with numpy --with opencv-python-headless python tools/houses/actex.py
"""
import io, json, struct, subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
HOME = Path('/Volumes/Arx 1T/air_conditioner.glb')
IND = Path('/Volumes/Arx 1T/industrial_air_conditioner.glb')
S = 1024


def images(path):
    """the file's materials, each as {'base', 'mr', 'normal', 'rough', 'metal'}: images as RGBA arrays, or None"""
    b = path.read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    bin0 = 20 + n + 8

    def img(ti):
        if ti is None: return None
        im = j['images'][j['textures'][ti]['source']]
        bv = j['bufferViews'][im['bufferView']]
        o = bin0 + bv.get('byteOffset', 0)
        return np.array(Image.open(io.BytesIO(b[o:o + bv['byteLength']])).convert('RGBA').resize((S, S), Image.LANCZOS))

    out = []
    for m in j['materials']:
        p = m.get('pbrMetallicRoughness', {})
        out.append({'base': img(p.get('baseColorTexture', {}).get('index')), 'mr': img(p.get('metallicRoughnessTexture', {}).get('index')),
                    'normal': img(m.get('normalTexture', {}).get('index')), 'rough': p.get('roughnessFactor', 1.0), 'metal': p.get('metallicFactor', 1.0)})
    return out


def no_logo(rgba):
    """his split unit's maker's logo and name painted out of the body's top panel (1024 px: the badge and lettering at
    x 160..316, y 40..142), filled from round it and given back the panel's own grain from the plain strip above"""
    bgr = np.ascontiguousarray(rgba[:, :, 2::-1])
    m = np.zeros(bgr.shape[:2], np.uint8)
    m[40:142, 160:316] = 255
    out = cv2.inpaint(bgr, m, 9, cv2.INPAINT_TELEA).astype(np.float32)
    src = bgr[6:38, 20:150].astype(np.float32)
    g = src - cv2.GaussianBlur(src, (0, 0), 3)
    out[40:142, 160:316] += np.tile(g, (4, 2, 1))[:102, :156]
    rgba = rgba.copy()
    rgba[:, :, :3] = np.clip(out, 0, 255).astype(np.uint8)[:, :, ::-1]
    return rgba


home, ind = images(HOME), images(IND)
home[0]['base'] = no_logo(home[0]['base'])
layers = [home[0], home[1], ind[0], ind[1]]
flat = np.zeros((S, S, 4), np.uint8); flat[:] = (128, 128, 255, 255)

tmp = ROOT / 'pipeline/cache/acunits'
tmp.mkdir(parents=True, exist_ok=True)
if True:
    files = {'albedo': [], 'normal': [], 'orm': []}
    for k, L in enumerate(layers):
        orm = np.zeros((S, S, 4), np.uint8); orm[:, :, 3] = 255; orm[:, :, 0] = 255
        if L['mr'] is not None:
            # (glTF's metal-roughness: roughness in green, metalness in blue; his factors, absent, are 1)
            orm[:, :, 1] = L['mr'][:, :, 1]; orm[:, :, 2] = L['mr'][:, :, 2]
        else:
            orm[:, :, 1] = round(255 * L['rough']); orm[:, :, 2] = round(255 * L['metal'])
        for name, im in (('albedo', L['base']), ('normal', L['normal'] if L['normal'] is not None else flat), ('orm', orm)):
            f = tmp / f'{name}{k}.png'
            pic = Image.fromarray(im if name == 'albedo' else im[:, :, :3])
            (pic if name == 'albedo' else pic.resize((S // 2, S // 2), Image.LANCZOS)).save(f)
            files[name].append(str(f))
    for name, fs in files.items():
        if name == 'normal':
            enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map']
        else:
            enc = ['-q', '255', '-comp_level', '2'] + (['-srgb'] if name == 'albedo' else ['-linear'])
        out = OUT / f'acunits_{name}.ktx2'
        subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *fs, '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
        print(f'{out.name}: {out.stat().st_size // 1024} KB')
