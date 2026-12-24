"""The advert stands' files for the game (src/render/ads), from tools/ads/stands.py's pieces and Kobina's pictures:

  public/textures/ads.bin              "ADS1", u32 meshes, u32 json bytes, per mesh u32 vertices, u32 indices; the json
                                       (each archetype's face and stretch constants, PIECES' order); then per mesh its
                                       vertices, 48 bytes each (float32 position xyz, normal xyz, uv, anchor x y; u8 layer,
                                       kind, flags, occlusion, r, g, b, gloss) and u16 indices (padded to 4 bytes).
                                       Meshes: archetype * 2 + level (0 near, 1 far)
  public/textures/stands_{albedo,normal,orm}.ktx2   the stands' own textures, 1024 px, a layer each: 0 the monopole's
                                       (Jotrain's maps), 1 the double's frame, 2 its walkway grate (alpha the holes), 3 the
                                       chalk A-frame's
  public/textures/ads_{1024,512,256}.ktx2           the pictures, a layer each in catalogue.json's order, each
                                       stretched to the square (the face's uv is cropped to the picture's own shape in the
                                       game), ETC1S: 1024 for High and Ultra (3.6 MB; UASTC was 16 to 19 MB), 512 Medium,
                                       256 Low
  src/render/ads/catalogue.ts          the catalogue as the game reads it (ids, names, kinds, each picture's shape)

  uv run --no-project --with pillow --with numpy python tools/ads/pack.py
"""
import json, struct, subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/ads'
PIE = DIR / 'pieces'
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
TMP = DIR / 'tmp'
TMP.mkdir(exist_ok=True)

# the archetypes, in the game's order (src/render/ads/stands.ts ARCH)
PIECES = ['monohead', 'monopole', 'monobeam', 'double', 'lightbox', 'aframe', 'lampsign', 'floodlamp']
VT = np.dtype([('p', '<f4', 3), ('n', '<f4', 3), ('t', '<f4', 2), ('a', '<f4', 2), ('b', 'u1', 8)])


def read(name):
    b = (PIE / f'{name}.bin').read_bytes(); assert b[:4] == b'ADP1'
    nv, ni, nj = struct.unpack('<III', b[4:16]); o = 16
    meta = json.loads(b[o:o + nj]); o += nj
    v = np.frombuffer(b, VT, nv, o); o += nv * 48
    idx = np.frombuffer(b, np.uint32, ni, o)
    return meta, v, idx


