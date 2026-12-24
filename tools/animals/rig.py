"""The one skeleton put into each model at its own joints (joints.json), and the mesh hung on it by Blender's bone heat:
work/<id>_rig.npz (the extract's mesh at its size, four bones a vertex) and work/<id>_rig.json (the bones' heads, tails,
parents). A quadruped has 31 bones, a bird 22, in the order PLAN gives (wasm/accra-animals skel.rs has the same).
  blender -b --factory-startup -P tools/animals/rig.py -- <id> ...
"""
import json, os, sys
import bmesh, bpy, numpy as np
from mathutils import kdtree
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); WORK = os.path.join(ROOT, 'pipeline/cache/animals/work')
JO = json.load(open(os.path.join(ROOT, 'tools/animals/joints.json')))
QUAD = ['root', 'spine', 'chest', 'neck0', 'neck1', 'head', 'jaw', 'tail0', 'tail1', 'tail2', 'earL', 'earR'] + [f'{b}{s}' for s in 'LR' for b in ('scapula', 'humerus', 'radius', 'cannonF', 'hoofF')] + [f'{b}{s}' for s in 'LR' for b in ('femur', 'tibia', 'cannonH', 'hoofH')]
BIRD = ['root', 'chest', 'neck0', 'neck1', 'head', 'tail'] + [f'{b}{s}' for s in 'LR' for b in ('thigh', 'shank', 'tarsus', 'toes')] + [f'{b}{s}' for s in 'LR' for b in ('wing0', 'wing1', 'wing2')]

def joints(mid):
    j = JO[mid]; by = 1.0
    if 'same' in j: by = j['by']; j = JO[j['same']]
    return j, by

def skeleton(mid, P):
    j, by = joints(mid); H = np.ptp(P[:, 1]); mid3 = lambda q: np.array([0, q[0], q[1]]) * by
    m = [mid3(q) for q in j['mid']]; t = [mid3(q) for q in j['tail']]
    def side(q, wide=0.06):   # how far out the limb is there: the middle of the flesh on that side
        v = P[(P[:, 0] > 0.004 * H) & (abs(P[:, 1] - q[0] * by) < 0.03 * H) & (abs(P[:, 2] - q[1] * by) < wide * H)]
        return (v[:, 0].min() + v[:, 0].max()) / 2 if len(v) else None
    def limb(js, low):
        xs = [side(q) for q in js]; xl = np.median([x for x in xs[low:] if x is not None])
        return [np.array([xl if i >= low else xl * (0.95 if i == low - 1 else 0.85), q[0] * by, q[1] * by]) for i, q in enumerate(js)]
    B = {}   # name: head, tail, parent
    def chain(names, pts, par):
        for i, n in enumerate(names): B[n] = (pts[i], pts[i + 1], par if i == 0 else names[i - 1])
    mir = lambda pts: [p * [-1, 1, 1] for p in pts]
    if 'fore' in j:
        B['root'] = (m[0], m[1], None); B['spine'] = (m[1], m[2], 'root'); B['chest'] = (m[2], m[3], 'spine')
        chain(['neck0', 'neck1'], [m[3], m[4], m[5]], 'chest'); up = (m[7] - m[6]) * 0.25
        B['head'] = (m[5], m[5] * 0.45 + m[7] * 0.55 + [0, 0.02 * H, 0], 'neck1'); B['jaw'] = (m[6] - [0, 0.02 * H, 0], m[7] - [0, 0.045 * H, 0] - up, 'head')
        chain(['tail0', 'tail1', 'tail2'], t, 'root')
        top = P[(P[:, 1] > m[5][1]) & (P[:, 0] > 0.01 * H) & (P[:, 2] > m[3][2])]
        ear = top[top[:, 1].argmax()] if len(top) else m[5] + [0.03 * H, 0.06 * H, 0]
        base = m[5] * 0.5 + ear * 0.5; base[0] = ear[0] * 0.8
        if 'ear' in j: base, ear = (np.array(q) * by for q in j['ear'])   # (horns stand higher than the ears)
        for s, k in (('L', 1), ('R', -1)): B['ear' + s] = (base * [k, 1, 1], ear * [k, 1, 1], 'head')
        F, K = limb(j['fore'], 3), limb(j['hind'], 2)
        for s, f in (('L', lambda p: p), ('R', mir)):
            chain([b + s for b in ('scapula', 'humerus', 'radius', 'cannonF', 'hoofF')], f(F), 'chest')
            chain([b + s for b in ('femur', 'tibia', 'cannonH', 'hoofH')], f(K), 'root')
        order = QUAD
    else:
        B['root'] = (m[0], m[1], None); B['chest'] = (m[1], m[2], 'root'); chain(['neck0', 'neck1', 'head'], m[2:6], 'chest'); B['tail'] = (t[0], t[1], 'root')
        L = limb(j['leg'], 2); W = [np.array(q) * by for q in j['wing']]
        for s, f in (('L', lambda p: p), ('R', mir)):
            chain([b + s for b in ('thigh', 'shank', 'tarsus', 'toes')], f(L), 'root'); chain([b + s for b in ('wing0', 'wing1', 'wing2')], f(W), 'chest')
        order = BIRD
    return order, B, j

