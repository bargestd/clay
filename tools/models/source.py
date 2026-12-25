"""A model from outside made ready for Kobina's remesher (CLAUDE.md, "Every model from outside goes through the remesher"):
a .glb or an .obj with its pictures, turned to our frame (metres, y up), as one mesh with a material a triangle.

  uv run --no-project --with numpy --with pillow python tools/models/source.py <file> <out dir> <name> [options]

  --only=<regex>        the nodes taken (a .glb's names)          --not=<regex>   and those left out
  --axes=x,y,z          ours from theirs: which of their axes, with its sign, is our x, y and z ("z,y,-x")
  --scale=1             their unit in metres                     --at=x,y,z      then moved (m)
  --stand               then its lowest point on y 0
  --pieces=x0,y0,z0,x1,y1,z1    only its pieces (triangles that hang together) that lie wholly in that box, there; --rest=... all but those
  --albedo= --normal= --orm=   an .obj's pictures (orm: occlusion, roughness, metal); --rough=0.6 --metal=0 where it has none

Out: <name>_src.bin (ACS1: positions, uvs, indices, a material a triangle), <name>_nrm.bin (its own normals, where it has them: they
go into the baked normal picture), <name>_{albedo,normal,orm}<k>.rgba a material, and <name>_src.json (its pictures' sizes,
triangles, box). tools/models/stepdown.mjs goes on from there."""
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'trade/stands'))
from glb import load  # noqa: E402

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opt = {k: v for k, _, v in (a[2:].partition('=') for a in sys.argv[1:] if a.startswith('--'))}
SRC, OUT, NAME = Path(args[0]), Path(args[1]), args[2]
OUT.mkdir(parents=True, exist_ok=True)


def read_obj(path):
    v, vt, vn, f, u, n = [], [], [], [], [], []
    for line in path.read_text(errors='replace').splitlines():
        q = line.split()
        if not q:
            continue
        if q[0] == 'v':
            v.append([float(x) for x in q[1:4]])
        elif q[0] == 'vt':
            vt.append([float(x) for x in q[1:3]])
        elif q[0] == 'vn':
            vn.append([float(x) for x in q[1:4]])
        elif q[0] == 'f':
            c = [[int(x) if x else 0 for x in p.split('/')] for p in q[1:]]
            for i in range(1, len(c) - 1):
                f.append([c[k][0] for k in (0, i, i + 1)])
                u.append([c[k][1] if len(c[k]) > 1 else 0 for k in (0, i, i + 1)])
                n.append([c[k][2] if len(c[k]) > 2 else 0 for k in (0, i, i + 1)])
    v, vt, vn = np.array(v), np.array(vt or [[0, 0]]), np.array(vn or [[0, 1, 0]])
    f, u, n = (np.array(q) for q in (f, u, n))
    f, u, n = np.where(f > 0, f - 1, f + len(v)), np.where(u > 0, u - 1, u + len(vt)), np.where(n > 0, n - 1, n + len(vn))
    t = vt[u].astype(np.float64)
    t[..., 1] = 1 - t[..., 1]                    # (an .obj's v runs up, its picture's rows down)
    return v[f], t, vn[n] if len(vn) > 1 else None


def picture(name, im, k):
    im = im.convert('RGBA')
    (OUT / f'{NAME}_{name}{k}.rgba').write_bytes(im.tobytes())
    return list(im.size)


def flat(c, s=4):
    return Image.fromarray(np.tile(np.array(c, np.uint8), (s, s, 1)), 'RGBA')


srgb = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
P, U, N, L, mats = [], [], [], [], []
if SRC.suffix.lower() == '.obj':
    p, t, n = read_obj(SRC)
    P, U, N, L = [p], [t], [n], [np.zeros(len(p), np.uint32)]
    rough, metal = float(opt.get('rough', 0.6)), float(opt.get('metal', 0))
    mats.append({'albedo': picture('albedo', Image.open(opt['albedo']) if 'albedo' in opt else flat([200, 200, 200, 255]), 0),
                 'normal': picture('normal', Image.open(opt['normal']) if 'normal' in opt else flat([128, 128, 255, 255]), 0),
                 'orm': picture('orm', Image.open(opt['orm']) if 'orm' in opt else flat([255, round(rough * 255), round(metal * 255), 255]), 0)})
