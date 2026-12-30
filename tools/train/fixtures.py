"""The station's toilets and ticket machines from Kobina's own models (his drive), made ready for his remesher: each part cut out of its file, in metres, y up, its front to +z and
the wall behind it at z 0. tools/models/source.py and stepdown.mjs go on from there, and tools/train/fixpack.py puts the steps chosen into wasm/accra-train/src/fix.bin.

  python -I tools/train/fixtures.py <folder the archives were opened in> <out folder> <the tap's glb> <folder the accessories were opened in>

From: Ravak's wall-hung toilet set (bowl, seat, flush plate, roll holder), "500-780-01-2" (basin), "Square bathroom faucet" (Deltahedra, CC BY 4.0), a concealed urinal, FunderMax's
sanitary partition (its lock), "Public toilet accessories set 151" (soap, towels, bin; the hand drier is the towels' case on a base of ours). The licences of all but the tap are still to be confirmed (docs/worklog/train-session.md)."""
import json
import struct
import sys
from pathlib import Path
import numpy as np

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)


def obj(p):
    v, f = [], []
    for l in open(SRC / p):
        if l.startswith('v '):
            v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '):
            q = [int(t.split('/')[0]) for t in l.split()[1:]]
            q = [k - 1 if k > 0 else len(v) + k for k in q]
            f += [(q[0], q[j], q[j + 1]) for j in range(1, len(q) - 1)]
    return np.array(v)[np.array(f)]


def glb(p):
    b = open(p, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, d = json.loads(b[20:20 + n]), b[28 + n:]
    def acc(i):
        a = j['accessors'][i]; w = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]; c = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        return np.frombuffer(d, t, a['count'] * c, w.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
    out = []
    def go(k, m):
        q = j['nodes'][k]; l = np.eye(4)
        if 'matrix' in q: l = np.array(q['matrix'], float).reshape(4, 4).T
        else:
            x, y, z, w = q.get('rotation', [0, 0, 0, 1]); s = np.array(q.get('scale', [1, 1, 1]), float)
            l[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * s
            l[:3, 3] = q.get('translation', [0, 0, 0])
        m = m @ l
        if 'mesh' in q:
            for e in j['meshes'][q['mesh']]['primitives']:
                v = acc(e['attributes']['POSITION']) @ m[:3, :3].T + m[:3, 3]; out.append(v[acc(e['indices']).reshape(-1, 3)])
        for c in q.get('children', []): go(c, m)
    for k in j['scenes'][j.get('scene', 0)]['nodes']: go(k, np.eye(4))
    return np.concatenate(out)


def box(t, lo, hi):
    c = t.mean(1)
    return t[((c >= lo) & (c <= hi)).all(1)]


def put(name, t, way=np.eye(3), scale=1., at=(0, 0, 0)):
    """`way`: its rows are our x, y and z in the file's own axes"""
    way = np.array(way, float); assert np.linalg.det(way) > 0
    t = t @ way.T * scale + np.array(at)
    t = t[np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-13]
    u, i = np.unique(np.round(t.reshape(-1, 3), 6), axis=0, return_inverse=True)
    f = i.reshape(-1, 3) + 1
    (OUT / f'{name}.obj').write_text(''.join('v %.6f %.6f %.6f\n' % tuple(v) for v in u) + 'vt 0.5 0.5\n' + ''.join('f %d/1 %d/1 %d/1\n' % tuple(q) for q in f))
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); n = np.unique(e, axis=0, return_counts=True)[1]
    print(f'{name:8} {len(f):7} triangles, {int((n == 1).sum())} open edges, box', np.round(u.min(0), 3), np.round(u.max(0), 3))


INF = 1e9
far = lambda **k: ([k.get('x0', -INF), k.get('y0', -INF), k.get('z0', -INF)], [k.get('x1', INF), k.get('y1', INF), k.get('z1', INF)])
mm, mid = .001, (.9014, 0, .2651)
# the pan hangs 70 mm off the floor, its rim at 415
put('pan', obj('ravak/model_2.obj'), scale=mm, at=(mid[0], .07, mid[2]))
put('seat', box(obj('ravak/model_4.obj'), *far(x1=-650)), scale=mm, at=(mid[0], .07, mid[2]))
put('flush', box(obj('ravak/model_1.obj'), *far(x1=-700)), scale=mm, at=(.90274, -.8519, .2651))
h = box(obj('ravak/model_0.obj'), *far(x0=190, x1=420, y0=420, y1=680)); put('holder', h, scale=mm, at=(-.294, -.55, .2651))
put('paper', np.concatenate([obj('ravak/model_12.obj'), obj('ravak/model_13.obj')]), scale=mm, at=(-.294, -.55, .2651))
put('basin', obj('n500/model_0.obj'), at=(0, -.8504, 0))
put('tap', glb(sys.argv[3]), way=[[0, 0, -1], [0, 1, 0], [1, 0, 0]], scale=.62)
put('urinal', obj('urinal/model_0.obj'), way=[[1, 0, 0], [0, 0, 1], [0, -1, 0]], scale=.262, at=(1.2233 * .262, -1.2189 * .262, -.7271 * .262))
L = far(x0=-760, x1=-600, y0=1000, y1=1180, z0=600, z1=780); c = (.69065, -1.07226, -.734)
put('lockin', box(obj('funder/model_3.obj'), *L), scale=mm, at=c)
put('lockout', box(obj('funder/model_4.obj'), *L), scale=mm, at=c)
put('slot', np.concatenate([box(obj('funder/model_18.obj'), *L), box(obj('funder/model_19.obj'), *L)]), scale=mm, at=c)


# -- soap, paper towels, a bin, and a hand drier made of the towels' own case (Kobina, 30 Dec 2026). The file has them on one board, with a few stray triangles from one to another: only what lies wholly in a
# piece's own box is taken; their makers' marks, the roll inside and its frame are left out
A = Path(sys.argv[4])


def kept(k, x0, x1, y0, y1, z0=-INF):
    v, f = [], []
    for l in open(A / f'model_{k}.obj'):
        if l[:2] == 'v ':
            v.append(l.split()[1:4])
        elif l[:2] == 'f ':
            q = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]; f += [(q[0], q[j], q[j + 1]) for j in range(1, len(q) - 1)]
    t = np.array(v, float)[np.array(f)]
    return t[((t[:, :, 0] > x0) & (t[:, :, 0] < x1) & (t[:, :, 1] > y0) & (t[:, :, 1] < y1) & (t[:, :, 2] > z0)).all(1)]


