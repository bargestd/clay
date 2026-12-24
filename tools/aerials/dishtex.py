"""The satellite dishes' textures (src/render/aerials.ts), from Kobina's dish models' own (tools/aerials/dishes.py says
which) with the brand on them changed to the city's own: the white dish's old logo and the blue dish's DStv logo
painted out (filled from round them, the white dish given back its scratched grain) and Asstv put on in their place
(public/brand/asstv.png in blue on the white dish, asstv-white.png on the blue one: Kobina's art, 15 Dec 2026), upright
as one looks at the dish (dishes.json gives each dish front's texture frame). The mesh dish's pack has no pictures of its
own: it is painted black over the CC0 scan PaintedMetal006 (ambientCG), its green paint made black and only the cores of
its rust kept.

One texture array, a layer a part (dishes.py's L_* order):
  0 white dish   1 white LNB   2 white cable   3 white tape   4 white bracket (and every post)
  5 blue dish and LNB   6 blue bracket   7 blue cable   8 blue bolts (his material's flat 0.8 grey)   9 the mesh dish

  public/textures/dishes_albedo.ktx2   colour, 1024 px, ETC1S, sRGB
  public/textures/dishes_normal.ktx2   normals, 512 px, UASTC (flat where a part has none)
  public/textures/dishes_orm.ktx2      occlusion 1, roughness, metalness, 512 px, ETC1S
  pipeline/cache/aerials/{albedo,normal,orm}<k>.rgba   the layers raw, for the remesher (tools/aerials/dishmid.py)
  pipeline/cache/aerials/<map><k>.png                  the layers as pictures (to look at)

  uv run --no-project --with pillow --with numpy --with opencv-python-headless python tools/aerials/dishtex.py
"""
import io, json, struct, subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/textures'
DIR = ROOT / 'pipeline/cache/aerials'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
WHITE = Path('/Volumes/Arx 1T/dstv_dish.glb')
BLUE = Path('/Volumes/Arx 1T/dstv_dish (1).glb')
PAINT = ROOT / 'pipeline/cache/textures/ambientcg/PaintedMetal006/PaintedMetal006_1K-JPG'
S = 1024
FRAMES = json.loads((DIR / 'dishes.json').read_text())


def images(path):
    """the file's materials by name: {'base', 'mr', 'normal'} as RGBA arrays (or None), 'rough', 'metal' factors,
    'colour' its base colour factor"""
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

    out = {}
    for m in j['materials']:
        p = m.get('pbrMetallicRoughness', {})
        out[m['name']] = {'base': img(p.get('baseColorTexture', {}).get('index')), 'mr': img(p.get('metallicRoughnessTexture', {}).get('index')),
                          'normal': img(m.get('normalTexture', {}).get('index')), 'rough': p.get('roughnessFactor', 1.0),
                          'metal': p.get('metallicFactor', 1.0), 'colour': p.get('baseColorFactor', [1, 1, 1, 1])}
    return out


def dish_px(name):
    """the dish front's frame in pixels: centre, and pixels per metre to the viewer's right and up"""
    f = FRAMES[name]['frame']
    return np.array(f['uv']) * S, np.array(f['right']) * S, np.array(f['up']) * S


def local(name):
    """every pixel's place on the dish front (m: right, up from its middle), through the frame's inverse"""
    c, r, u = dish_px(name)
    M = np.linalg.inv(np.array([r, u]).T)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    d = np.stack([xx + 0.5 - c[0], yy + 0.5 - c[1]], -1)
    lr = d @ M.T
    return lr[..., 0], lr[..., 1]


