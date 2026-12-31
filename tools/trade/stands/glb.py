"""A .glb's triangles in world space with their material, uvs and pictures (numpy, Pillow): read by the stands' scripts."""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def load(path):
    """[(node, mesh, material, positions t x 3 x 3, normals t x 3 x 3, uvs t x 3 x 2)], the json, picture(k)"""
    b = Path(path).read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    o0 = 20 + n + 8

    def acc(k):
        a = j['accessors'][k]
        v = j['bufferViews'][a['bufferView']]
        d, c = np.dtype(T[a['componentType']]), N[a['type']]
        st = v.get('byteStride') or d.itemsize * c
        o = o0 + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        raw = np.frombuffer(b, np.uint8, (a['count'] - 1) * st + d.itemsize * c, o)
        ix = np.arange(a['count'])[:, None] * st + np.arange(d.itemsize * c)
        got = np.frombuffer(raw[ix].tobytes(), d).reshape(-1, c)
        # (whole numbers that stand for parts of one: KHR_mesh_quantization)
        return np.maximum(got / np.iinfo(d).max, -1) if a.get('normalized') and d.kind in 'iu' else got

    def pic(k):
        v = j['bufferViews'][j['images'][k]['bufferView']]
        o = o0 + v.get('byteOffset', 0)
        return Image.open(io.BytesIO(b[o:o + v['byteLength']]))

    out = []

    def walk(k, M):
        x = j['nodes'][k]
        L = np.array(x['matrix'], np.float64).reshape(4, 4).T if 'matrix' in x else np.eye(4)
        if 'translation' in x or 'scale' in x or 'rotation' in x:
            q = x.get('rotation', [0, 0, 0, 1])
            a, b_, c, w = q
            Rm = np.array([[1 - 2 * (b_ * b_ + c * c), 2 * (a * b_ - c * w), 2 * (a * c + b_ * w)], [2 * (a * b_ + c * w), 1 - 2 * (a * a + c * c), 2 * (b_ * c - a * w)],
                           [2 * (a * c - b_ * w), 2 * (b_ * c + a * w), 1 - 2 * (a * a + b_ * b_)]])
            L = np.eye(4)
            L[:3, :3] = Rm * np.array(x.get('scale', [1, 1, 1]))
            L[:3, 3] = x.get('translation', [0, 0, 0])
        M = M @ L
        if 'mesh' in x:
            for p in j['meshes'][x['mesh']]['primitives']:
                at = p['attributes']
                P = acc(at['POSITION']).astype(np.float64) @ M[:3, :3].T + M[:3, 3]
                nn = acc(at['NORMAL']).astype(np.float64) @ np.linalg.inv(M[:3, :3])
                nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
                uv = acc(at['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in at else np.zeros((len(P), 2))
                i = (acc(p['indices']).reshape(-1).astype(np.int64) if 'indices' in p else np.arange(len(acc(p['attributes']['POSITION'])))).reshape(-1, 3)
                out.append((x.get('name'), x['mesh'], p.get('material', 0), P[i], nn[i], uv[i]))
        for c in x.get('children', []):
            walk(c, M)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    return out, j, pic


def parts(P):
    """the loose parts of a triangle soup: a part number a triangle (equal places are one vertex)"""
    _, inv = np.unique(np.round(P.reshape(-1, 3) * 2e4).astype(np.int64), axis=0, return_inverse=True)
    F = inv.reshape(-1, 3)
    lab = np.arange(F.max() + 1)
    while True:
        m = lab[F].min(1)
        new = lab.copy()
        np.minimum.at(new, F.reshape(-1), np.repeat(m, 3))
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    return np.unique(lab[F[:, 0]], return_inverse=True)[1].reshape(-1)
