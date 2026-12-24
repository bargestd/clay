"""A source model's meshes, as it stands, into the game's space (models.json), for the steps after: work/<id>.npz
(positions, normals, uvs, triangles, each triangle's picture, the source rig's weights and bones) with its pictures as
PNG, and three square views on a grid of metres (work/<id>_side.png, _front.png, _top.png) to place the joints by.
  blender -b --factory-startup -P tools/animals/extract.py -- <id> ...
"""
import json, math, os, sys
import bpy, numpy as np
from mathutils import Matrix, Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
SRC = os.path.join(ROOT, 'pipeline/cache/animals'); WORK = os.path.join(SRC, 'work')
MODELS = json.load(open(os.path.join(ROOT, 'tools/animals/models.json')))

def load(mid):
    m = MODELS[mid]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, m['file']))
    for a in bpy.data.armatures:
        if 'turn' in m:   # the rest pose with some of its bones turned (a mouth closed): name: axis, degrees
            a.pose_position = 'POSE'; o = next(o for o in bpy.context.scene.objects if o.data == a); o.animation_data_clear()
            for b in o.pose.bones:
                b.matrix_basis = Matrix(); q = next((v for k, v in m['turn'].items() if b.name.startswith(k)), None)
                if q: b.matrix_basis = Matrix.Rotation(math.radians(q[1]), 4, q[0])
        elif m.get('rest'): a.pose_position = 'REST'
    if 'frame' in m: bpy.context.scene.frame_set(m['frame'])
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith('Icosphere')]
    hair = strands([o for o in obs if o.name.startswith(m['hair'])]) if 'hair' in m else cards([o for o in obs if any(s and s.name == m['cards'] for s in o.data.materials)], dg) if 'cards' in m else None
    if 'keep' in m:
        obs = [o for o in obs if any(k == o.name or o.name.startswith(k) or any(s and s.name == k for s in o.data.materials) for k in m['keep'])]
    P, N, UV, T, TM, W, bones, mats = [], [], [], [], [], [], [], []; own = {}
    base = 0
    for o in obs:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
        mw = np.array(e.matrix_world); nm = np.linalg.inv(mw[:3, :3]).T
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        cn = np.array([list(l.vector) for l in me.corner_normals], 'f4') @ nm.T
        cn /= np.linalg.norm(cn, axis=1, keepdims=True) + 1e-12
        uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        vi = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', vi)
        names = [g.name for g in o.vertex_groups]
        loc = {n: (bones.index(n) if n in bones else (bones.append(n) or len(bones) - 1)) for n in names}
        gw = [[(loc[names[g.group]], g.weight) for g in v.groups if g.weight > 1e-4 and g.group < len(names)] for v in o.data.vertices]
        # a corner a vertex, joined again where position, normal and uv agree
        key = np.round(np.hstack([co[vi] * 1e4 / max(1e-9, np.ptp(co, axis=0).max()), cn * 60, uv * 8192])).astype('i8')
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        own[o.name] = (base, base + len(first)); P.append(co[vi[first]]); N.append(cn[first]); UV.append(uv[first]); W += [gw[vi[f]] for f in first]
        lt = np.array([t.loops[:] for t in me.loop_triangles], 'i4'); T.append(inv[lt] + base); base += len(first)
        ml = [s for s in o.data.materials] or [None]
        for s in ml:
            if s not in mats: mats.append(s)
        TM.append(np.array([mats.index(ml[t.material_index]) for t in me.loop_triangles], 'i4'))
    P, N, UV, T, TM = map(np.concatenate, (P, N, UV, T, TM))
    # Blender (x, y, z up) to the game's animal: +Z ahead (Blender's -Y), +Y up, +X its left
    a = math.radians(m['yaw']); c, s = math.cos(a), math.sin(a)
    R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
    if m.get('flip'): R = np.diag([1, -1, -1]) @ R
    M = C @ R
    if 'align' in m:   # a rest pose lying any way round: its own bones say where ahead and down are
        arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE'); A = np.array(arm.matrix_world)
        at = lambda n: A[:3, :3] @ np.array(next(b for b in arm.data.bones if b.name.startswith(n)).head_local) + A[:3, 3]
        mid = lambda ns: np.mean([at(n) for n in ns], axis=0); al = m['align']
        f = mid(al['ahead'][1:]) - at(al['ahead'][0]); d = mid(al['down'][1]) - mid(al['down'][0])
        f /= np.linalg.norm(f); u = -(d - f * (d @ f)); u /= np.linalg.norm(u); M = np.array([np.cross(u, f), u, f])
        if al.get('over'): M = np.diag([1, -1, -1]) @ M   # (a bone space upside down against its mesh)
        if al.get('pitch'): a = math.radians(al['pitch']); M = np.array([[1, 0, 0], [0, math.cos(a), math.sin(a)], [0, -math.sin(a), math.cos(a)]]) @ M
    P = P @ M.T; N = N @ M.T; Q = P
    if 'eyes' in m: a, b = own[m['eyes']['object']]; Q = np.delete(P, np.s_[a:b], axis=0)   # (not yet in their sockets)
    o = np.array([(Q[:, 0].min() + Q[:, 0].max()) / 2, np.percentile(Q[:, 1], 0.05), (Q[:, 2].min() + Q[:, 2].max()) / 2])
    if hair is not None: hair = hair @ M.T - o
    return m, P - o, N, UV, T, TM, W, bones, mats, own, hair

