"""The waste bins' source textures (src/render/wasteBins.ts), from Kobina's four models' own (tools/houses/bins.py
says which), as the remesher (tools/houses/binremesh) and the near level read them, a layer a model:

  0  wheelie   his 240 L bin's colour, metal-roughness and normals; "CAPE TOWN 1945" and a portrait sticker painted out
  1  drv       the 140 L bin's colour, occlusion-roughness-metal and normals; the US hauler's logo, name and phone
               number painted out (the game shows no real brand; the recycling arrows stay)
  2  prop      the OBJ bin's colour map (no other maps: roughness 0.7, flat normals)
  3  skip      the scan's colour, normal, roughness and occlusion maps, 4k brought down to 1k

The colour map's alpha is the paint mask: 1 where the bin wears its paint (its body and lid's plastic, the skip's steel
paint), 0 where it keeps its own colour (wheels, axles, rust, dirt, the yellow tag). Where the mask is on, the colour is
stored as a grey: the texel's brightness over its neighbourhood's (the grime, scratches and moulding the texture
carries, its hue taken out) as linear 0.214 for "as bright as round it". The shader paints it: colour =
paint * grey / 0.214, so every bin's colour is a uniform (the city's greens, blacks, greys and blues; the skips' blues,
greens and yellows) and no texture is made per colour. How the mask is found:

  wheelie  his bin is black plastic: everything but the wheels and axle (the model's loose parts lower than 0.25 m,
           drawn into the mask from their UVs)
  drv, prop  green plastic: the texels whose green stands over red and blue
  skip     blue paint: the texels whose blue stands over red (rust and bare steel keep theirs)

Out, in pipeline/cache/bins: albedo<k>.png (1024, RGBA), normal<k>.png and orm<k>.png (1024; occlusion, roughness,
metalness), and the same as raw RGBA (<map><k>.rgba) for the remesher.

  uv run --no-project --with pillow --with numpy --with opencv-python-headless python tools/houses/bintex.py <dir the OBJ zips were unzipped in>
"""
import io, json, struct, sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/bins'
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else DIR / 'src'
S = 1024
GREY = 0.214      # linear grey stored for "as bright as round it" (sRGB 128)


def glb_images(path):
    b = Path(path).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    bin0 = 20 + n + 8

    def img(ti):
        if ti is None: return None
        im = j['images'][j['textures'][ti]['source']]
        bv = j['bufferViews'][im['bufferView']]
        o = bin0 + bv.get('byteOffset', 0)
        return np.array(Image.open(io.BytesIO(b[o:o + bv['byteLength']])).convert('RGBA').resize((S, S), Image.LANCZOS))

    m = j['materials'][0]
    p = m.get('pbrMetallicRoughness', {})
    return {'base': img(p.get('baseColorTexture', {}).get('index')), 'mr': img(p.get('metallicRoughnessTexture', {}).get('index')),
            'normal': img(m.get('normalTexture', {}).get('index')), 'occ': img(m.get('occlusionTexture', {}).get('index'))}


def pic(path, mode='RGBA'):
    return np.array(Image.open(path).convert(mode).resize((S, S), Image.LANCZOS))


