"""The helpers tools/veg/kits/palmkit.py takes a downloaded model apart with: its materials' pictures out of the GLB,
its meshes as tools/veg/kits/extract.py took them out of Blender, and a picture's leaflets numbered as the leaf shader
reads them (Kobina, 12 Dec 2026: "the coconut, royal palm and banana/plantain you made are shit ... look ... for actual
models for these plants and let's use them").
"""
import json, struct
import numpy as np
from PIL import Image


def leaflets(alpha, wood):
    """a byte a leaflet: the covered pixels' pieces once the wood (a mask: a rachis, a midrib) is taken out of them, each
    piece its own byte 1..255 (0 on the wood and where nothing covers)"""
    from collections import deque
    h, w = alpha.shape
    cov = (alpha > 0.5) & ~wood
    lab = np.zeros((h, w), np.uint8)
    seen = np.zeros((h, w), bool)
    rng = np.random.default_rng(7)
    for y in range(h):
        for x in range(w):
            if not cov[y, x] or seen[y, x]:
                continue
            b = int(rng.integers(1, 256))
            q = deque([(y, x)])
            seen[y, x] = True
            while q:
                cy, cx = q.popleft()
                lab[cy, cx] = b
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < h and 0 <= nx < w and cov[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
    return lab


def glb_maps(path):
    """a GLB's materials' pictures, by material name: {'color', 'normal', 'orm'} as PIL images (and its asset's extras:
    author, licence, source)"""
    import io
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    bin0 = 20 + n + 8

    def image(ti):
        t = j['textures'][ti]
        src = t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
        bv = j['bufferViews'][j['images'][src]['bufferView']]
        o = bin0 + bv.get('byteOffset', 0)
        return Image.open(io.BytesIO(b[o:o + bv['byteLength']]))
    out = {}
    for m in j['materials']:
        pbr = m.get('pbrMetallicRoughness', {})
        out[m['name']] = {
            'color': image(pbr['baseColorTexture']['index']) if 'baseColorTexture' in pbr else None,
            'normal': image(m['normalTexture']['index']) if 'normalTexture' in m else None,
            'orm': image(pbr['metallicRoughnessTexture']['index']) if 'metallicRoughnessTexture' in pbr else None,
            'factor': pbr.get('baseColorFactor'),
        }
    return out, j.get('asset', {}).get('extras', {})


def load_npz(path):
    """tools/veg/kits/extract.py's arrays: [{name, mat, pos, nrm, uv, tri, isl}]"""
    d = np.load(path)
    return [{k: (str(d[f'{i}_{k}']) if k in ('name', 'mat') else d[f'{i}_{k}']) for k in ('name', 'mat', 'pos', 'nrm', 'uv', 'tri', 'isl')}
            for i in range(int(d['count']))]
