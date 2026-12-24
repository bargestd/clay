"""The waste bins' files for the game (src/render/wasteBins.ts), from what the other bins tools left in
pipeline/cache/bins (bins.py, bintex.py, binremesh, binproc.py, binfar.py; the worklog says the order). Out:

  public/textures/bins.bin   "BIN1", u32 meshes (15), then per mesh u32 vertices, u32 indices; then
                             per mesh its vertices, 40 bytes each: float32 position xyz, normal xyz, uv (v down the
                             image), u8 layer, u8 kind (0 textured, 1 painted, 2 its own colour), u8 occlusion, u8 gloss,
                             u8 r, g, b, 1 byte padding; then u16 indices (padded to 4 bytes)
                             meshes: near 0 wheelie, 1 skip, 2 drum (empty: the near rubbish is refuse.bin's, refuse.py),
                             3 unused, 4 the wheelie overfull, its lid up (wheelieopen.py); middle 5 to 9 the same with their rubbish, 8 the
                             heap; far 10 to 14: the textured ones as boxes reading binfar_albedo's quarters
                             (binfar.py's framing), the drum and heap eight-sided (binproc.py). One plastic bin, the
                             wheelie (Kobina, 15 Dec 2026: "use one, that we can instance only one mesh but then add a
                             different color for each one we place"): the small wheelie (drv) and the plastic bin (prop)
                             are no longer packed
  public/textures/bins_{albedo,normal,orm}.ktx2     near, 1024 px colour, 512 px the others, a layer a model (wheelie: the remesher's bake of
                             his textures on its near mesh; skip: his own textures on his own UVs)
  public/textures/binmid_{albedo,normal,orm}.ktx2   middle, 256 px, the remesher's bakes
  public/textures/binfar_albedo.ktx2                far, 256 px a layer: front top left, back top right, side bottom
                             left, top bottom right (128 px quarters); alpha 0 outside the outline, 0.5 + 0.5 paint mask in

  uv run --no-project --with pillow --with numpy python tools/houses/binpack.py [--geo]
  (--geo: bins.bin only, after refuse.py; no pictures encoded)
"""
import json, struct, subprocess, sys
from pathlib import Path

import numpy as np
from PIL import Image

from wheelieopen import ANGLE, HINGE_Y, HINGE_Z, opened

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/bins'
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
MODELS = ['wheelie', 'skip']
# (each one's number in bins.py's own files, albedo<k>.png and the rest: it numbered all four of his models)
SRC = {'wheelie': 0, 'skip': 3}


def acm(path, layer):
    """the remesher's mesh (ACM1): textured, its layer"""
    b = path.read_bytes(); assert b[:4] == b'ACM1'
    nv, ni = struct.unpack('<II', b[4:12]); o = 12
    pos = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    nrm = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    uv = np.frombuffer(b, np.float32, nv * 2, o).reshape(-1, 2); o += nv * 8
    idx = np.frombuffer(b, np.uint32, ni, o)
    at = np.zeros((nv, 8), np.uint8); at[:, 0] = layer; at[:, 2] = 255; at[:, 3] = 0
    return pos, nrm, uv, at, idx


def bng(path, layer):
    """his model as it is (BNG1, tools/houses/bins.py)"""
    b = path.read_bytes(); assert b[:4] == b'BNG1'
    nv, ni = struct.unpack('<II', b[4:12]); o = 12
    pos = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    nrm = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    uv = np.frombuffer(b, np.float32, nv * 2, o).reshape(-1, 2); o += nv * 8
    idx = np.frombuffer(b, np.uint32, ni, o)
    at = np.zeros((nv, 8), np.uint8); at[:, 0] = layer; at[:, 2] = 255
    return pos, nrm, uv, at, idx


def bnp(path, layer=0):
    """made in code (BNP1, tools/houses/binproc.py): painted or its own colour"""
    b = path.read_bytes(); assert b[:4] == b'BNP1'
    nv, ni = struct.unpack('<II', b[4:12]); o = 12
    pos = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    nrm = np.frombuffer(b, np.float32, nv * 3, o).reshape(-1, 3); o += nv * 12
    c = np.frombuffer(b, np.uint8, nv * 8, o).reshape(-1, 8); o += nv * 8
    idx = np.frombuffer(b, np.uint32, ni, o)
    at = np.zeros((nv, 8), np.uint8)
    at[:, 0] = layer; at[:, 1] = c[:, 3]; at[:, 2] = c[:, 5]; at[:, 3] = c[:, 4]; at[:, 4:7] = c[:, :3]
    return pos, nrm, np.zeros((nv, 2), np.float32), at, idx