def paint_out(rgba, boxes, grain):
    """boxes (y0, y1, x0, x1) filled from round them and given back the surface's grain from `grain` (y0, y1, x0, x1),
    a plain patch of the same surface"""
    bgr = np.ascontiguousarray(rgba[:, :, 2::-1])
    m = np.zeros(bgr.shape[:2], np.uint8)
    for y0, y1, x0, x1 in boxes: m[y0:y1, x0:x1] = 255
    out = cv2.inpaint(bgr, m, 9, cv2.INPAINT_TELEA).astype(np.float32)
    gy0, gy1, gx0, gx1 = grain
    src = bgr[gy0:gy1, gx0:gx1].astype(np.float32)
    g = src - cv2.GaussianBlur(src, (0, 0), 3)
    for y0, y1, x0, x1 in boxes:
        h, w = y1 - y0, x1 - x0
        out[y0:y1, x0:x1] += np.tile(g, (h // g.shape[0] + 1, w // g.shape[1] + 1, 1))[:h, :w]
    rgba = rgba.copy()
    rgba[:, :, :3] = np.clip(out, 0, 255).astype(np.uint8)[:, :, ::-1]
    return rgba


def lin(c8):
    c = c8.astype(np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb8(l):
    l = np.clip(l, 0, 1)
    return np.round(255 * np.where(l <= 0.0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - 0.055)).astype(np.uint8)


def painted(rgba, mask):
    """the colour with the mask's texels made grey (brightness over the neighbourhood's), the mask in alpha"""
    L = lin(rgba[:, :, :3]) @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    m = mask.astype(np.float32)
    # (the neighbourhood's brightness from the masked texels only: a wheel or a rust patch does not darken the paint round it)
    num = cv2.GaussianBlur(L * m, (0, 0), 24)
    den = cv2.GaussianBlur(m, (0, 0), 24)
    # (over a floor of 0.015: a black bin's speckle is a small change of a small brightness, not a large ratio)
    ratio = np.clip((L + 0.015) / (num / np.maximum(den, 1e-4) + 0.015), 0.3, 2.5)
    g = (GREY * ratio)[:, :, None]
    out_l = lin(rgba[:, :, :3]) * (1 - m[:, :, None]) + g * m[:, :, None]
    out = np.zeros_like(rgba)
    out[:, :, :3] = srgb8(out_l)
    out[:, :, 3] = np.round(255 * m).astype(np.uint8)
    return out


def hue_mask(rgba, over, a, b):
    """how much the texel's `over` channel stands over the others' most (0..1 colour), smoothed from a to b"""
    c = rgba[:, :, :3].astype(np.float32) / 255
    k = {'g': 1, 'b': 2}[over]
    others = np.max(np.delete(c, k, axis=2), axis=2) if over == 'g' else c[:, :, 0]
    d = c[:, :, k] - others
    t = np.clip((d - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def islands_low(src_bin, below):
    """the triangles of the model's loose parts whose top is under `below` m (the wheels and axle), as UV triangles"""
    b = Path(src_bin).read_bytes()
    nv, nt = struct.unpack('<II', b[4:12])
    o = 12
    pos = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    uv = np.frombuffer(b, np.float32, nv * 2, o).reshape(-1, 2); o += nv * 8
    idx = np.frombuffer(b, np.uint32, nt * 3, o).reshape(-1, 3)
    # (vertices welded by position: a seam in the UVs is no break in the part)
    _, weld = np.unique(np.round(pos, 4), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    parent = np.arange(weld.max() + 1)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    for t in idx:
        a, c, d = find(weld[t[0]]), find(weld[t[1]]), find(weld[t[2]])
        parent[c] = a; parent[d] = a
    root = np.array([find(weld[t[0]]) for t in idx])
    top = {}
    for r, t in zip(root, idx):
        top[r] = max(top.get(r, 0.0), float(pos[t, 1].max()))
    low = [k for k in range(len(idx)) if top[root[k]] < below]
    print(f'  {len(set(root))} parts, {len({root[k] for k in low})} under {below} m ({len(low)} triangles)')
    return [uv[idx[k]] for k in low]


def flat(v):
    a = np.zeros((S, S, 4), np.uint8); a[:] = v; return a


layers = []
# 0 wheelie: black plastic all but its wheels
w = glb_images('/Volumes/Arx 1T/wheelie_bin_game_asset.glb')
base = paint_out(w['base'], [(240, 294, 465, 549), (294, 336, 6, 51)], (360, 420, 20, 90))
mask = np.ones((S, S), np.float32)
for t in islands_low(DIR / 'wheelie_src.bin', 0.25):
    cv2.fillPoly(mask, [np.round(t * S).astype(np.int32)], 0.0)
mask = cv2.erode(mask, np.ones((5, 5), np.uint8))
orm = flat((255, 0, 0, 255)); orm[:, :, 1] = w['mr'][:, :, 1]; orm[:, :, 2] = w['mr'][:, :, 2]
layers.append((painted(base, mask), w['normal'], orm))
# 1 drv: green plastic
d = glb_images('/Volumes/Arx 1T/trash_bin_drv.glb')
base = paint_out(d['base'], [(520, 656, 74, 156)], (700, 760, 180, 300))
orm = flat((255, 0, 0, 255)); orm[:, :, 0] = d['occ'][:, :, 0]; orm[:, :, 1] = d['mr'][:, :, 1]; orm[:, :, 2] = d['mr'][:, :, 2]
layers.append((painted(base, hue_mask(base, 'g', 0.015, 0.07)), d['normal'], orm))
# 2 prop: green plastic, its colour map only
base = pic(SRC / 'prop/prop_trash_bin_diffuse.png')
layers.append((painted(base, hue_mask(base, 'g', 0.015, 0.07)), flat((128, 128, 255, 255)), flat((255, round(0.7 * 255), 0, 255))))
# 3 skip: blue paint
base = pic(SRC / 'skip/dumpster2.png')
orm = flat((255, 0, 0, 255)); orm[:, :, 0] = pic(SRC / 'skip/dumpster2_ao.png', 'L'); orm[:, :, 1] = pic(SRC / 'skip/dumpster2_r.png', 'L')
layers.append((painted(base, hue_mask(base, 'b', 0.04, 0.14)), pic(SRC / 'skip/dumpster2_nm.png'), orm))

for k, (alb, nrm, orm) in enumerate(layers):
    for name, im in (('albedo', alb), ('normal', nrm), ('orm', orm)):
        a = np.ascontiguousarray(im if name == 'albedo' else np.dstack([im[:, :, :3], np.full((S, S), 255, np.uint8)]))
        Image.fromarray(a if name == 'albedo' else a[:, :, :3]).save(DIR / f'{name}{k}.png')
        (DIR / f'{name}{k}.rgba').write_bytes(a.tobytes())
    print(f'layer {k}: paint mask covers {alb[:, :, 3].mean() / 255:.2f} of the map')