else:
    list_, j, pic = load(SRC)
    seen = {}
    for name, _, m, p, q, t in list_:
        if ('only' in opt and not re.search(opt['only'], name or '')) or ('not' in opt and re.search(opt['not'], name or '')):
            continue
        if m not in seen:
            seen[m] = k = len(seen)
            x = j['materials'][m]
            pbr = x.get('pbrMetallicRoughness', {})
            c = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1]), float)
            img = lambda e: pic(j['textures'][e['index']]['source']) if e else None
            a = img(pbr.get('baseColorTexture'))
            if a is None:
                a = flat([*(np.round(srgb(c[:3]) * 255)), 255])
            elif (c[:3] < 0.999).any():
                e = np.asarray(a.convert('RGBA'), float)
                e[..., :3] *= srgb(c[:3])        # (near enough: the factor is light, the picture its sRGB)
                a = Image.fromarray(np.round(e).astype(np.uint8), 'RGBA')
            mr, rough, metal = img(pbr.get('metallicRoughnessTexture')), pbr.get('roughnessFactor', 1), pbr.get('metallicFactor', 1)
            if mr is None:
                orm = flat([255, round(rough * 255), round(metal * 255), 255])
            else:
                e = np.asarray(mr.convert('RGBA'), float)
                # (what its maker shaded into its corners: in the first channel, where it is in the same picture)
                shut = e[..., 0] if x.get('occlusionTexture', {}).get('index') == pbr['metallicRoughnessTexture']['index'] else np.full(e.shape[:2], 255.0)
                orm = Image.fromarray(np.round(np.stack([shut, e[..., 1] * rough, e[..., 2] * metal, np.full(e.shape[:2], 255.0)], -1)).astype(np.uint8), 'RGBA')
            n = img(x.get('normalTexture'))
            mats.append({'name': x.get('name'), 'albedo': picture('albedo', a, k), 'normal': picture('normal', n or flat([128, 128, 255, 255]), k), 'orm': picture('orm', orm, k)})
        P.append(p)
        U.append(t)
        N.append(q)
        L.append(np.full(len(p), seen[m], np.uint32))
P, U, L = np.concatenate(P), np.concatenate(U), np.concatenate(L)
N = None if N[0] is None else np.concatenate(N)
# (a strip's joining triangles have no size: they are not the model's)
size = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
real = size > 1e-10 * float((P.reshape(-1, 3).max(0) - P.reshape(-1, 3).min(0)).max()) ** 2
if not real.all():
    print(NAME, int((~real).sum()), 'of', len(P), 'triangles have no size: left out')
    P, U, L, N = P[real], U[real], L[real], None if N is None else N[real]
ax = [('xyz'.index(a[-1]), -1 if a[0] == '-' else 1) for a in opt.get('axes', 'x,y,z').split(',')]
P = np.stack([P[..., a] * s for a, s in ax], -1) * float(opt.get('scale', 1))
if N is not None:
    N = np.stack([N[..., a] * s for a, s in ax], -1)
    N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
if np.linalg.det(np.array([[s if a == k else 0 for k in range(3)] for a, s in ax], float)) < 0:
    P, U, N = P[:, ::-1], U[:, ::-1], None if N is None else N[:, ::-1]      # (a mirror turns the faces round: turned back)
P = P + np.array([float(x) for x in opt.get('at', '0,0,0').split(',')])
if 'stand' in opt:
    P[..., 1] -= P[..., 1].min()
for tag in ('pieces', 'rest'):
    if tag in opt:
        lo, hi = np.array([float(x) for x in opt[tag].split(',')]).reshape(2, 3)
        w = np.unique(np.round(P.reshape(-1, 3) * 1e4).astype(int), axis=0, return_inverse=True)[1].reshape(-1, 3)
        of = np.arange(w.max() + 1)
        while True:                              # (each corner the least number any triangle of its piece has: a few rounds)
            m = of[w].min(1)
            to = of.copy()
            np.minimum.at(to, w.reshape(-1), np.repeat(m, 3))
            to = to[to]
            if (to == of).all():
                break
            of = to
        r = of[w[:, 0]]
        n = r.max() + 1
        a, b = np.full((n, 3), np.inf), np.full((n, 3), -np.inf)
        np.minimum.at(a, r, P.min(1))
        np.maximum.at(b, r, P.max(1))
        keep = ((a > lo).all(1) & (b < hi).all(1))[r] == (tag == 'pieces')
        P, U, L, N = P[keep], U[keep], L[keep], None if N is None else N[keep]
key = np.concatenate([np.round(P.reshape(-1, 3) * 1e5), np.round(U.reshape(-1, 2) * 1e5), *([] if N is None else [np.round(N.reshape(-1, 3) * 1e3)])], 1).astype(np.int64)
_, a, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
p, u, i = P.reshape(-1, 3)[a].astype('<f4'), U.reshape(-1, 2)[a].astype('<f4'), inv.reshape(-1).astype('<u4')
(OUT / f'{NAME}_src.bin').write_bytes(b'ACS1' + struct.pack('<II', len(p), len(L)) + p.tobytes() + u.tobytes() + i.tobytes() + L.astype('<u4').tobytes())
if N is not None:
    (OUT / f'{NAME}_nrm.bin').write_bytes(N.reshape(-1, 3)[a].astype('<f4').tobytes())
box = [np.round(P.reshape(-1, 3).min(0), 4).tolist(), np.round(P.reshape(-1, 3).max(0), 4).tolist()]
(OUT / f'{NAME}_src.json').write_text(json.dumps({'from': SRC.name, 'triangles': len(L), 'vertices': len(p), 'box': box, 'materials': mats}, indent=1))
print(NAME, len(L), 'triangles', 'box', box, [m.get('name') for m in mats])
