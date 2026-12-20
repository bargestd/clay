"""What the market family takes out of Kobina's models (read only), into pipeline/cache/trade/market/src, 19 Dec 2026:

  <name>.npz        a model's triangles as corners: positions (y up), uvs (v down), the mesh each is of
  crate_*, fish_*, cs2/*, metal_scratched.png    the pictures of market_stock.glb, smoked-fish.zip, the CS2 pack, the corn

  $(uv run ...) python tools/trade/market/source.py "<his folder>" "<smoked-fish.zip, unpacked>"
"""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/market/src'
(OUT / 'cs2').mkdir(parents=True, exist_ok=True)
HIS, FISH = Path(sys.argv[1]), Path(sys.argv[2])
Image.MAX_IMAGE_PIXELS = None


def glb(f, pics):
    b = f.read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    j, o = json.loads(b[20:20 + n]), 28 + n
    view = lambda v: b[o + j['bufferViews'][v].get('byteOffset', 0):][:j['bufferViews'][v]['byteLength']]

    def acc(k):
        a = j['accessors'][k]
        dt = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        v = j['bufferViews'][a['bufferView']]
        st = v.get('byteStride') or np.dtype(dt).itemsize * c
        raw = np.frombuffer(b, 'u1', st * (a['count'] - 1) + np.dtype(dt).itemsize * c, o + v.get('byteOffset', 0) + a.get('byteOffset', 0))
        return np.stack([np.frombuffer(raw[i * st:i * st + np.dtype(dt).itemsize * c].tobytes(), dt) for i in range(a['count'])])
    P, T, M = [], [], []

    def walk(k, W):
        nd = j['nodes'][k]
        m = np.eye(4)
        if 'matrix' in nd:
            m = np.array(nd['matrix']).reshape(4, 4).T
        else:
            x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
            m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(nd.get('scale', [1, 1, 1]))
            m[:3, 3] = nd.get('translation', [0, 0, 0])
        W = W @ m
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']:
                i = acc(p['indices'])[:, 0]
                q = acc(p['attributes']['POSITION']) @ W[:3, :3].T + W[:3, 3]
                P.append(q[i].reshape(-1, 3, 3))
                T.append(acc(p['attributes']['TEXCOORD_0'])[i].reshape(-1, 3, 2))
                M.extend([j['materials'][p['material']]['name']] * (len(i) // 3))
        for c in nd.get('children', []):
            walk(c, W)
    for k in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(k, np.eye(4))
    for k, im in enumerate(j['images']):
        if pics(k):
            Image.open(io.BytesIO(view(im['bufferView']))).convert('RGB').save(OUT / pics(k))
    return np.concatenate(P).astype(np.float32), np.concatenate(T).astype(np.float32), np.array(M)


def obj(f):
    v, t, F = [], [], []
    for line in open(f):
        s = line.split()
        if not s:
            continue
        if s[0] == 'v':
            v.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt':
            t.append([float(x) for x in s[1:3]])
        elif s[0] == 'f':
            q = [[int(x) for x in c.split('/')[:2]] for c in s[1:]]
            F += [(q[0], q[k], q[k + 1]) for k in range(1, len(q) - 1)]
    v, t, F = np.array(v), np.array(t), np.array(F)
    F = np.where(F > 0, F - 1, F + np.array([len(v), len(t)]))
    uv = t[F[..., 1]]
    return v[F[..., 0]].astype(np.float32), np.stack([uv[..., 0], 1 - uv[..., 1]], -1).astype(np.float32), np.array(['fish'] * len(F))


for name, r in {'cs2': glb(HIS / 'free__fruits_and_vegetables_pack_cs2.glb', lambda k: f'cs2/Image_{k}.png'),
                'crate': glb(HIS / 'market_stock.glb', lambda k: ('crate_color.png', 'crate_normal.png')[k]), 'fish': obj(FISH / 'model_0.obj')}.items():
    np.savez_compressed(OUT / f'{name}.npz', p=r[0], t=r[1], m=r[2])
    print(name, r[0].shape, r[0].reshape(-1, 3).min(0), r[0].reshape(-1, 3).max(0), sorted(set(r[2])))
for k in ('color', 'normal'):
    Image.open(FISH / f'Am151_052_{k}.png').convert('RGB').resize((2048, 2048), Image.LANCZOS).save(OUT / f'fish_{k}.png')
Image.open(HIS / 'Roasted Corn 001/Metal_Texture_001.png').convert('RGB').save(OUT / 'metal_scratched.png')
