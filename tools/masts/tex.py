"""The telecom masts' textures and files for the game (src/render/masts.ts), after tools/masts/mastmesh has written
pipeline/cache/masts. Out, into public/textures:

  mast_normal.ktx2  512 px, seven layers: 0 chipped paint (his metal3), 1 galvanised (alum2), 2 plastic, 3 concrete, 4
                    radome cloth, 5 a cabinet's door, 6 its louvres (both drawn here: his collection has no such map).
                    Normal x, y; roughness; then for 0 to 4 what the scan does to the surface's own colour (its
                    brightness, linear, 0.5 = leaves it as it is, so one layer serves every paint and a sample is one
                    fetch), for 5 and 6 the height (the relief, for the parallax)
  mast_detail.ktx2  512 px, the cabinets' two faces: their colour the same way (the warning signs are his Decals)
  mastcard.ktx2, mastcard_n.ktx2   the far pictures, 512 x 256 a mast, eight sides of 64: colour and cover; normal x, y
                    and how much of it is the mast's own steel
  masts.bin, mastnear_<name>.bin   the meshes, as mastmesh wrote them

  uv run --no-project --with pillow --with numpy python tools/masts/tex.py "<collection>"
"""
import json, shutil, struct, subprocess, sys
from pathlib import Path

import numpy as np
from PIL import Image

SRC = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/masts'
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
TMP = DIR / 'tmp'; TMP.mkdir(exist_ok=True)
S = 512
LAYERS = [('Rooftops_metal3', 'Rooftops_metal1'), ('Rooftops_alum2', 'Rooftops_alum2'), ('Rooftops_Plastic', 'Rooftops_Plastic'),
          ('Rooftops_Concrete', 'Rooftops_Concrete'), ('Antenna_Cloth3', 'Antenna_Cloth3')]


def img(name):
    return np.asarray(Image.open(SRC / f'{name}.png').convert('RGB').resize((S, S), Image.BOX), np.float32) / 255


def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


det, nrm = [], []
for col, rest in LAYERS:
    c = lin(img(f'{col}_BaseColor'))
    det.append(np.clip(c / c.mean((0, 1)) * 0.5, 0, 1))
    n = img(f'{rest}_Normal'); r = img(f'{rest}_Roughness')[..., :1]
    nrm.append(np.concatenate([n[..., :2], r, (det[-1] @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]], -1))

# ---------------------------------------------------------------- the cabinets' faces
y, x = np.mgrid[0:S, 0:S] / S + 0.5 / S
decals = Image.open(SRC / 'Rooftops_Decals_BaseColor.png').convert('RGB')


def box(x0, y0, x1, y1, soft=0.004):
    """1 inside a rectangle (u right, v down), its edge `soft` wide"""
    d = np.minimum(np.minimum(x - x0, x1 - x), np.minimum(y - y0, y1 - y))
    return np.clip(d / soft + 0.5, 0, 1)


def louvres(h, x0, y0, x1, y1, n):
    """slats leaning out and down: each rises from its top to its lip, then falls in under the next"""
    t = np.clip((y - y0) / (y1 - y0), 0, 0.9999) * n
    f = t - np.floor(t)
    s = np.where(f < 0.72, 0.15 + 0.85 * f / 0.72, np.clip(1 - (f - 0.72) / 0.06, 0, 1))
    m = box(x0, y0, x1, y1)
    return h * (1 - m) + s * m, m * np.where(f > 0.75, 0.28, 1.0) + (1 - m)


