"""Kobina's substation models ("3d Substation"/"Electrical Substation 3d Model" and "Disconnectors and Busbar Arrangement" on his
drive), parted into the pieces a yard is built of, ready for his remesher (tools/models/stepdown.mjs; CLAUDE.md, "Every model from
outside goes through the remesher").

  uv run --no-project --with numpy --with pillow python tools/grid/equip.py <folder of the substation's .obj> <folder of the switchgear's> <out dir>

Each piece stands on y 0 about its own middle, y up, metres, its three phases along x. A triangle carries which of the grid's own
materials it is (src/render/grid MATS) as one plain colour of COLOURS: the remesher bakes it, tools/grid/pack.mjs reads it back, so
no picture of theirs ships and the yards are drawn by the towers' own material."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SUB, DISC, OUT = (Path(a) for a in sys.argv[1:4])
OUT.mkdir(parents=True, exist_ok=True)
# mesh.rs mat -> a colour far from every other's
COLOURS = {0: (150, 160, 165), 1: (235, 235, 240), 2: (110, 45, 25), 4: (60, 110, 160), 9: (70, 150, 70)}
FT, IN = 0.3048, 0.0254


def obj(path, scale, up):
    v, f = [], []
    for line in open(path, errors='replace'):
        if line.startswith('v '):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('f '):
            c = [int(p.split('/')[0]) for p in line.split()[1:]]
            f += [(c[0], c[i], c[i + 1]) for i in range(1, len(c) - 1)]
    v, f = np.array(v) * scale, np.array(f)
    f = np.where(f > 0, f - 1, f + len(v))
    if up == 'z':
        v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    P = v[f]
    # (a strip's joining triangles have no size, and would tie every piece to the next)
    return P[np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-9]


def pieces(P):
    """which piece (triangles that hang together) each triangle is of, and each piece's box"""
    w = np.unique(np.round(P.reshape(-1, 3) * 1e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1, 3)
    of = np.arange(w.max() + 1)
    while True:
        m, to = of[w].min(1), of.copy()
        np.minimum.at(to, w.reshape(-1), np.repeat(m, 3))
        to = to[to]
        if (to == of).all():
            break
        of = to
    r = np.unique(of[w[:, 0]], return_inverse=True)[1]
    a, b = np.full((r.max() + 1, 3), np.inf), np.full((r.max() + 1, 3), -np.inf)
    np.minimum.at(a, r, P.min(1))
    np.maximum.at(b, r, P.max(1))
    return r, a, b


def out(name, parts, turn=False, cut=None):
    P = np.concatenate([p for p, _ in parts])
    L = np.concatenate([np.full(len(p), m) for p, m in parts])
    if cut:                                      # (only the pieces whose middle the rule takes)
        r, a, b = pieces(P)
        k = cut((a + b) / 2, a, b)[r]
        P, L = P[k], L[k]
    if turn:                                     # (its phases along x)
        P = np.stack([P[..., 2], P[..., 1], -P[..., 0]], -1)
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    k = np.linalg.norm(n, axis=1) > 1e-9
    P, L = P[k], L[k]
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    P = P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])
    used = sorted(set(L.tolist()))
    mats = []
    for i, m in enumerate(used):
        pic = {}
        for t, c in (('albedo', (*COLOURS[m], 255)), ('normal', (128, 128, 255, 255)), ('orm', (255, 150, 0, 255))):
            (OUT / f'{name}_{t}{i}.rgba').write_bytes(np.tile(np.array(c, np.uint8), (4, 4, 1)).tobytes())
            pic[t] = [4, 4]
        mats.append({'name': str(m), **pic})
    _, a, inv = np.unique(np.round(P.reshape(-1, 3) * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    p = P.reshape(-1, 3)[a].astype('<f4')
    (OUT / f'{name}_src.bin').write_bytes(b'ACS1' + struct.pack('<II', len(p), len(L)) + p.tobytes() + np.zeros((len(p), 2), '<f4').tobytes()
                                          + inv.reshape(-1).astype('<u4').tobytes() + np.array([used.index(m) for m in L], '<u4').tobytes())
    box = [np.round(P.reshape(-1, 3).min(0), 3).tolist(), np.round(P.reshape(-1, 3).max(0), 3).tolist()]
    (OUT / f'{name}_src.json').write_text(json.dumps({'from': name, 'triangles': len(L), 'vertices': len(p), 'box': box, 'materials': mats, 'colours': {str(k): v for k, v in COLOURS.items()}}))
    print(name, len(L), 'triangles', box, 'materials', used)


s = lambda i: obj(SUB / f'model_{i}.obj', FT, 'y')
d = lambda i: obj(DISC / f'model_{i}.obj', IN, 'z')
# (his bushings' sheds are the first thing the remesher loses, at 10,000 triangles, with the body still whole at 5,000: the body goes
# through alone and wears our own bushings, wasm/accra-grid/src/gear.rs)
out('txfins', [(s(5), 4), (s(12), 4)])
out('txfans', [(s(1), 4), (s(52), 4), (s(55), 4)])
out('isolator', [(d(14), 1), (d(16), 9), (d(17), 2), (d(18), 0)], turn=True)
# (theirs: x and -y on the ground. The current transformers are the row nearest the busbars, the arresters the one beyond x -26.8)
b = [(d(9), 1), (d(12), 2), (d(13), 0), (d(11), 1)]
out('currents', b, cut=lambda c, lo, hi: lo[:, 2] > -0.75)
a = [(d(4), 1), (d(5), 2), (d(6), 0), (d(1), 1), (d(0), 1)]
out('arresters', a, turn=True, cut=lambda c, lo, hi: lo[:, 0] > -26.85)