def join(*ms):
    out = [np.concatenate([m[k] for m in ms]) for k in range(4)]
    idx, o = [], 0
    for m in ms:
        idx.append(m[4] + o); o += len(m[0])
    return (*out, np.concatenate(idx))


# (five models a level: the wheelie shut, the skip, the drum, the heap, the wheelie overfull with its lid up)
meshes = [
    acm(DIR / 'wheelie_near.bin', 0), bng(DIR / 'skip_geo.bin', 1), bnp(DIR / 'drum_near.bin'),
    # (the near rubbish is refuse.bin's, tools/houses/refuse.py: the page never draws this slot's)
    bnp(DIR / 'heap_mid.bin'), opened(acm(DIR / 'wheelie_near.bin', 0)),
    acm(DIR / 'wheelie_mid.bin', 0), join(acm(DIR / 'skip_mid.bin', 1), bnp(DIR / 'fill_mid.bin', 1)), join(bnp(DIR / 'drum_mid.bin'), bnp(DIR / 'drumfill_mid.bin')),
    bnp(DIR / 'heap_mid.bin'), join(opened(acm(DIR / 'wheelie_mid.bin', 0)), bnp(DIR / 'binfill_mid.bin')),
]
far = json.loads((DIR / 'far.json').read_text())


def farbox(m, layer):
    """the far box of a model (binfar.py's framing): five faces (none under), each reading its quarter of the layer
    as binfar.py shot it: front (from -Z, the picture's right three's -x), back (from +Z), side (from +x, its right -z;
    the -x side the same picture), top (its right +x, its top the front)"""
    (x0, y0, z0), (w, h, d) = far[m]['min'], far[m]['size']
    x1, y1, z1 = x0 + w, y0 + h, z0 + d
    pos, nrm, uv = [], [], []
    def face(c, n, q):
        t = [((q[0] + u) * 0.5, (q[1] + v) * 0.5) for u, v in ((0, 1), (1, 1), (1, 0), (0, 0))]
        for i in (0, 1, 2, 0, 2, 3):
            pos.append(c[i]); nrm.append(n); uv.append(t[i])
    # (corners: bottom left, bottom right, top right, top left as the picture is seen)
    face([(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)], (0, 0, -1), (0, 0))
    face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1), (1, 0))
    face([(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], (1, 0, 0), (0, 1))
    face([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0), (0, 1))
    face([(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], (0, 1, 0), (1, 1))
    n = len(pos)
    at = np.zeros((n, 8), np.uint8); at[:, 0] = layer; at[:, 2] = 255
    return np.array(pos, np.float32), np.array(nrm, np.float32), np.array(uv, np.float32), at, np.arange(n, dtype=np.uint32)



def farfull():
    """the overfull wheelie from far: its box with no lid on, the lid a leaf at its angle (the top's picture), what is
    under it a dark hump"""
    pos, nrm, uv, at, _ = farbox('wheelie', 0)
    top = nrm[:, 1] > 0.5; lp, lu = pos[top].copy(), uv[top]; c, s = np.cos(ANGLE), np.sin(ANGLE)
    y, z = lp[:, 1] - HINGE_Y, lp[:, 2] - HINGE_Z; lp[:, 1], lp[:, 2] = c * y - s * z + HINGE_Y, s * y + c * z + HINGE_Z
    ln = np.tile(np.array([0, c, s], np.float32), (len(lp), 1))
    b = [(-0.27, 1.0, -0.32), (0.27, 1.0, -0.32), (0.27, 1.0, 0.25), (-0.27, 1.0, 0.25)]; t = [(-0.17, 1.27, -0.2), (0.17, 1.27, -0.2), (0.17, 1.2, 0.1), (-0.17, 1.2, 0.1)]
    hp, hn = [], []
    for q in ((b[1], b[0], t[0], t[1]), (b[2], b[1], t[1], t[2]), (b[0], b[3], t[3], t[0]), (t[1], t[0], t[3], t[2])):
        q = np.array(q, np.float32); n = np.cross(q[1] - q[0], q[2] - q[0]); n /= np.linalg.norm(n); n *= np.sign(n @ (q.mean(0) - [0, 1.0, -0.03])) or 1
        for i in (0, 1, 2, 0, 2, 3): hp.append(q[i]); hn.append(n)
    ha = np.zeros((len(hp), 8), np.uint8); ha[:, 1] = 2; ha[:, 2] = 200; ha[:, 3] = 90; ha[:, 4:7] = (64, 64, 68)
    side = ~top
    P = np.concatenate([pos[side], lp, np.array(hp, np.float32)]); N = np.concatenate([nrm[side], ln, np.array(hn, np.float32)])
    return P, N, np.concatenate([uv[side], lu, np.zeros((len(hp), 2), np.float32)]), np.concatenate([at[side], at[top], ha]), np.arange(len(P), dtype=np.uint32)


meshes += [farbox(m, k) for k, m in enumerate(MODELS)] + [bnp(DIR / 'drum_far.bin'), bnp(DIR / 'heap_far.bin'), farfull()]
head, body = bytearray(b'BIN1' + struct.pack('<I', len(meshes))), bytearray()
for pos, nrm, uv, at, idx in meshes:
    assert len(pos) < 65536
    head += struct.pack('<II', len(pos), len(idx))
    v = np.zeros(len(pos), np.dtype([('p', '<f4', 3), ('n', '<f4', 3), ('t', '<f4', 2), ('a', 'u1', 8)]))
    v['p'] = pos; v['n'] = nrm; v['t'] = uv; v['a'] = at
    body += v.tobytes() + idx.astype(np.uint16).tobytes()
    while len(body) % 4: body += b'\0'
(OUT / 'bins.bin').write_bytes(bytes(head + body))
print(f"bins.bin: {(OUT / 'bins.bin').stat().st_size // 1024} KB; triangles " + ', '.join(str(len(m[4]) // 3) for m in meshes))

if '--geo' in sys.argv: sys.exit()      # (the meshes only: the pictures as they are)


def rgba(path, size):
    return np.frombuffer(path.read_bytes(), np.uint8).reshape(size, size, 4)


def encode(name, files, kind):
    enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map'] if kind == 'normal' \
        else ['-q', '255', '-comp_level', '2'] + (['-srgb'] if kind == 'albedo' else ['-linear'])
    out = OUT / name
    subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *map(str, files), '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
    print(f'{name}: {out.stat().st_size // 1024} KB')


# near: the bakes for the two the remesher lightened, his own maps for the other two
files = {'albedo': [], 'normal': [], 'orm': []}
for k, m in enumerate(MODELS):
    for kind, src in (('albedo', 'color'), ('normal', 'normal'), ('orm', 'orm')):
        f = DIR / f'near_{kind}{k}.png'
        # (colour 1024 px; normals and roughness 512, as the AC units': at 3 m a bin covers ~400 px)
        if m == 'wheelie':
            a = rgba(DIR / f'{m}_near_{src}.rgba', 1024)
            im = Image.fromarray(a if kind == 'albedo' else a[:, :, :3].copy())
        else:
            im = Image.open(DIR / f'{kind}{SRC[m]}.png')
        (im if kind == 'albedo' else im.resize((512, 512), Image.LANCZOS)).save(f)
        files[kind].append(f)
for kind, fs in files.items():
    encode(f'bins_{kind}.ktx2', fs, kind)
files = {'albedo': [], 'normal': [], 'orm': []}
for k, m in enumerate(MODELS):
    for kind, src in (('albedo', 'color'), ('normal', 'normal'), ('orm', 'orm')):
        a = rgba(DIR / f'{m}_mid_{src}.rgba', 256)
        f = DIR / f'mid_{kind}{k}.png'
        Image.fromarray(a if kind == 'albedo' else a[:, :, :3].copy()).save(f)
        files[kind].append(f)
for kind, fs in files.items():
    encode(f'binmid_{kind}.ktx2', fs, kind)
# far: the four pictures a model into its layer's quarters, the outline and the paint mask in alpha
Q = 128
fs = []
for m in MODELS:
    L = np.zeros((2 * Q, 2 * Q, 4), np.uint8)
    for side, (x, y) in {'front': (0, 0), 'back': (Q, 0), 'side': (0, Q), 'top': (Q, Q)}.items():
        c = np.array(Image.open(DIR / f'far_{m}_{side}_c.png').convert('RGBA').resize((Q, Q), Image.LANCZOS)).astype(np.float32)
        k = np.array(Image.open(DIR / f'far_{m}_{side}_m.png').convert('RGBA').resize((Q, Q), Image.LANCZOS)).astype(np.float32)
        cov = c[:, :, 3] / 255
        # (Blender writes straight alpha: the colour as it is; the outline where half covered)
        rgb = c[:, :, :3]
        a = np.where(cov > 0.5, 0.5 + 0.5 * k[:, :, 0] / 255, 0)
        L[y:y + Q, x:x + Q, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
        L[y:y + Q, x:x + Q, 3] = np.round(255 * a).astype(np.uint8)
    f = DIR / f'far_{m}.png'
    Image.fromarray(L).save(f)
    fs.append(f)
encode('binfar_albedo.ktx2', fs, 'albedo')