def seg(P, a, b):
    d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - (a + t[:, None] * d), axis=1)

for mid in sys.argv[sys.argv.index('--') + 1:]:
    z = np.load(os.path.join(WORK, f'{mid}.npz')); P = z['pos'].astype('f8'); T = z['tri']
    # specks floating off the body (the cat has one of 700 points under its belly): not the animal, and the heat fails on them
    kk = np.unique(np.round(P / np.ptp(P[:, 1]) * 20000).astype('i8'), axis=0, return_inverse=True)[1].reshape(-1); lt = kk[T]; lab = np.arange(kk.max() + 1); ee = np.concatenate([lt[:, :2], lt[:, 1:]])
    while True:
        lo = np.minimum(lab[ee[:, 0]], lab[ee[:, 1]]); q = lab.copy(); np.minimum.at(q, ee[:, 0], lo); np.minimum.at(q, ee[:, 1], lo); q = q[q]
        if (q == lab).all(): break
        lab = q
    vl = lab[kk]; keep = np.ones(len(T), bool)
    for r in np.unique(vl[T[:, 0]]):
        if np.ptp(P[vl == r], axis=0).max() < 0.012 * np.ptp(P[:, 1]): keep &= vl[T[:, 0]] != r; print('  speck left out', int((vl == r).sum()), P[vl == r].mean(0).round(3))
    used = np.zeros(len(P), bool); used[T[keep]] = True; new = np.cumsum(used) - 1; z = {'nrm': z['nrm'][used], 'uv': z['uv'][used], 'mat': z['mat'][keep]}; P = P[used]; T = new[T[keep]].astype('u4')
    if 'dock' in joints(mid)[0]: s = (abs(P[:, 0]) < 0.08) & (P[:, 1] > 1.09) & (P[:, 2] < -0.8); P[s, 2] = np.maximum(P[s, 2], joints(mid)[0]['dock'])   # (the stump the source's tail cards hide)
    order, B, j = skeleton(mid, P); H = np.ptp(P[:, 1]); inv = {n: i for i, n in enumerate(order)}
    G = lambda p: (float(p[0]), float(-p[2]), float(p[1]))   # to Blender
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # one skin: corners at one place joined, so the heat runs over it; made big, as the heat's solver fails on small ones
    k = np.round(P / H * 20000).astype('i8'); _, first, wi = np.unique(k, axis=0, return_index=True, return_inverse=True); wi = wi.reshape(-1); BIG = 2.0 / H
    t = wi[T]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    me = bpy.data.meshes.new('m'); me.from_pydata([G(P[f] * BIG) for f in first], [], t.tolist()); me.validate(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    ad = bpy.data.armatures.new('a'); a = bpy.data.objects.new('a', ad); bpy.context.scene.collection.objects.link(a)
    bpy.context.view_layer.objects.active = a; bpy.ops.object.mode_set(mode='EDIT')
    for n in order: e = ad.edit_bones.new(n); e.head = G(B[n][0] * BIG); e.tail = G(B[n][1] * BIG)
    bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); a.select_set(True); bpy.context.view_layer.objects.active = a
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    W = np.zeros((len(first), len(order)))
    names = {g.index: inv[g.name] for g in o.vertex_groups if g.name in inv}
    for v in o.data.vertices:
        for g in v.groups:
            if g.group in names: W[v.index, names[g.group]] = g.weight
    bad = W.sum(1) < 0.05
    if bad.any():   # what the heat did not reach (loose shells: eyes, claws): as the nearest skin that it did, else the nearest bone
        if (~bad).sum() > 50:
            kd = kdtree.KDTree(int((~bad).sum())); good = np.where(~bad)[0]
            for q, g in enumerate(good): kd.insert(P[first[g]], q)
            kd.balance()
            for v in np.where(bad)[0]: W[v] = W[good[kd.find(P[first[v]])[1]]]
        else:
            D = np.stack([seg(P[first], *B[n][:2]) for n in order], 1); W = (D <= D.min(1, keepdims=True)).astype('f8')
            if 'fore' in j:   # each limb takes only its own side, then all of it is let run along the skin, as the heat would
                for n in order:
                    if n[-1] in 'LR' and n[:3] != 'ear': D[P[first][:, 0] * (1 if n[-1] == 'L' else -1) < 0, inv[n]] = 9e9
                W = (D <= D.min(1, keepdims=True)).astype('f8')
            e = np.unique(np.sort(np.concatenate([t[:, :2], t[:, 1:], t[:, ::2]]), 1), axis=0); dg = np.bincount(e.reshape(-1), minlength=len(first))[:, None] + 1e-9
            for _ in range(24):
                N = np.zeros_like(W); np.add.at(N, e[:, 0], W[e[:, 1]]); np.add.at(N, e[:, 1], W[e[:, 0]]); W = 0.4 * W + 0.6 * N / dg
    P1 = P[first]
    if 'fore' in j:
        # a leg's bones hold only its own side below the belly, the jaw only the muzzle's under half
        for n in order:
            if n[-1] in 'LR' and n not in ('earL', 'earR'):
                s = 1 if n[-1] == 'L' else -1; W[(P1[:, 0] * s < -0.004 * H), inv[n]] = 0
    if 'ear' in j:   # what stands over or behind the ears is horn, and the head's
        top = max(B['earL'][0][1], B['earL'][1][1]) + 0.02 * H; horn = P1[:, 1] > top
        for n in ('earL', 'earR'): W[horn, inv['head']] += W[horn, inv[n]]; W[horn, inv[n]] = 0
    none = W.sum(1) < 0.02
    if none.any():   # (a bone of the other side was all it had)
        D = np.stack([seg(P1[none], *B[n][:2]) for n in order], 1); W[none] = np.exp(-(D - D.min(1, keepdims=True)) / (0.02 * H))
    if j.get('near'):   # a coarse mesh the heat leaks over: a bone holds only what is about as near to it as to the nearest one
        D = np.stack([seg(P1, *B[n][:2]) for n in order], 1); lo = D.min(1, keepdims=True); out = np.clip((D - 1.5 * lo - 0.05 * H) / (0.05 * H), 0, 1); W *= 1 - out
        for n in ('tail1', 'tail2'): W[P1[:, 2] > B['tail0'][0][2] - 0.02 * H, inv[n]] = 0
        z0 = W.sum(1) < 0.02; W[z0] = np.exp(-(D[z0] - lo[z0]) / (0.02 * H))
    if j.get('trunk'):   # the belly between the legs goes with the spine, not with whichever leg's bone the heat found nearest
        legs = [inv[n] for n in order if n[-1] in 'LR' and n[:3] != 'ear']; body = [inv[n] for n in ('root', 'spine', 'chest')]; u = np.clip((abs(P1[:, 0]) / H - 0.03) / 0.09, 0, 1); u = u * u * (3 - 2 * u)
        yk = np.clip((P1[:, 1] - 0.80 * B['radiusL'][0][1]) / (0.10 * H), 0, 1); f = 1 - yk * (1 - u); took = (W[:, legs] * (1 - f)[:, None]).sum(1); W[:, legs] *= f[:, None]
        D = np.stack([seg(P1 * [0, 0.2, 1], np.array(B[order[i]][0]) * [0, 0.2, 1], np.array(B[order[i]][1]) * [0, 0.2, 1]) for i in body], 1); g = np.exp(-(D / (0.10 * H)) ** 2) + 1e-9; W[:, body] += g / g.sum(1, keepdims=True) * took[:, None]
        e = np.unique(np.sort(np.concatenate([t[:, :2], t[:, 1:], t[:, ::2]]), 1), axis=0); dg = np.bincount(e.reshape(-1), minlength=len(first))[:, None] + 1e-9; k = (yk * (P1[:, 2] < B['neck0'][0][2]))[:, None] * 0.5
        for _ in range(int(j['trunk'])):
            N = np.zeros_like(W); np.add.at(N, e[:, 0], W[e[:, 1]]); np.add.at(N, e[:, 1], W[e[:, 0]]); W = W * (1 - k) + k * N / dg
    if j.get('stiff'):   # folded wings go with the body
        for s in 'LR':
            for w in ('wing0', 'wing1', 'wing2'): W[:, inv['chest']] += W[:, inv[w + s]]; W[:, inv[w + s]] = 0
    # loose shells wholly at the head (eyes, teeth, whiskers): held by it alone
    par = np.arange(len(first))
    e = np.concatenate([t[:, :2], t[:, 1:]])
    while True:
        lo = np.minimum(par[e[:, 0]], par[e[:, 1]]); q = par.copy(); np.minimum.at(q, e[:, 0], lo); np.minimum.at(q, e[:, 1], lo); q = q[q]
        if (q == par).all(): break
        par = q
    for r, c in zip(*np.unique(par, return_counts=True)):
        s = par == r
        if c < 0.12 * len(first) and W[s][:, [inv['head']] + ([inv['jaw']] if 'jaw' in inv else [])].sum() > 0.5 * W[s].sum(): W[s] = 0; W[s, inv['head']] = 1
    W /= W.sum(1, keepdims=True) + 1e-12
    bi = np.argsort(-W, axis=1)[:, :4]; bw = np.take_along_axis(W, bi, 1); bw /= bw.sum(1, keepdims=True) + 1e-12
    sc = j.get('scale', 1.0)
    np.savez_compressed(os.path.join(WORK, f'{mid}_rig.npz'), pos=(P * sc).astype('f4'), nrm=z['nrm'], uv=z['uv'], tri=T, mat=z['mat'], bi=bi[wi].astype('u1'), bw=bw[wi].astype('f4'))
    json.dump({'bones': order, 'head': [(B[n][0] * sc).round(5).tolist() for n in order], 'tail': [(B[n][1] * sc).round(5).tolist() for n in order], 'parent': [inv.get(B[n][2], -1) if B[n][2] else -1 for n in order]}, open(os.path.join(WORK, f'{mid}_rig.json'), 'w'))
    print('RIG', mid, 'bones', len(order), 'welded', len(first), 'unreached', int(bad.sum()), 'bound', {n: int((bi[:, 0] == inv[n]).sum()) for n in order})