def lampsign(near):
    """a street light's sign (Kobina, 16 Dec 2026: "make our streetlight posts support an optional signage"): a
    portrait panel hung beside the pole on two arms, a picture each side, its frame galvanised. Its own frame: the pole
    at x = z = 0, the panel out along +x from CORE (the arms' length), its faces looking -z and +z, its foot BASE up"""
    W, H, BASE, CORE, D, R = 0.75, 1.33, 3.3, 0.16, 0.05, 0.022
    verts, idx = [], []
    galv = (150, 152, 150)

    def quad(c, ux, uy, n, kind, uvs=None, rgb=galv, gloss=150, anchor=None, flags=3, layer=0):
        k = len(verts)
        for i, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
            p = np.array(c) + a * np.array(ux) + b * np.array(uy)
            uv = uvs[i] if uvs else (0.0, 0.0)
            an = anchor if anchor is not None else (p[0], p[1])
            verts.append(((*p,), n, uv, an, (layer, kind, flags, 255, *rgb, gloss)))
        # (wound so its normal is n)
        e = np.cross(np.array(ux), np.array(uy))
        idx.extend([k, k + 1, k + 2, k, k + 2, k + 3] if np.dot(e, n) > 0 else [k, k + 2, k + 1, k, k + 3, k + 2])

    def box(c, s, anchor=None, flags=3, rgb=galv):
        cx, cy, cz = c; sx, sy, sz = (s[0] / 2, s[1] / 2, s[2] / 2)
        for ax in range(3):
            for sg in (-1, 1):
                n = [0, 0, 0]; n[ax] = sg
                cc = [cx, cy, cz]; cc[ax] += sg * (sx, sy, sz)[ax]
                u = [0, 0, 0]; v = [0, 0, 0]
                o = [i for i in range(3) if i != ax]
                u[o[0]] = (sx, sy, sz)[o[0]]; v[o[1]] = (sx, sy, sz)[o[1]]
                quad(cc, u, v, tuple(n), 1, rgb=rgb, anchor=anchor, flags=flags)
    x0, x1, y0, y1 = CORE, CORE + W, BASE, BASE + H
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    # the faces: front (-z) its left as seen from in front is +x (the far end), back (+z) the near end
    quad((cx, cy, -D / 2 - 0.001), (W / 2, 0, 0), (0, H / 2, 0), (0, 0, -1), 2, [(1, 1), (0, 1), (0, 0), (1, 0)])
    quad((cx, cy, D / 2 + 0.001), (W / 2, 0, 0), (0, H / 2, 0), (0, 0, 1), 2, [(0, 1), (1, 1), (1, 0), (0, 0)], layer=1)
    if near:
        # the frame round it: rails along (stretch across), stiles up (stretch up), each moving with its edge
        t = 0.035
        box((cx, y1 + t / 2, 0), (W + 2 * t, t, D + 0.01), flags=1)
        box((cx, y0 - t / 2, 0), (W + 2 * t, t, D + 0.01), flags=1)
        box((x0 - t / 2, cy, 0), (t, H, D + 0.01), anchor=(x0 - t / 2, cy), flags=2)
        box((x1 + t / 2, cy, 0), (t, H, D + 0.01), anchor=(x1 + t / 2, cy), flags=2)
        # the arms to the pole and their clamps (they keep their size; the top one rides up with the panel's top)
        for y, an in ((y1 - 0.08, (x0 / 2, y1 - 0.08)), (y0 + 0.08, (x0 / 2, y0 + 0.08))):
            box((x0 / 2 + 0.03, y, 0), (x0 - 0.02, 0.04, 0.04), anchor=an, flags=0)
            box((0.0, y, 0), (0.2, 0.07, 0.2), anchor=(0.0, y), flags=0)
    else:
        box((cx, cy, 0), (W + 0.07, H + 0.07, D), flags=3)
    v = np.zeros(len(verts), VT)
    for k, (p, n, uv, an, b) in enumerate(verts):
        v[k] = (p, n, uv, an, b)
    meta = {'w': W, 'h': H, 'base': BASE, 'core': CORE, 'faces': [(x0, x1, y0, y1, 0), (x0, x1, y0, y1, 1)], 'oneSided': True, 'fz': -D / 2}
    return meta, v, np.array(idx, np.uint32)