def strands(obs):
    """the source's hairs (each a thin square tube of rings of four), as their middle lines of six points, root to tip"""
    P, T, b = [], [], 0
    for o in obs:
        me = o.data; c = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', c); mw = np.array(o.matrix_world)
        me.calc_loop_triangles(); T.append(np.array([x.vertices[:] for x in me.loop_triangles]) + b); P.append(c.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]); b += len(me.vertices)
    P, T = np.concatenate(P), np.concatenate(T)
    _, f, inv = np.unique(np.round(P * 2e4).astype('i8'), axis=0, return_index=True, return_inverse=True); P = P[f]; T = inv.reshape(-1)[T]
    e = np.concatenate([T[:, :2], T[:, 1:]]); l = np.arange(len(P))
    while True:
        lo = np.minimum(l[e[:, 0]], l[e[:, 1]]); q = l.copy(); np.minimum.at(q, e[:, 0], lo); np.minimum.at(q, e[:, 1], lo); q = q[q]
        if (q == l).all(): break
        l = q
    order = np.argsort(l, kind='stable'); out = []
    for v in np.split(order, np.flatnonzero(np.diff(l[order])) + 1):
        q = P[v]; d = np.linalg.svd(q - q.mean(0), full_matrices=False)[2][0]; d = d if d[2] < 0 else -d   # hair hangs: root first
        q = q[np.argsort((q - q.mean(0)) @ d)]; n = len(q) // 4
        r = np.stack([q[i * 4:i * 4 + 4].mean(0) for i in range(n)]); t = np.linspace(0, n - 1, 6)
        out.append(np.stack([np.interp(t, np.arange(n), r[:, a]) for a in range(3)], 1))
    return np.stack(out)

def cards(obs, dg, a_card=26):
    """a source whose hair is flat cards: lines read along each card's own picture (its v runs down the hair), as `strands` gives"""
    out = []; rng = np.random.default_rng(3)
    for o in obs:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); mw = np.array(e.matrix_world)
        c = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        vi = np.array([t.vertices[:] for t in me.loop_triangles]); li = np.array([t.loops[:] for t in me.loop_triangles])
        _, inv = np.unique(np.hstack([np.round(c[vi].reshape(-1, 3) / np.ptp(c, axis=0).max() * 1e5), np.round(uv[li].reshape(-1, 2) * 8192)]).astype('i8'), axis=0, return_inverse=True); T = inv.reshape(-1, 3)
        l = np.arange(T.max() + 1); g = np.concatenate([T[:, :2], T[:, 1:]])
        while True:
            lo = np.minimum(l[g[:, 0]], l[g[:, 1]]); q = l.copy(); np.minimum.at(q, g[:, 0], lo); np.minimum.at(q, g[:, 1], lo); q = q[q]
            if (q == l).all(): break
            l = q
        for r in np.unique(l):
            s = l[T[:, 0]] == r; A, U = c[vi[s]], uv[li[s]]; lo, hi = U.reshape(-1, 2).min(0), U.reshape(-1, 2).max(0)
            for u in lo[0] + (hi[0] - lo[0]) * (np.arange(a_card) + rng.random(a_card)) / a_card:
                p = []
                for v in np.linspace(lo[1] + 0.002, hi[1] - 0.002, 14):
                    d = U - [u, v]; w = np.stack([d[:, (k + 1) % 3, 0] * d[:, (k + 2) % 3, 1] - d[:, (k + 1) % 3, 1] * d[:, (k + 2) % 3, 0] for k in range(3)], 1); w /= np.where(abs(w.sum(1)) < 1e-12, 1e-12, w.sum(1))[:, None]
                    k = np.flatnonzero((w > -1e-3).all(1))
                    if len(k): p.append(w[k[0]] @ A[k[0]])
                if len(p) < 4: continue
                p = np.array(p); p = p if p[0, 2] > p[-1, 2] else p[::-1]; t = np.linspace(0, len(p) - 1, 6); out.append(np.stack([np.interp(t, np.arange(len(p)), p[:, a]) for a in range(3)], 1))
    print('  cards read as', len(out), 'hairs'); return np.stack(out)