def face(door):
    h = np.full((S, S), 0.62, np.float32)
    ao = np.ones((S, S), np.float32)
    if door:
        # the door: a seam round it, a vent high and one low, a handle, two hinges
        seam = box(0.06, 0.035, 0.94, 0.965) - box(0.075, 0.042, 0.925, 0.958)
        h = h * (1 - seam) + 0.1 * seam; ao *= 1 - 0.75 * seam
        for a, b, n in ((0.09, 0.23, 7), (0.78, 0.92, 7)):
            h, k = louvres(h, 0.16, a, 0.84, b, n); ao *= k
        hd = box(0.83, 0.45, 0.87, 0.56, 0.008); h = np.maximum(h, 0.62 + 0.38 * hd); ao *= 1 - 0.55 * np.clip(box(0.815, 0.44, 0.885, 0.575, 0.02) - hd, 0, 1) - 0.35 * hd
        for v in (0.14, 0.5, 0.86): g = box(0.045, v - 0.03, 0.075, v + 0.03); h = np.maximum(h, 0.62 + 0.3 * g)
    else:
        # two bays of louvres in a frame
        for a, b in ((0.05, 0.485), (0.515, 0.95)):
            h, k = louvres(h, a, 0.08, b, 0.9, 16); ao *= k
    c = np.repeat((0.5 * ao)[..., None], 3, -1) * (det[0] / 0.5)
    if door:
        # (his signs: high voltage, and the keep-out plate. A colour over the cabinet's own grey, so it reads right on it)
        grey = lin(np.array([176, 178, 174], np.float32) / 255)
        for (l, t, r, b), (u, v, w, ht) in (((1390, 252, 1560, 412), (0.36, 0.3, 0.28, 0.11)), ((1574, 264, 1700, 346), (0.36, 0.43, 0.28, 0.072))):
            W, H = int(w * S), int(ht * S)
            p = lin(np.asarray(decals.crop((l, t, r, b)).resize((W, H), Image.LANCZOS), np.float32) / 255)
            X, Y = int(u * S), int(v * S)
            m = np.ones((H, W, 1), np.float32)
            if r == 1560:   # (the triangle: its corners are the sheet's black)
                q = np.abs(np.linspace(-1, 1, W))[None, :] <= np.linspace(0.06, 1.0, H)[:, None]
                m = q[..., None].astype(np.float32)
            c[Y:Y + H, X:X + W] = c[Y:Y + H, X:X + W] * (1 - m) + np.clip(p / grey * 0.5, 0, 1) * m
    # (normals of the relief, 2.5 cm deep over a face about 1 m)
    d = 0.025 * S
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * d; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * d
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    det.append(np.clip(c, 0, 1))
    nrm.append(np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, 0.42 + 0.25 * (1 - ao), h], -1))


face(True); face(False)


def save(a, name):
    p = TMP / f'{name}.png'
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA' if a.shape[-1] == 4 else 'RGB').save(p)
    return p


def encode(out, files, enc):
    o = OUT / out
    subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *map(str, files), '-output_file', str(o)], check=True, stdout=subprocess.DEVNULL)
    print(f'{out}: {o.stat().st_size // 1024} KB')


ETC = ['-q', '255', '-comp_level', '2']
UAS = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.5', '-ktx2_zstandard_level', '18', '-linear']
encode('mast_detail.ktx2', [save(a, f'det{k}') for k, a in enumerate(det) if k > 4], [*ETC, '-linear'])
encode('mast_normal.ktx2', [save(a, f'nrm{k}') for k, a in enumerate(nrm)], UAS)

# ---------------------------------------------------------------- the far pictures
b = (DIR / 'masts.bin').read_bytes()
js = json.loads(b[8:8 + struct.unpack('<I', b[4:8])[0]])
w, h, nv = js['card']
raw = np.fromfile(DIR / 'mastcards.raw', np.float32).reshape(len(js['masts']), nv, h, w, 8)
cc, cn = [], []
for k, m in enumerate(raw):
    q = np.concatenate(list(m), 1)                        # (the eight sides in a row)
    cc.append(save(np.concatenate([srgb(q[..., :3]), q[..., 3:4]], -1), f'card{k}'))
    n = q[..., 4:7] / np.maximum(np.linalg.norm(q[..., 4:7], axis=-1, keepdims=True), 1e-6)
    cn.append(save(np.concatenate([n[..., :2] * 0.5 + 0.5, q[..., 7:8], np.ones_like(q[..., :1])], -1), f'cardn{k}'))
encode('mastcard.ktx2', cc, [*UAS[:-1], '-srgb'])
encode('mastcard_n.ktx2', cn, UAS)
for f in [DIR / 'masts.bin', *DIR.glob('mastnear_*.bin')]:
    shutil.copy(f, OUT / f.name)