def stamp(rgba, name, logo_path, width, up):
    """the logo onto the dish front, upright to one looking at it, `width` m wide, its middle `up` m above the dish's"""
    logo = np.array(Image.open(logo_path).convert('RGBA')).astype(np.float32) / 255
    h, w = logo.shape[:2]
    c, r, u = dish_px(name)
    k = width / w                                      # m a logo pixel
    # logo pixel (x right, y down) -> dish metres (x right, y up) -> texture pixels
    A = np.array([r * k, -u * k]).T                    # 2x2: d(px)/d(logo px)
    t = c + (-(w / 2) * k) * r + ((h / 2) * k + up) * u
    M = np.hstack([A, t[:, None]]).astype(np.float32)
    warped = cv2.warpAffine(logo, M, (S, S), flags=cv2.INTER_AREA if np.linalg.det(A) < 1 else cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    a = warped[..., 3:4]
    out = rgba.astype(np.float32) / 255
    # (premultiplied after the warp: the edge's colour comes from the logo, not the black round it)
    col = np.where(a > 1e-4, warped[..., :3] / np.maximum(a, 1e-4), 0)
    out[..., :3] = out[..., :3] * (1 - a) + col * a
    return (np.clip(out, 0, 1) * 255).astype(np.uint8)


def paint_out(rgba, mask, grain_from=None):
    """the masked pixels filled from round them; `grain_from`: the high-pass of the picture shifted by that many pixels
    put back over them (the scratches and speckle the fill smoothed away)"""
    bgr = np.ascontiguousarray(rgba[:, :, 2::-1])
    m = cv2.dilate(mask.astype(np.uint8) * 255, np.ones((5, 5), np.uint8))
    out = cv2.inpaint(bgr, m, 7, cv2.INPAINT_TELEA).astype(np.float32)
    if grain_from is not None:
        src = bgr.astype(np.float32)
        g = src - cv2.GaussianBlur(src, (0, 0), 3)
        g = np.roll(g, grain_from, (0, 1))
        out += g * (m[..., None] / 255.0)
    rgba = rgba.copy()
    rgba[:, :, :3] = np.clip(out, 0, 255).astype(np.uint8)[:, :, ::-1]
    return rgba


def white_dish(base):
    """the white dish: its old badge and lettering (dark, unsaturated, over the dish's middle and up: not its rust, not
    the bolt holes below the middle) painted out, Asstv in blue on"""
    lx, ly = local('white')
    R = FRAMES['white']['radius']
    f = base[..., :3].astype(np.float32)
    lum = f.mean(-1)
    sat = f.max(-1) - f.min(-1)
    region = (lx * lx + ly * ly < (0.85 * R) ** 2) & (ly > -0.035)
    mask = region & (lum < 150) & (sat < 40)
    base = paint_out(base, mask, (37, 211))
    return stamp(base, 'white', ROOT / 'public/brand/asstv.png', 0.34, 0.115)


def blue_dish(base):
    """the blue dish: the DStv logo and its line (lighter than the paint) painted out, Asstv in white on"""
    lx, ly = local('blue')
    R = FRAMES['blue']['radius']
    f = base[..., :3].astype(np.float32)
    inside = lx * lx + ly * ly < (0.93 * R) ** 2
    med = np.median(f[inside], 0)
    mask = inside & (np.abs(f - med).sum(-1) > 45)
    base = paint_out(base, mask, None)
    return stamp(base, 'blue', ROOT / 'public/brand/asstv-white.png', 0.44, 0.15)


def solid(rgb):
    a = np.zeros((S, S, 4), np.uint8); a[..., :3] = rgb; a[..., 3] = 255
    return a


def mesh_paint():
    """black paint over the scan's green, only the cores of its rust patches kept (an old dish, not a wreck)"""
    col = np.array(Image.open(f'{PAINT}_Color.jpg').convert('RGB').resize((S, S), Image.LANCZOS)).astype(np.float32)
    rust = ((col[..., 0] > col[..., 1] + 8)).astype(np.float32)
    core = cv2.GaussianBlur(rust, (0, 0), 6) > 0.72
    lum = col.mean(-1) / 255
    paint = (0.045 + 0.05 * lum)[..., None] * 255 * np.array([1.0, 1.0, 1.04])
    out = np.where(core[..., None], col * 0.8, paint)
    a = np.zeros((S, S, 4), np.uint8); a[..., :3] = np.clip(out, 0, 255); a[..., 3] = 255
    nrm = np.array(Image.open(f'{PAINT}_NormalGL.jpg').convert('RGB').resize((S, S), Image.LANCZOS))
    rough = np.array(Image.open(f'{PAINT}_Roughness.jpg').convert('L').resize((S, S), Image.LANCZOS)).astype(np.float32)
    metal = np.array(Image.open(f'{PAINT}_Metalness.jpg').convert('L').resize((S, S), Image.LANCZOS)).astype(np.float32)
    # (the paint flatter, the rust rough, neither metal: the scan's bare-metal spots are under the rust here)
    rough = np.where(core, np.maximum(rough, 215), 0.55 * 255 + 0.25 * (rough - 128))
    orm = np.zeros((S, S, 4), np.uint8); orm[..., 0] = 255; orm[..., 1] = np.clip(rough, 0, 255); orm[..., 2] = np.where(core, 0, np.clip(metal * 0.2, 0, 255)); orm[..., 3] = 255
    n4 = np.zeros((S, S, 4), np.uint8); n4[..., :3] = nrm; n4[..., 3] = 255
    return {'base': a, 'normal': n4, 'orm': orm}


def layer(m):
    """a material as base, normal, orm (occlusion 1, glTF's roughness green and metal blue, else its factors)"""
    flat = solid((128, 128, 255))
    orm = np.zeros((S, S, 4), np.uint8); orm[..., 0] = 255; orm[..., 3] = 255
    if m['mr'] is not None:
        orm[..., 1] = m['mr'][..., 1]; orm[..., 2] = m['mr'][..., 2]
    else:
        orm[..., 1] = round(255 * m['rough']); orm[..., 2] = round(255 * m['metal'])
    base = m['base'] if m['base'] is not None else solid([round(255 * (c ** (1 / 2.2))) for c in m['colour'][:3]])
    return {'base': base, 'normal': m['normal'] if m['normal'] is not None else flat, 'orm': orm}


w, b = images(WHITE), images(BLUE)
L = [layer(w['Dish_steel']), layer(w['Signal_Knob']), layer(w['Wire']), layer(w['Tape']), layer(w['Silver_Steel']),
     layer(b['DISH']), layer(b['HANDLE']), layer(b['CABLE']), layer(b['BOLTS']), mesh_paint()]
L[0]['base'] = white_dish(L[0]['base'])
L[5]['base'] = blue_dish(L[5]['base'])

files = {'albedo': [], 'normal': [], 'orm': []}
for k, m in enumerate(L):
    for name, key in (('albedo', 'base'), ('normal', 'normal'), ('orm', 'orm')):
        im = m[key]
        size = S if name == 'albedo' else S // 2
        pic = Image.fromarray(im if name == 'albedo' else np.ascontiguousarray(im[..., :3]))
        if size != S: pic = pic.resize((size, size), Image.LANCZOS)
        f = DIR / f'{name}{k}.png'
        pic.save(f)
        (DIR / f'{name}{k}.rgba').write_bytes(np.array(pic.convert('RGBA')).tobytes())
        files[name].append(str(f))
for name, fs in files.items():
    if name == 'normal':
        enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map']
    else:
        enc = ['-q', '255', '-comp_level', '2'] + (['-srgb'] if name == 'albedo' else ['-linear'])
    out = OUT / f'dishes_{name}.ktx2'
    subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *fs, '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
    print(f'{out.name}: {out.stat().st_size // 1024} KB')
