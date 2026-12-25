"""The fishing rod as a model of its own (tools/models/craftpack.mjs packs it): the file has it bent up by a skeleton, the reel hung on
the first bone. Here the rod lies straight, as it is before its bones bend it, with the reel where that bone holds it; the game bends it
(wasm/accra-sea rod.rs). It was drawn thick for its length: the blank and the grip are taken in to a real rod's, the reel is as it was.

  uv run --no-project --with numpy --with pillow python tools/models/rodmake.py <fishing_rod.glb> <out dir>

Out: rod.obj (the blank, the grip, the rings), reel.obj (the reel but for its crank, the line on its spool), crank.obj, reelfar.obj, and their
pictures rod_albedo.png and rod_orm.png. Ours: the tip along +x, y up, the reel under it, 0 where the reel's foot sits on the rod, m."""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

b, OUT = Path(sys.argv[1]).read_bytes(), Path(sys.argv[2])
n = struct.unpack('<I', b[12:16])[0]
j, B = json.loads(b[20:20 + n]), b[28 + n:]
LONG = 2.7          # the whole of it (m): a rod for the beach and a boat
THIN = 0.52         # how much of its thickness it keeps


def acc(i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    o, s = v.get('byteOffset', 0) + a.get('byteOffset', 0), np.dtype(t).itemsize * c
    st = v.get('byteStride', s) or s
    return np.frombuffer(b''.join(B[o + k * st:o + k * st + s] for k in range(a['count'])), t).reshape(-1, c).astype(float)


def local(nd):
    if 'matrix' in nd:
        return np.array(nd['matrix'], float).reshape(4, 4).T
    x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
    m = np.eye(4)
    m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(nd.get('scale', [1, 1, 1]))
    m[:3, 3] = nd.get('translation', [0, 0, 0])
    return m


world = {}


def walk(i, m):
    world[i] = m @ local(j['nodes'][i])
    for c in j['nodes'][i].get('children', []):
        walk(c, world[i])


for r in j['scenes'][0]['nodes']:
    walk(r, np.eye(4))
skin = j['skins'][0]
first = world[skin['joints'][0]] @ acc(skin['inverseBindMatrices']).reshape(-1, 4, 4)[0].T
back = np.linalg.inv(first)                      # (from the world, as the first bone stands in it, to the rod before its bones)
parts = {}
for i, nd in enumerate(j['nodes']):
    if 'mesh' not in nd:
        continue
    p = j['meshes'][nd['mesh']]['primitives'][0]
    at = p['attributes']
    m = np.eye(4) if 'skin' in nd else back @ world[i]
    P = (np.c_[acc(at['POSITION']), np.ones(j['accessors'][at['POSITION']]['count'])] @ m.T)[:, :3]
    N = acc(at['NORMAL']) @ np.linalg.inv(m[:3, :3])
    parts[nd['name']] = [P, N / np.linalg.norm(N, axis=1, keepdims=True), acc(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else np.zeros((len(P), 2)), acc(p['indices']).astype(int).reshape(-1, 3)]
rod, body, rotor, thread, crank = (parts[k] for k in ('Object_9', 'Object001_rod06_0', 'Rod02_rod06_0', 'Object002_RodThread_0', 'rod03_rod06_0'))
for k, v in parts.items():
    print(k, len(v[3]), v[0].min(0).round(1), v[0].max(0).round(1))
if '--look' in sys.argv:
    P = rod[0]
    for x0 in np.arange(-640, 140, 20):
        q = P[(P[:, 0] >= x0) & (P[:, 0] < x0 + 20)]
        if len(q):
            print(int(x0), len(q), 'y', q[:, 1].min().round(1), q[:, 1].max().round(1), 'z', q[:, 2].min().round(1), q[:, 2].max().round(1))

K = LONG / (rod[0][:, 0].max() - rod[0][:, 0].min())
AXIS, SEAT, UNDER = 25.15, 4.4, 8.0          # the rod's middle, where the reel's foot goes along it, and how far under the middle its seat is there
REEL = 0.75                                  # (a reel for a rod twice as thick, made to this one)


def thin(x):
    return np.interp(x, [-636, -40], [0.27, THIN])


def ours(P):
    return np.stack([-(P[:, 0] - SEAT), P[:, 1], -P[:, 2]], 1) * K


# the grip's own pieces turned half round, so its seat faces the side its rings are on
P, N, U, I = [v.copy() for v in rod]
grip = (P[I][..., 0] > -47).all(1)
own = np.zeros(len(P), bool)
own[I[grip].reshape(-1)] = True
P[own, 1:], N[own, 1:] = [2 * AXIS, 0] - P[own, 1:], -N[own, 1:]
rings = []
for x0, x1 in [(-660, -600), (-505, -465), (-350, -310), (-195, -155)]:
    q = P[(P[:, 0] > x0) & (P[:, 0] < x1)]
    q = q[q[:, 1] < q[:, 1].min() + 4.2]     # (the wire's round, the lowest of it)
    c = np.array([q[:, 0].mean(), (q[:, 1].min() + q[:, 1].max()) / 2, 0])
    rings.append([float(-(c[0] - SEAT) * K), float((c[1] - AXIS) * K * thin(c[0]))])
t = thin(P[:, 0])[:, None]
P[:, 1:] = (P[:, 1:] - [AXIS, 0]) * t
rod = [ours(P), N * [-1, 1, -1], U, I]
# the reel turned until its foot lies along the rod, and hung from its seat
a = np.radians(37.7)
R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
foot = np.array([27.5, 97.6, 0])
hang = lambda v: [ours(((v[0] - foot) @ R.T) * REEL + [SEAT, -UNDER * THIN + 0.4, 0]), (v[1] @ R.T) * [-1, 1, -1], v[2], v[3]]
body, rotor, thread, crank = map(hang, (body, rotor, thread, crank))
thread[2] = np.full_like(thread[2], 0.05)                 # (one white: it had no picture)
hub = crank[0][crank[0][:, 2] > crank[0][:, 2].max() - 0.028]
spool = thread[0]
q = crank[0]
print('scale', K, 'rod x', rod[0][:, 0].min().round(3), rod[0][:, 0].max().round(3), 'rings (x, y from the rod\'s middle, tip first)', np.round(rings, 4).tolist())
print('spool', spool.min(0).round(3), spool.max(0).round(3), 'crank', q.min(0).round(3), q.max(0).round(3), 'reel', body[0].min(0).round(3), body[0].max(0).round(3))


def obj(name, *list_):
    f, at = open(OUT / f'{name}.obj', 'w'), 1
    for P, N, U, I in list_:
        f.write(''.join(f'v {x:.6f} {y:.6f} {z:.6f}\n' for x, y, z in P) + ''.join(f'vt {u:.6f} {1 - v:.6f}\n' for u, v in U) + ''.join(f'vn {x:.5f} {y:.5f} {z:.5f}\n' for x, y, z in N))
        f.write(''.join('f ' + ' '.join(f'{v + at}/{v + at}/{v + at}' for v in t) + '\n' for t in I))
        at += len(P)


obj('rod', rod)
obj('reel', body, rotor, thread)
obj('crank', crank)
obj('reelfar', body, rotor, crank)        # (without the line wound on it: 3,608 triangles of coils, which keep the far levels from coming down)
m = j['materials'][1]['pbrMetallicRoughness']
img = lambda e: Image.open(io.BytesIO((lambda v: B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])(j['bufferViews'][j['images'][j['textures'][e['index']]['source']]['bufferView']]))).convert('RGB')
img(m['baseColorTexture']).save(OUT / 'rod_albedo.png')
o = np.asarray(img(m['metallicRoughnessTexture'])).copy()
o[..., 0] = 255
Image.fromarray(o).save(OUT / 'rod_orm.png')
if 'normalTexture' in j['materials'][1]:
    img(j['materials'][1]['normalTexture']).save(OUT / 'rod_normal.png')