def floodlamp(near):
    """a board's floodlight (Kobina, 16 Dec 2026: "they should be lit by their lights"): a lamp on a gooseneck over the
    face's top edge, its lens (vertex kind 4: lit at night) looking down at the face. Its own frame: the mount on the
    face's top edge at the origin, the face's plane z = 0 and the face below, the lamp 0.45 m up and 1.25 m out in
    front (-z): where src/render/ads/stands.ts FACE_LIGHT_GLSL puts its light. Nothing stretches; the lattice board's
    lamps are the same piece upside down under its face (wasm/accra-ads, up scale -1)"""
    verts, idx = [], []
    steel, body, lens = (70, 72, 74), (48, 50, 52), (240, 238, 228)

    def quad(c, ux, uy, n, kind, rgb, gloss=90):
        k = len(verts)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = np.array(c) + a * np.array(ux) + b * np.array(uy)
            # (flag 2, "stretches up", so the lattice board's up scale of -1 turns it over: its scale is 1 otherwise)
            verts.append(((*q,), n, (0.0, 0.0), (0.0, 0.0), (0, kind, 2, 255, *rgb, gloss)))
        e = np.cross(np.array(ux), np.array(uy))
        idx.extend([k, k + 1, k + 2, k, k + 2, k + 3] if np.dot(e, n) > 0 else [k, k + 2, k + 1, k, k + 3, k + 2])

    def box(c, sz, rgb, lens_below=False):
        h = [x / 2 for x in sz]
        for ax in range(3):
            for sg in (-1, 1):
                n = [0, 0, 0]; n[ax] = sg
                cc = list(c); cc[ax] += sg * h[ax]
                o = [i for i in range(3) if i != ax]
                u = [0, 0, 0]; v = [0, 0, 0]; u[o[0]] = h[o[0]]; v[o[1]] = h[o[1]]
                if lens_below and ax == 1 and sg < 0:
                    # (the lens: the housing's underside, a rim left round it)
                    quad(cc, u, v, tuple(n), 1, rgb)
                    u2 = [x * 0.86 for x in u]; v2 = [x * 0.8 for x in v]
                    quad((cc[0], cc[1] - 0.004, cc[2]), u2, v2, tuple(n), 4, lens, 230)
                else:
                    quad(cc, u, v, tuple(n), 1, rgb)
    Y, Z = 0.45, -1.25
    if near:
        box((0.0, Y / 2 + 0.02, 0.03), (0.05, Y + 0.04, 0.05), steel)
        box((0.0, Y + 0.02, Z / 2), (0.05, 0.05, -Z - 0.1), steel)
        box((0.0, Y, Z), (0.44, 0.15, 0.3), body, True)
        # (its yoke's two cheeks)
        for sx in (-1, 1):
            box((sx * 0.235, Y, Z), (0.025, 0.2, 0.08), steel)
    else:
        box((0.0, Y, Z), (0.44, 0.15, 0.3), body, True)
    v = np.zeros(len(verts), VT)
    for k, (q, n, uv, an, b) in enumerate(verts):
        v[k] = (q, n, uv, an, b)
    meta = {'w': 0.44, 'h': Y + 0.1, 'base': 0.0, 'core': 0.0, 'oneSided': False, 'fz': 0.0}
    return meta, v, np.array(idx, np.uint32)