S = dict(scale=mm, at=(.1989, -.7869, .1261))
put('soapcase', kept(1, -262, -135, 780, 1075), **S); put('soapbase', kept(2, -262, -135, 780, 1075), **S)
D = dict(scale=mm, at=(.0006, -.4061, .128)); case = kept(1, -185, 185, 365, 665)
put('towelcase', case, **D); put('towelbase', kept(2, -185, 185, 365, 665), **D); put('sheet', kept(3, -185, 185, 365, 432), **D)
base = kept(2, -185, 185, 365, 665); put('drylid', base[(base[:, :, 1] > 644).all(1)], **D)
B = dict(scale=mm, at=(-.0827, 0, .1287)); put('bincase', kept(0, -8, 175, -2, 270), **B); put('binbase', kept(2, -8, 175, -2, 270), **B)
# (the drier's: the outline of the case's foot, closed at the back, taken down 26 mm and in at the bottom, and shut)
p = case.reshape(-1, 3); p = p[p[:, 1] < p[:, 1].min() + 6][:, [0, 2]]; p = np.unique(np.round(np.concatenate([p, [[p[:, 0].min() + 6, -126], [p[:, 0].max() - 6, -126]]]), 1), axis=0)
h = []
for way in (p, p[::-1]):
    q = []
    for a in way:
        while len(q) > 1 and (q[-1] - q[-2])[0] * (a - q[-2])[1] - (q[-1] - q[-2])[1] * (a - q[-2])[0] <= 0: q.pop()
        q.append(a)
    h += q[:-1]
h = np.array(h); mid2 = (h.min(0) + h.max(0)) / 2; y = case[:, :, 1].min()
rings = [np.c_[(h - mid2)[:, 0] * a + mid2[0], np.full(len(h), y + b), (h - mid2)[:, 1] * c + mid2[1]] for a, b, c in ((.985, 6, .97), (.985, -14, .97), (.97, -21, .93), (.94, -24, .86))]
t = []
for r, s2 in zip(rings, rings[1:]):
    for i in range(len(h)):
        j = (i + 1) % len(h); t += [(r[i], s2[j], r[j]), (r[i], s2[i], s2[j])]
r = rings[-1]; t += [(r[0], r[j], r[j + 1]) for j in range(1, len(h) - 1)]
t = np.array(t); c = t.mean((0, 1)); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
if ((t.mean(1) - c) * n).sum() < 0: t = t[:, [0, 2, 1]]
put('drybase', t, scale=mm, at=(.0006, -.4031, .128))
