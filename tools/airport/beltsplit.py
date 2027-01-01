"""Kobina's baggage belt ("Baggage carousel bend - Free 3D Model" by Horrd, Sketchfab, CC BY 4.0), taken apart so that it can run: one plate, the bend's frame, a foot, a bolt, each a source for the
remesher (tools/models/stepdown.mjs), and the frame's own section, drawn out along the belt's straight sides.
   python -I tools/airport/beltsplit.py <bend.glb> pipeline/cache/airport/belt"""
import json, struct, sys
from pathlib import Path
import numpy as np
b = open(sys.argv[1], 'rb').read(); O = Path(sys.argv[2]); O.mkdir(parents=True, exist_ok=True); n = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + n]); d = b[28 + n:]
T = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(T[a['componentType']]); c = C[a['type']]; return np.ndarray((a['count'], c), t, d, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', t.itemsize * c), t.itemsize)).copy()
def mat(nd):
    if 'matrix' in nd: return np.array(nd['matrix']).reshape(4, 4).T
    m = np.eye(4); x, y, z, w = nd.get('rotation', [0, 0, 0, 1]); m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(nd.get('scale', [1, 1, 1])); m[:3, 3] = nd.get('translation', [0, 0, 0]); return m
P, F, base = [], [], 0
def walk(i, m):
    global base
    nd = j['nodes'][i]; m = m @ mat(nd)
    for p in j['meshes'][nd['mesh']]['primitives'] if 'mesh' in nd else []:
        v = acc(p['attributes']['POSITION']); P.append((np.c_[v, np.ones(len(v))] @ m.T)[:, :3]); F.append(acc(p['indices']).reshape(-1, 3).astype(int) + base); base += len(v)
    for c in nd.get('children', []): walk(c, m)
for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
P = np.vstack(P); F = np.vstack(F); _, first, w = np.unique((P * 20000).round().astype(int), axis=0, return_index=True, return_inverse=True); F = w.ravel()[F]; P = P[first]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
par = np.arange(len(P))
def find(a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
for t in F: a = find(t[0]); par[find(t[1])] = a; par[find(t[2])] = find(t[0])
g = np.array([find(x) for x in F[:, 0]]); pieces = []
for k in np.unique(g): f = F[g == k]; q = P[f].reshape(-1, 3); pieces.append((q.min(0), q.max(0), f))
near = lambda v, w: np.abs(np.asarray(v) - w).max() < 0.012
wall = [p for p in pieces if len(p[2]) > 2000]; under = [p for p in pieces if len(p[2]) > 400 and p[1][0] - p[0][0] > 2 and len(p[2]) <= 2000]; plates = [p for p in pieces if near(p[1][1], 0.644) and 0.05 < p[1][1] - p[0][1] < 0.06 and p[1][0] - p[0][0] < 1]
straight = [p for p in plates if near(p[1][0] - p[0][0], 0.719)]; row = sorted(p[0][2] for p in straight); print(len(wall), 'walls', len(under), 'under', len(plates), 'plates; those in line begin at', np.round(row, 3))
pl = min(straight, key=lambda p: p[0][2]); feet = [p for p in pieces if p[1][1] < 0.05]; foot = min(feet, key=lambda p: p[0][2] * 10 + p[0][0]); stem = [p for p in pieces if p[0][1] > 0.03 and p[1][1] < 0.105 and np.hypot(*((p[0] + p[1]) / 2 - (foot[0] + foot[1]) / 2)[[0, 2]]) < 0.03]
bolts = [p for p in pieces if len(p[2]) == 288]; print('small', sorted({(len(p[2]), round(float(p[0][1]),3), round(float(p[1][1]),3)) for p in pieces if len(p[2]) < 500})); bolt = min((p for p in bolts if p[0][0] > 1.27), key=lambda p: p[0][2])
# the bend's middle: where the walls leave the straight
V = P[np.unique(np.vstack([w[2] for w in wall]))]; O_ = max(wall, key=lambda p: np.ptp(P[p[2]].reshape(-1, 3)[:, 0])); q = P[np.unique(O_[2])]; q = q[(q[:, 1] > 0.3) & (q[:, 1] < 0.64)][:, [0, 2]]; best = (0,); rng = np.random.default_rng(1)
arc = q[(q[:, 0] > -0.3) & (q[:, 1] > -0.4)]
for _ in range(4000): # (the circle most of the outer wall's bend lies on)
    a = arc[rng.choice(len(arc), 3, replace=False)]; M = np.c_[2 * a, np.ones(3)]
    if abs(np.linalg.det(M)) < 1e-3: continue
    s = np.linalg.solve(M, (a ** 2).sum(1)); r = np.sqrt(max(s[2] + s[:2] @ s[:2], 0)); k = (np.abs(np.hypot(*(arc - s[:2]).T) - r) < 0.0015).sum()
    if k > best[0]: best = (k, s[:2], r)
c = best[1]; print('the bend turns about', c.round(4), 'at', round(float(best[2]), 4), 'by', best[0], 'of', len(arc), 'corners')
belt = (pl[0][0] + pl[1][0]) / 2; print('belt middle', round(float(belt), 4), 'radius', round(float(belt - c[0]), 4), 'ends', V.min(0).round(4), V.max(0).round(4))
def save(name, parts, f):
    I = np.vstack([p[2] for p in parts]); u, inv = np.unique(I, return_inverse=True); q = f(P[u]).astype('<f4'); I = inv.reshape(-1, 3); q3 = np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1).astype('<f4')
    # (its triangles apart, with a corner of the picture each: there is no picture, only a grey)
    t = q3[I].reshape(-1, 3); uv = np.tile(np.array([[.2, .2], [.8, .2], [.2, .8]], '<f4'), (len(I), 1)); (O / f'{name}_src.bin').write_bytes(b'ACM0' + struct.pack('<II', len(t), len(I)) + t.tobytes() + uv.tobytes() + np.arange(len(t), dtype='<u4').tobytes() + np.zeros(len(I), '<u4').tobytes())
    for t_, c_ in (('albedo', [150, 150, 150, 255]), ('normal', [128, 128, 255, 255]), ('orm', [255, 140, 0, 255])): (O / f'{name}_{t_}0.rgba').write_bytes(bytes(c_) * 16)
    (O / f'{name}_src.json').write_text(json.dumps({'triangles': len(I), 'materials': [{'albedo': [4, 4], 'normal': [4, 4], 'orm': [4, 4]}]})); print(name, len(I), 'triangles', q.min(0).round(3), q.max(0).round(3))
mz = (pl[0][2] + pl[1][2]) / 2; save('plate', [pl], lambda v: np.stack([v[:, 0] - belt, mz - v[:, 2], v[:, 1]], 1))
save('bend', wall + under, lambda v: np.stack([v[:, 2] - c[1], v[:, 0] - c[0], v[:, 1]], 1))
fm = (foot[0] + foot[1]) / 2; save('foot', [foot] + stem, lambda v: np.stack([v[:, 0] - fm[0], fm[2] - v[:, 2], v[:, 1]], 1))
bm = (bolt[0] + bolt[1]) / 2; save('bolt', [bolt], lambda v: np.stack([v[:, 0] - bolt[0][0], bm[2] - v[:, 2], v[:, 1] - bm[1]], 1))
# the section, across from the belt's middle and up
z0 = -0.9; loops = []
for p in wall + under:
    seg = {}; 
    for t in p[2]:
        q = P[t]; s = q[:, 2] - z0; pts = []
        for a in range(3):
            b_ = (a + 1) % 3
            if (s[a] < 0) != (s[b_] < 0): k = s[a] / (s[a] - s[b_]); v = q[a] + k * (q[b_] - q[a]); pts.append(((v[0] - belt).round(5), v[1].round(5)))
        if len(pts) == 2 and pts[0] != pts[1]: seg.setdefault(pts[0], []).append(pts[1]); seg.setdefault(pts[1], []).append(pts[0])
    left = set(seg)
    while left:
        a = left.pop(); L = [a]; prev = None
        while True:
            nx = [q for q in seg[L[-1]] if q != prev and (q in left)]
            if not nx: break
            prev = L[-1]; L.append(nx[0]); left.discard(nx[0])
        if len(L) > 3:
            q = np.array(L); keep = True
            while keep: # (points on a straight line go)
                keep = False
                for i in range(len(q)):
                    u, v, w_ = q[i - 1], q[i], q[(i + 1) % len(q)]; l = np.hypot(*(w_ - u))
                    if len(q) > 4 and abs((w_[0] - u[0]) * (v[1] - u[1]) - (w_[1] - u[1]) * (v[0] - u[0])) / max(l, 1e-9) < 0.0006: q = np.delete(q, i, 0); keep = True; break
            x, y = q.T
            if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() < 0: q = q[::-1]
            loops.append(q.round(5).tolist()); print('a loop of', len(q), q.min(0).round(3), q.max(0).round(3))
fx = sorted({round(float((p[0][0] + p[1][0]) / 2 - belt), 3) for p in feet if p[0][2] < -1.1}); bx = [[round(float((p[0][0] + p[1][0]) / 2 - belt), 4), round(float((p[0][1] + p[1][1]) / 2), 4), round(float((p[0][2] + p[1][2]) / 2), 4)] for p in bolts]
tr = lambda p: [round(float((p[0][2] + p[1][2]) / 2 - c[1]), 4), round(float((p[0][0] + p[1][0]) / 2 - c[0]), 4), round(float((p[0][1] + p[1][1]) / 2), 4)]
(O / 'belt.json').write_text(json.dumps({'radius': float(belt - c[0]), 'end': float(c[1] - V[:, 2].min()), 'end2': float(c[0] - V[:, 0].min()), 'loops': loops, 'feet_across': fx, 'feet': [tr(p) for p in feet], 'bolts': [tr(p) for p in bolts], 'row': [float(v) for v in row]})); print('feet', [tr(p) for p in feet], 'bolts', len(bolts), [tr(p) for p in bolts][:30])