def picture(mat, socket, out):
    if not mat or not mat.use_nodes: return None
    b = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b: seen, q = set(), [l.from_node for l in b.inputs[socket].links]
    elif socket == 'Base Color': seen, q = set(), [n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE'][:1]   # unlit: its one picture
    else: return None
    while q:
        n = q.pop()
        if n in seen: continue
        seen.add(n)
        if n.type == 'TEX_IMAGE' and n.image:
            im = n.image; im.file_format = 'PNG'; im.save_render(out) if False else im.save(filepath=out); return os.path.basename(out)
        q += [l.from_node for i in n.inputs for l in i.links]
    return None

def base_of(s):
    b = s and s.use_nodes and next((n for n in s.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    return list(b.inputs['Base Color'].default_value) if b else [1, 1, 1, 1]

def views(mid, P, T, scale):
    """square views on a grid: 10 cm lines (2 cm for the small)"""
    sc = bpy.context.scene
    for o in list(sc.objects): bpy.data.objects.remove(o)
    me = bpy.data.meshes.new('m'); me.from_pydata((P @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]).T).tolist(), [], T.tolist()); o = bpy.data.objects.new('m', me); sc.collection.objects.link(o)
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.show_cavity = True
    sc.render.resolution_x = sc.render.resolution_y = 1000
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    cd.type = 'ORTHO'; S = max(np.ptp(P[:, 2]), np.ptp(P[:, 1])) * 1.1; cd.ortho_scale = S; cd.clip_end = 100
    h = (P[:, 1].min() + P[:, 1].max()) / 2
    for name, loc, rot in (('side', (10, 0, h), (math.pi / 2, 0, math.pi / 2)), ('front', (0, -10, h), (math.pi / 2, 0, 0)), ('top', (0, 0, 10), (0, 0, 0))):
        cam.location = loc; cam.rotation_euler = rot; sc.render.filepath = os.path.join(WORK, f'{mid}_{name}.png'); bpy.ops.render.render(write_still=True)
    return S, h

for mid in sys.argv[sys.argv.index('--') + 1:]:
    m, P, N, UV, T, TM, W, bones, mats, own, hair = load(mid)
    # its size: the withers' height (or a bird's head's) from where the back stands over the front feet
    Q = P
    if 'eyes' in m: a, b = own[m['eyes']['object']]; Q = np.delete(P, np.s_[a:b], axis=0)
    top = Q[:, 1].max()
    if m['plan'] == 'quad':
        lo = Q[Q[:, 1] < 0.12 * top]; zf = np.median(lo[lo[:, 2] > np.median(lo[:, 2])][:, 2])
        near = Q[(abs(Q[:, 2] - zf + 0.04 * top) < 0.05 * top) & (abs(Q[:, 0]) < 0.12 * top)]; at = near[:, 1].max() if len(near) else top
    else: at = top
    if 'at' in m: at = m['at'] * top
    k = m['height'] / at; P = P * k
    if hair is not None: np.save(os.path.join(WORK, f'{mid}_hair.npy'), (hair * k).astype('f4'))
    if 'eyes' in m:   # the source's eyeballs, kept beside the model, into their sockets
        e = m['eyes']; a, b = own[e['object']]; q = P[a:b]
        for s, x in ((q[:, 0] > 0, 1), (q[:, 0] <= 0, -1)):
            c = (q[s].min(0) + q[s].max(0)) / 2; q[s] = (q[s] - c) * (e['size'] / np.ptp(q[s], axis=0).max()) + np.array(e['at']) * [x, 1, 1]
        P[a:b] = q
    os.makedirs(WORK, exist_ok=True)
    pics = [{k: picture(s, n, os.path.join(WORK, f'{mid}_{i}_{k}.png')) for k, n in (('color', 'Base Color'), ('normal', 'Normal'), ('rough', 'Roughness'))} | {'name': s.name if s else None,
            'base': base_of(s)} for i, s in enumerate(mats)]
    wi = np.zeros((len(P), 4), 'i4'); ww = np.zeros((len(P), 4), 'f4')
    for v, g in enumerate(W):
        for k, (b, x) in enumerate(sorted(g, key=lambda q: -q[1])[:4]): wi[v, k] = b; ww[v, k] = x
    S, h = views(mid, P, T, 1)
    np.savez_compressed(os.path.join(WORK, f'{mid}.npz'), pos=P.astype('f4'), nrm=N.astype('f4'), uv=UV, tri=T, mat=TM, wi=wi, ww=ww)
    json.dump({'bones': bones, 'pics': pics, 'view': [float(S), float(h)]}, open(os.path.join(WORK, f'{mid}.json'), 'w'))
    print('EXTRACT', mid, 'verts', len(P), 'tris', len(T), 'size', np.ptp(P, axis=0).round(3), 'mats', [(p['name'], p['color']) for p in pics])