# ---------------------------------------------------------------- geometry
metas, meshes = [], []
for p in PIECES:
    for lvl in ('near', 'far'):
        m, v, i = lampsign(lvl == 'near') if p == 'lampsign' else floodlamp(lvl == 'near') if p == 'floodlamp' else read(f'{p}_{lvl}')
        meshes.append((v, i))
    r = m['faces'][0] if m.get('faces') else None
    vs = meshes[-2][0]['p']
    metas.append({'name': p, 'w': m['w'], 'h': m['h'], 'base': m['base'], 'core': m['core'], 'oneSided': bool(m.get('oneSided')),
                  'fw': (r[1] - r[0]) if r else m['w'], 'fz': float(m.get('fz', 0.0)), 'fh': (r[3] - r[2]) if r else m['h'],
                  'lo': [float(x) for x in vs.min(0)], 'hi': [float(x) for x in vs.max(0)],
                  'tris': [len(meshes[-2][1]) // 3, len(meshes[-1][1]) // 3]})
js = json.dumps(metas).encode()
head = bytearray(b'ADS1' + struct.pack('<II', len(meshes), len(js)))
for v, i in meshes:
    assert len(v) < 65536
    head += struct.pack('<II', len(v), len(i))
body = bytearray(js)
while (len(head) + len(body)) % 4:
    body += b' '
for v, i in meshes:
    body += v.tobytes() + i.astype(np.uint16).tobytes()
    while len(body) % 4:
        body += b'\0'
(OUT / 'ads.bin').write_bytes(bytes(head + body))
print(f"ads.bin: {(OUT / 'ads.bin').stat().st_size // 1024} KB; " + ', '.join(f"{m['name']} {m['tris']}" for m in metas))


def encode(name, files, kind):
    enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map'] if kind == 'normal' \
        else ['-q', '255', '-comp_level', '2'] + (['-srgb'] if kind in ('albedo', 'ads') else ['-linear'])
    out = OUT / name
    subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *map(str, files), '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
    print(f'{name}: {out.stat().st_size // 1024} KB')


# ---------------------------------------------------------------- the stands' own textures
S = 1024
flat = Image.new('RGB', (S, S), (128, 128, 255))


def orm(ao, rough, metal):
    return Image.merge('RGB', [Image.new('L', (S, S), ao), Image.new('L', (S, S), rough), Image.new('L', (S, S), metal)])


def sq(path, mode):
    return Image.open(path).convert(mode).resize((S, S), Image.LANCZOS)


def no_plate(im):
    """the monopole's catwalk skirt carries a billboard company's plate ("JTG", 1024 px: x 953-969, y 964-1007): the
    ribbed skirt above it copied over it (its ribs run along y), as Chale City has no real brand"""
    a = np.asarray(im).copy()
    s = a.shape[0] / 1024
    y0, y1, x0, x1 = int(956 * s), int(1014 * s), int(948 * s), int(975 * s)
    a[y0:y1, x0:x1] = a[y0 - (y1 - y0):y0, x0:x1]
    return Image.fromarray(a)


mono_mr = Image.open(PIE / 'monopole_Image_1.png').convert('RGB').resize((S, S), Image.LANCZOS)
layers = [
    # the monopole: base colour with its cut-outs in alpha, normals, metal and roughness in G and B (glTF)
    (no_plate(sq(PIE / 'monopole_Image_0.png', 'RGBA')), sq(PIE / 'monopole_Image_3.png', 'RGB'),
     Image.merge('RGB', [Image.new('L', (S, S), 255), mono_mr.getchannel('G'), mono_mr.getchannel('B')])),
    # the double's frame (painted steel), its walkway grate (the holes in alpha)
    (sq(PIE / 'double_Image_2.png', 'RGBA'), flat, orm(255, 150, 90)),
    (sq(PIE / 'double_Image_1.png', 'RGBA'), flat, orm(255, 140, 160)),
    # the chalk A-frame: his maps
    (sq(DIR / 'source/chalk/street_sign_color.png', 'RGBA'), sq(DIR / 'source/chalk/street_sign_normal.png', 'RGB'),
     Image.merge('RGB', [sq(DIR / 'source/chalk/street_sign_ao.png', 'L'), sq(DIR / 'source/chalk/street_sign_rough.png', 'L'),
                         sq(DIR / 'source/chalk/street_sign_metal.png', 'L')])),
]
for k, kind in enumerate(('albedo', 'normal', 'orm')):
    fs = []
    for j, L in enumerate(layers):
        f = TMP / f'stand_{kind}{j}.png'; L[k].save(f); fs.append(f)
    encode(f'stands_{kind}.ktx2', fs, kind)

# ---------------------------------------------------------------- the pictures
cat = json.loads((ROOT / 'tools/ads/catalogue.json').read_text())['ads']
shapes = []
for size, kind in ((1024, 'ads'), (512, 'ads'), (256, 'ads')):
    fs = []
    for a in cat:
        im = Image.open(DIR / 'art' / a['file']).convert('RGB')
        if size == 1024:
            shapes.append(round(im.width / im.height, 4))
        f = TMP / f"ad{size}_{a['id']}.png"
        im.resize((size, size), Image.LANCZOS).save(f)
        fs.append(f)
    encode(f'ads_{size}.ktx2', fs, kind)

ts = ['// Written by tools/ads/pack.py from tools/ads/catalogue.json: do not edit here. The adverts and posters of Chale City',
      '// (Kobina\'s pictures, 16 Dec 2026), a layer each in the ads\' arrays (public/textures/ads_<size>.ktx2) in this order;',
      '// `aspect` is the picture\'s own width over height (the arrays hold each stretched to a square).',
      'export interface AdPicture { id: string; name: string; kind: \'billboard\' | \'portrait\' | \'banner\' | \'poster\' | \'chalk\'; aspect: number }',
      'export const ADS: readonly AdPicture[] = [']
for a, s in zip(cat, shapes):
    ts.append(f"  {{ id: {json.dumps(a['id'])}, name: {json.dumps(a['name'])}, kind: {json.dumps(a['kind'])}, aspect: {s} }},")
ts += ['];', 'const BY_ID = new Map(ADS.map((a, k) => [a.id, k]));',
       '/** an advert\'s layer by its id (-1: none) */',
       'export const adLayer = (id: string | undefined): number => (id ? BY_ID.get(id) ?? -1 : -1);', '']
(ROOT / 'src/render/ads').mkdir(exist_ok=True)
(ROOT / 'src/render/ads/catalogue.ts').write_text('\n'.join(ts))
print('catalogue.ts:', len(cat), 'pictures')
