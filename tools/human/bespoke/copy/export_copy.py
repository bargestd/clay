# The Blender model's garments copied for Adam's packer: each one's pieces as made (their subdivision off, the
# solidify's thickness noted for the packer to give them back), thinned to the editor's and the close level's budgets,
# carried onto a reference body by the registration (reg.py), in Adam's frame (Y up, the front +Z).
#   blender -b <wip.blend> --python export_copy.py -- <garment id> <reg.npz> <body.obj> <out.json> [scale]
import bpy, numpy as np, sys, json, re, math, os
from mathutils import Vector
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
sys.stdout.reconfigure(line_buffering=True)
sys.dont_write_bytecode = True  # (its own modules imported beside it, no __pycache__ left in the tree)

argv = sys.argv[sys.argv.index('--') + 1:]
gid, reg_npz, body_obj, out_json = argv[:4]
SCALE = float(argv[4]) if len(argv) > 4 else 1.0

GARMENTS = {
    'police-shirt-gd': ('Field', 'shirt'), 'police-shirt-gd-office': ('Office', 'shirt'),
    'police-shirt-gd-out': ('Field_Untucked', 'shirt'), 'police-shirt-gd-office-out': ('Office_Untucked', 'shirt'),
    'police-shirt-buttoned': ('Buttoned_Tucked', 'shirt'), 'police-shirt-buttoned-out': ('Buttoned_Untucked', 'shirt'),
    'police-shirt-concealed': ('Concealed_Tucked', 'shirt'), 'police-shirt-concealed-out': ('Concealed_Untucked', 'shirt'),
    'police-trousers-field': ('Field', 'trousers'), 'police-trousers-field-plain': ('Field_Untucked', 'trousers'),
    'police-trousers-office': ('Office', 'trousers'), 'police-trousers-office-plain': ('Office_Untucked', 'trousers'),
}
layer, kind = GARMENTS[gid]
SKIP = re.compile(r'Mannequin|Studio|Lanyard|TShirt|Beret|CapBadge|Boot|Shoe_|Sock_._Office|_sim_|Topstitch|Stitch|Emb_')
WANT = re.compile(r'^(SHIRT|BUTTONS)') if kind == 'shirt' else re.compile(r'^(TROUSER|BELT)')

# the editor level's triangles a piece (one face of it; its thickness doubles it and adds its rim), the close level's
# a share of them. The main cloth's: the rest of the budget
EDITOR = [
    (r'GPS_Shirt_Collar', 520), (r'Placket', 300), (r'ChestPocket', 150), (r'ChestFlap', 90), (r'LowerPocket', 140),
    (r'LowerFlap', 80), (r'LowerGusset', 50), (r'Cuff_', 300), (r'SleeveTabUnder', 90), (r'SleeveTab_', 150),
    (r'SleevePlacket', 50), (r'Epaulette_', 70), (r'FlagPatch', 300), (r'ChestZip_._tape', 40), (r'ChestZip_._teeth', 70),
    (r'Waistband', 90), (r'BeltTab_T', 60), (r'BackWelt', 60), (r'PocketLip', 50), (r'CargoPocket', 160),
    (r'CargoFlap', 90), (r'CargoGusset', 60), (r'Belt_Strap', 420), (r'Sock_', 300),
]
MAIN = {'shirt': 4300, 'trousers': 4400}
CLOSE = 0.55

scene = bpy.context.scene
vl = scene.view_layers[layer]
def visible_collections(lc, out):
    if lc.exclude or lc.hide_viewport: return
    out.add(lc.collection.name)
    for c in lc.children: visible_collections(c, out)
cols = set(); visible_collections(vl.layer_collection, cols)
keep = []
for o in bpy.data.objects:
    if o.type != 'MESH' or SKIP.search(o.name) or o.hide_render: continue
    oc = [c.name for c in o.users_collection if c.name in cols]
    if not oc or not any(WANT.search(c) for c in oc): continue
    keep.append(o)
names = {o.name for o in keep}
for o in list(bpy.data.objects):
    if o.name not in names: bpy.data.objects.remove(o, do_unlink=True)
print(gid, layer, 'pieces', len(keep))

def role(n):
    if re.match(r'GPS_(Shirt|Trousers)_(GD|Buttoned|Concealed|Field|Office)', n): return 'main'
    if 'Buckle' in n: return 'buckle'
    if re.search(r'Button_', n): return 'button'
    if re.search(r'_pull_|_slider_', n): return 'hardware'
    if '_teeth_' in n: return 'teeth'
    if '_tape_' in n: return 'zip'
    if 'Belt_Strap' in n: return 'belt'
    if 'FlagPatch' in n: return 'flag'
    if 'Sock_' in n: return 'sock'
    return 'part'

# (the main cloth first: the women's bridge is read off it before the pieces on it are moved)
keep.sort(key=lambda o: 0 if role(o.name) == 'main' else 1)
# the women's shirts span the hollow under the bust (bridge.py): tucked, down to the waist; worn out, to the hem
sys.path.insert(0, __import__('os').path.dirname(__file__))
from bridge import bridge
from ease import ease
EPS = float(__import__("os").environ.get("COPY_EPS", "0.0055"))  # (the regular fit template's ε, 5 mm, and a margin)
from sleeve import sleeve_ends
LM = json.load(open(body_obj[:-4] + '.json'))['landmarks']
BRIDGE = 'women' in reg_npz and kind == 'shirt'

# ---------------------------------------------------------------- the move onto the body
reg = np.load(reg_npz); src, dst = reg['src'], reg['dst']; DSP = dst - src
# (a shirt is carried by the mannequin's torso alone: below the crotch, 0.815 m, reg.py moves the legs along their own
# chains, and a worn-out hem hanging there took the thighs' moves. Between the legs they pull apart, and the placket's
# foot was dragged 27 mm sideways, kinked, its hem jagged. The hem hangs from the torso)
use = np.nonzero(src[:, 2] > 0.81)[0] if kind == 'shirt' else np.arange(len(src))
src, DSP = src[use], DSP[use]
kd = KDTree(len(src))
for i, p in enumerate(src): kd.insert(p, i)
kd.balance()
# (the registration's moves averaged over 3 cm, its 96 nearest points: over 1.5 cm and 24 points its own wobble, a
# millimetre or two every few centimetres, bent the model's straight edges into waves, the pockets' twice as wavy as
# the model's. Kobina, 29 Nov: "full of crooked and wavy lines where they are supposed to be straight"). The pieces
# are evened since (even), so this now shapes only the main cloth. The women's shirts keep 1.5 cm and 24 over the
# bust: there the wider average drew the cloth in round the bust's sides, 4 to 7 mm, and the chest pockets on it read
# as pillows. Below the waist they take 3 cm and 96 too (the narrow carry's wobble came up through a worn-out shirt's
# hip pockets, jagged under their flaps, 30 Nov), the two blended between the model's 1.00 and 1.10 m (its chest
# pockets' feet at 1.14, its hip pockets' tops at 0.97)
CARRY_SIGMA, CARRY_K = 0.03, 96
BUST_SIGMA, BUST_K, BUST_Z = 0.015, 24, (1.00, 1.10)
def carry(P):
    out = np.empty_like(P)
    for i, g in enumerate(P):
        res = kd.find_n(g, CARRY_K)
        d = np.array([r[2] for r in res]); ix = np.array([r[1] for r in res])
        w = np.exp(-(d * d - d[0] * d[0]) / (2 * CARRY_SIGMA ** 2))
        m = (DSP[ix] * w[:, None]).sum(0) / w.sum()
        if BRIDGE:
            t = float(np.clip((g[2] - BUST_Z[0]) / (BUST_Z[1] - BUST_Z[0]), 0, 1)); t = t * t * (3 - 2 * t)
            if t > 0:
                db, ib = d[:BUST_K], ix[:BUST_K]
                wb = np.exp(-(db * db - db[0] * db[0]) / (2 * BUST_SIGMA ** 2))
                m = (1 - t) * m + t * (DSP[ib] * wb[:, None]).sum(0) / wb.sum()
        out[i] = g + m
    return out

def even(P, Q):
    """a piece's move made one smooth move: the carried moves (Q - P) fitted, over the piece, by an affine map (a piece
    within 8 cm: a straight edge stays straight, a right angle square) or a quadratic one (a longer piece, a placket,
    a collar, a cuff, the belt: it bends only as the body under it does)"""
    c = P.mean(0); X = P - c; sc = max(float(np.abs(X).max()), 1e-6); X = X / sc
    ext = float((P.max(0) - P.min(0)).max())
    cols = [np.ones(len(P)), X[:, 0], X[:, 1], X[:, 2]]
    if ext >= 0.08: cols += [X[:, 0] ** 2, X[:, 1] ** 2, X[:, 2] ** 2, X[:, 0] * X[:, 1], X[:, 1] * X[:, 2], X[:, 2] * X[:, 0]]
    A = np.stack(cols, 1); co = np.linalg.lstsq(A, Q - P, rcond=None)[0]
    return P + A @ co
def kabsch(A, B):
    ca, cb = A.mean(0), B.mean(0)
    H = (A - ca).T @ (B - cb); U, S, Vt = np.linalg.svd(H)
    d = np.sign(np.linalg.det(Vt.T @ U.T)); Rm = Vt.T @ np.diag([1, 1, d]) @ U.T
    return Rm, ca, cb
def ours(P): return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
def ours_v(v): return [v[0], v[2], -v[1]]

BV, BT = [], []
for line in open(body_obj):
    if line.startswith('v '):
        x, y, z = map(float, line.split()[1:4]); BV.append((x, -z, y))
    elif line.startswith('f '): BT.append([int(t.split('/')[0]) - 1 for t in line.split()[1:4]])
body = BVHTree.FromPolygons([Vector(v) for v in BV], BT)
_t = body.find_nearest(Vector((0.0, -0.5, 1.3)))
assert _t[1].dot(Vector((0.0, -0.5, 1.3)) - _t[0]) > 0, 'the body faces in'

# the knees on the model: the top of the reference's shin regions, where the registration carried the mannequin's
# points (the model's frame, Z up), for the trousers' split (knee_split)
REGION = np.array(json.load(open(body_obj[:-4] + '.json'))['region'])
SHIN = [12, 13]  # (shin.L, shin.R: reg.py's NAMES)
def _knee_z():
    s_all, d_all, zs = reg['src'], reg['dst'], []
    BVa = np.array(BV)
    for r in SHIN:
        shin = BVa[REGION == r]
        top = shin[shin[:, 2] > np.percentile(shin[:, 2], 97)].mean(0)
        zs.append(float(s_all[np.argsort(np.linalg.norm(d_all - top, axis=1))[:30]][:, 2].mean()))
    return float(np.mean(zs))
KNEE_Z = _knee_z()
# the trousers' cloth cut across the leg this far either side of the knee (m), a ring every KNEE_STEP at the editor
# and the close level (m). The decimate thins the band first: the rest of the cloth weighs KNEE_THIN less in its
# vertex group (Blender's collapse leaves a point of weight 0 alone, and a few hundredths decide what goes first), so
# the band's strips are fewer before the rings cross them
KNEE_BAND, KNEE_STEP, KNEE_THIN = 0.12, (0.02, 0.03), 0.02
# (the office trousers only: straight legs, thinned to long strips over the knee. The field trousers, ringed, came to
# 13,500 triangles of their 10,000, and held to it their cloth was thinned to 0.39 of its scale)
KNEE_RINGS = {'police-trousers-office', 'police-trousers-office-plain'}

# ---------------------------------------------------------------- each piece at a level
vl.update()
dg = vl.depsgraph
assert dg is not None, f'no depsgraph for {layer}'
SOLID = {}
def knee_split(me, Mw, full, step):
    """the decimated cloth cut across the knees: rings every `step` (m) through KNEE_BAND either side of them, each new
    point laid on the piece as made (`full`, a BVH of it in the world). The decimate keeps the cloth where it curves at
    rest, and a straight trouser leg is near flat along it: over the office trousers' knee it left strips 5 to 17 cm
    long (47 mm the median edge), and a knee bent past 90 degrees came 22 mm through them, between the cloth's points.
    Split edge by edge, each split's new edge to the strip's far corner was long again: 3,400 points; ringed as the
    decimate left it, 2,000 (the strips 5 mm apart round the leg), and 1,200 with the band thinned first. A new mesh"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bm.transform(Mw)
    n0, k = len(bm.verts), int(KNEE_BAND / step)
    for i in range(-k, k + 1):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=0.15 * step, plane_co=(0.0, 0.0, KNEE_Z + i * step), plane_no=(0.0, 0.0, 1.0))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.verts.index_update()
    added = 0
    for v in bm.verts:
        if v.index < n0: continue
        hit = full.find_nearest(v.co)
        if hit[0] is not None: v.co = hit[0]
        added += 1
    bm.transform(Mw.inverted())
    out = bpy.data.meshes.new('knee_split'); bm.to_mesh(out); bm.free()
    print('  knee rings', 2 * k + 1, 'at', round(KNEE_Z, 3), 'every', step, 'added', added, 'points')
    return out

def made_uv(me, Mw):
    """the piece as made, for uv_from: its triangles in the world with their corners' UVs, grouped by UV island (the
    triangles joined across an edge whose two ends have the same UVs on both sides), a BVH of each island and of all"""
    me.calc_loop_triangles()
    uvl = me.uv_layers.get('UVMap') or (me.uv_layers[0] if len(me.uv_layers) else None)
    if uvl is None: return None
    P = [Mw @ v.co for v in me.vertices]
    T = [t.vertices[:] for t in me.loop_triangles]
    U = [[Vector((*uvl.data[l].uv, 0.0)) for l in t.loops] for t in me.loop_triangles]
    key = lambda u: (round(u.x, 6), round(u.y, 6))
    parent = list(range(len(T)))
    def root(i):
        while parent[i] != i: parent[i] = parent[parent[i]]; i = parent[i]
        return i
    edge = {}
    for f, (t, u) in enumerate(zip(T, U)):
        for k in range(3):
            a, b = t[k], t[(k + 1) % 3]
            e = (min(a, b), max(a, b)); side = {a: key(u[k]), b: key(u[(k + 1) % 3])}
            if e in edge:
                g, other = edge[e]
                if other == side: parent[root(f)] = root(g)
            else: edge[e] = (f, side)
    groups = {}
    for f in range(len(T)): groups.setdefault(root(f), []).append(f)
    isl = [0] * len(T); trees = []
    for n, fs in enumerate(groups.values()):
        for f in fs: isl[f] = n
        trees.append((BVHTree.FromPolygons(P, [T[f] for f in fs]), fs))
    return dict(P=P, T=T, U=U, isl=isl, trees=trees, all=BVHTree.FromPolygons(P, T))

def uv_from(me, Mw, made):
    """each corner's UV taken from the piece as made, where its point lies on it: the island under the face's middle,
    the point's nearest place on that island, its triangle's UVs there. Thinned with the knees' vertex group, Blender's
    collapse sheared the UVs along the whole leg (a camo's patches drawn out into zigzags), and the rings' points were
    moved onto the cloth after their UVs were cut"""
    if made is None: return
    uvl = me.uv_layers.get('UVMap') or (me.uv_layers[0] if len(me.uv_layers) else None)
    if uvl is None: return
    from mathutils.geometry import barycentric_transform
    P, T, U = made['P'], made['T'], made['U']
    W = [Mw @ v.co for v in me.vertices]
    for p in me.polygons:
        c = sum((W[v] for v in p.vertices), Vector()) / len(p.vertices)
        hit = made['all'].find_nearest(c)
        if hit[2] is None: continue
        tree, fs = made['trees'][made['isl'][hit[2]]]
        for l in p.loop_indices:
            q = W[me.loops[l].vertex_index]
            h = tree.find_nearest(q)
            if h[2] is None: continue
            f = fs[h[2]]; a, b, d = (P[i] for i in T[f])
            uv = barycentric_transform(h[0], a, b, d, *U[f])
            uvl.data[l].uv = (uv.x, uv.y)

# the pieces the main cloth is tucked under (tuck), as laid
UNDER = re.compile(r'Shirt_Collar|Cuff_|ChestZip_._tape|Placket|ChestPocket|ChestFlap|LowerPocket|LowerFlap|LowerGusset|'
                   r'Epaulette_|SleeveTab_|BackWelt|PocketLip|BeltTab_T|CargoPocket|CargoFlap|CargoGusset|Sock_')

def grid_of(me):
    """a piece made as one grid of quads (four corners of two edges, every other point of three or four), as rows of
    vertex ids, or None"""
    if not len(me.polygons) or any(len(p.vertices) != 4 for p in me.polygons): return None
    nb = [[] for _ in me.vertices]
    for e in me.edges: a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    if any(len(n) not in (2, 3, 4) for n in nb): return None
    corners = [i for i, n in enumerate(nb) if len(n) == 2]
    if len(corners) != 4: return None
    quads = {}
    for p in me.polygons:
        vs = p.vertices[:]
        for k in range(4): quads.setdefault(frozenset((vs[k], vs[(k + 1) % 4])), []).append(vs)
    def across(a, b, c):
        # (the point across a's quad from b on the side of c: the next row's point under a)
        for q in quads.get(frozenset((a, b)), []):
            i = q.index(a); j = q.index(b)
            o = q[(i - 1) % 4] if (j - i) % 4 == 1 else q[(i + 1) % 4]
            if c is None or o != c: return o
        return None
    c0 = corners[0]; a0, b0 = nb[c0]
    row = [c0, a0]
    while len(nb[row[-1]]) != 2:
        nxt = [n for n in nb[row[-1]] if n != row[-2] and len(nb[n]) <= 3 and n not in row]
        if len(nxt) != 1: return None
        row.append(nxt[0])
    rows = [row]
    while True:
        prev = rows[-2] if len(rows) > 1 else None
        nr = []
        for k in range(len(row) - 1):
            o = across(row[k], row[k + 1], prev[k] if prev else None)
            if o is None: break
            if k == 0: nr.append(o)
            o2 = across(row[k + 1], row[k], prev[k + 1] if prev else None)
            if o2 is None: break
            nr.append(o2)
        if len(nr) != len(row): break
        rows.append(nr); row = nr
        if len(nb[nr[0]]) == 2 and len(nb[nr[-1]]) == 2: break
    if sum(len(r) for r in rows) != len(me.vertices) or len({v for r in rows for v in r}) != len(me.vertices): return None
    return rows

GRID_BEND = math.radians(35)
def grid_thin(me, Mw, rows, target, uvl=None):
    """a grid piece thinned along its own lines: some of its rows and columns kept whole (both ends and the model's line
    next to each, every fold sharper than GRID_BEND, the rest evenly by length), so its edges and folds stay as straight
    as the model's. (The line next to an end keeps a slab's rounded edge a few millimetres wide: kept one cell in, the
    shading's turn at the edge spread a centimetre or more over a pocket, which read as a pillow, 29 Nov)"""
    G = np.array(rows); X = np.array([Mw @ v.co for v in me.vertices])[G]
    nr, nc = G.shape
    lr = float(np.linalg.norm(np.diff(X, axis=1), axis=2).sum(1).mean())  # (along a row)
    lc = float(np.linalg.norm(np.diff(X, axis=0), axis=2).sum(0).mean())  # (down a column)
    h = math.sqrt(2 * lr * lc / max(target, 8))
    def pick(n, length, bends):
        k = min(n, max(2, int(round(length / h)) + 1))
        rim = n >= 6 and k >= 5
        if rim: k = max(2, k - 2)
        keep = set(int(round(x)) for x in np.linspace(0, n - 1, k))
        if rim: keep |= {1, n - 2}
        keep |= {i for i in range(1, n - 1) if bends[i] > GRID_BEND}
        return sorted(keep)
    def bend(A):  # (the turn at each line across, the mean along it: the angle between the steps either side)
        d1 = A[1:-1] - A[:-2]; d2 = A[2:] - A[1:-1]
        c = (d1 * d2).sum(-1) / np.maximum(np.linalg.norm(d1, axis=-1) * np.linalg.norm(d2, axis=-1), 1e-12)
        return np.concatenate([[0], np.arccos(np.clip(c, -1, 1)).mean(1), [0]])
    ri = pick(nr, lc, bend(X)); ci = pick(nc, lr, bend(X.transpose(1, 0, 2)))
    H = G[np.ix_(ri, ci)]
    uvl = uvl or (me.uv_layers[0] if len(me.uv_layers) else None)
    UV = np.zeros((len(me.vertices), 2))
    if uvl is not None:
        for l in me.loops: UV[l.vertex_index] = uvl.data[l.index].uv[:]
    ids = {v: i for i, v in enumerate(H.ravel())}
    P = np.array([Mw @ me.vertices[v].co for v in H.ravel()])
    T, U = [], []
    for i in range(len(ri) - 1):
        for j in range(len(ci) - 1):
            a, b, c, d = H[i, j], H[i, j + 1], H[i + 1, j + 1], H[i + 1, j]
            pa, pb, pc, pd = (P[ids[x]] for x in (a, b, c, d))
            tris = [(a, b, c), (a, c, d)] if np.linalg.norm(pa - pc) <= np.linalg.norm(pb - pd) else [(a, b, d), (b, c, d)]
            for t in tris: T.append([ids[x] for x in t]); U += [UV[x] for x in t]
    T = np.array(T, dtype=np.int64); U = np.array(U)
    # (turned as the model's faces are: the grid's rows may run either way round, and turned over, a slab was laid out
    # over its buttons instead of in under its face, and the collar showed its back)
    Nw = Mw.to_3x3().inverted().transposed()
    VN = np.array([(Nw @ me.vertices[v].normal)[:] for v in H.ravel()])
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if (fn * (VN[T[:, 0]] + VN[T[:, 1]] + VN[T[:, 2]])).sum() < 0:
        T = T[:, ::-1].copy(); U = U.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2).copy()
    return P, T, U

def teeth_faces(me, Mw):
    """a zip's teeth, each a box, as the box's two broad faces (its face and its back): thinned by the collapse, 36
    teeth of 12 triangles came to 58 triangles in all, and the zip showed specks down a ragged strip"""
    from collections import defaultdict
    par = list(range(len(me.vertices)))
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for e in me.edges: par[find(e.vertices[0])] = find(e.vertices[1])
    boxes = defaultdict(list)
    for p in me.polygons: boxes[find(p.vertices[0])].append(p)
    if any(len(fs) != 6 or any(len(f.vertices) != 4 for f in fs) for fs in boxes.values()): return None
    uvl = me.uv_layers.active or (me.uv_layers[0] if len(me.uv_layers) else None)
    P, T, U, ids = [], [], [], {}
    for fs in boxes.values():
        for f in sorted(fs, key=lambda f: -f.area)[:2]:
            for k in (1, 2):
                t = (f.loop_indices[0], f.loop_indices[k], f.loop_indices[k + 1])
                row = []
                for li_ in t:
                    v = me.loops[li_].vertex_index
                    if v not in ids: ids[v] = len(P); P.append(Mw @ me.vertices[v].co)
                    row.append(ids[v]); U.append(uvl.data[li_].uv[:] if uvl is not None else (0.0, 0.0))
                T.append(row)
    return np.array(P), np.array(T, dtype=np.int64), np.array(U)

SOCK_COLUMNS = 384  # (the model's sock: rings of them, one under the next, from its foot up)
SOCK_FOOT = (0.07, 0.035)  # (the rings added under it, down the shin into the boot)
# (the sock on the leg under the hem: at the fit's ε off the skin, from SOCK_ON (m, the model's height) down; over the
# hem, held off it)
SOCK_ON, SOCK_OFF = 0.226, 0.246
def sock_snug(Q, P):
    w = np.clip((SOCK_OFF - P[:, 2]) / (SOCK_OFF - SOCK_ON), 0, 1)
    out = Q.copy()
    for i in np.nonzero(w > 0)[0]:
        hit = body.find_nearest(Vector(Q[i]))
        if hit[0] is None: continue
        at = np.array(hit[0]) + np.array(hit[1]) * (EPS + 0.0003)
        out[i] = Q[i] + w[i] * (at - Q[i])
    return out
def sock_ring(o, target):
    """a sock's cuff (the field trousers' ribbed cuff over their hems) as a tube of its own: the model's rings at even
    heights, each point the middle of the columns round it (its 96 ribs, 3 to 4 mm apart, are the fabric's), its UVs along
    the ring and up it. Collapsed to a hundred triangles, the ribs left it lumpy. Two rings more run down from its foot
    (SOCK_FOOT): the boots lift a body 3.4 cm higher out of them than the model's mannequin stands, and the cuff ended
    above them, the skin bare between"""
    M = np.array(o.matrix_world)
    V = (np.array([v.co[:] for v in o.data.vertices]) @ M[:3, :3].T + M[:3, 3]).reshape(-1, SOCK_COLUMNS, 3)
    if V[0, :, 2].mean() > V[-1, :, 2].mean(): V = V[::-1]
    nc = 24 if target >= 100 else 16
    nr = max(3, round(target / (2 * nc)) + 1)
    pick = np.round(np.linspace(0, len(V) - 1, nr)).astype(int)
    w = SOCK_COLUMNS // nc
    G = np.array([[V[r].take(range(c * w - w // 2, c * w + w // 2), axis=0, mode='wrap').mean(0) for c in range(nc)] for r in pick])
    G = np.concatenate([np.array([G[0] + [0, 0, -d] for d in SOCK_FOOT]), G])
    nr += len(SOCK_FOOT)
    P = G.reshape(-1, 3)
    along = np.array([np.linalg.norm(np.roll(g, -1, 0) - g, axis=1).sum() for g in G]).mean() / nc
    up = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
    T, U = [], []
    for r in range(nr - 1):
        for c in range(nc):
            a, b, d, e = r * nc + c, r * nc + (c + 1) % nc, (r + 1) * nc + (c + 1) % nc, (r + 1) * nc + c
            q = [(along * c, up[r]), (along * (c + 1), up[r]), (along * (c + 1), up[r + 1]), (along * c, up[r + 1])]
            T += [[a, b, d], [a, d, e]]; U += [q[0], q[1], q[2], q[0], q[2], q[3]]
    T, U = np.array(T, dtype=np.int64), np.array(U)
    # (wound outward: away from the tube's middle)
    mid = P.mean(0); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    out = (P[T].mean(1) - mid); out[:, 2] = 0
    if (f * out).sum() < 0: T = T[:, ::-1].copy(); U = U.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2)
    return P, T, U

def mesh_of(o, target, keep_bevel=False, knee=None):
    """the piece's own mesh (no subdivision, no thickness), thinned to `target` triangles (None: as it is), in the
    world: (P, T, U per corner, the thickness the solidify gave it, its offset). `knee`: cut across the knees in rings
    that far apart after the thinning (knee_split)"""
    thick, off = SOLID.get(o.name, (0.0, -1.0))
    for m in list(o.modifiers):
        if m.type == 'SOLIDIFY': thick, off = m.thickness, m.offset; SOLID[o.name] = (thick, off); o.modifiers.remove(m)
        elif m.type in ('SUBSURF', 'COLLISION', 'CLOTH', 'MASK'): o.modifiers.remove(m)
        elif m.type == 'BEVEL' and not keep_bevel: o.modifiers.remove(m)
        elif m.type == 'DECIMATE': o.modifiers.remove(m)
    if role(o.name) == 'sock':
        return (*sock_ring(o, target), thick, off)
    n0 = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if target and n0 > target and role(o.name) == 'teeth':
        dg.update(); ev = o.evaluated_get(dg); me = ev.to_mesh()
        got = teeth_faces(me, o.matrix_world)
        ev.to_mesh_clear()
        if got is not None:
            print('  tooth by tooth', o.name, len(got[1]), 't')
            return (*got, thick, off)
    if target and n0 > target and role(o.name) in ('part', 'belt', 'flag', 'zip'):
        rows = grid_of(o.data)
        if rows is not None:
            dg.update(); ev = o.evaluated_get(dg); me = ev.to_mesh()
            if len(me.vertices) == len(o.data.vertices):
                uvname = 'UV_Graphic' if role(o.name) == 'flag' and 'UV_Graphic' in me.uv_layers else 'UVMap'
                P, T, U = grid_thin(me, o.matrix_world, rows, target, me.uv_layers.get(uvname))
                ev.to_mesh_clear()
                print('  along its grid', o.name, len(rows), 'x', len(rows[0]), '->', len(T), 't')
                return P, T, U, thick, off
            ev.to_mesh_clear()
    full = made = None
    if knee and target and n0 > target:
        dg.update()
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        full = BVHTree.FromPolygons([o.matrix_world @ v.co for v in me.vertices], [p.vertices[:] for p in me.polygons])
        made = made_uv(me, o.matrix_world)
        ev.to_mesh_clear()
    if target and n0 > target:
        md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = target / n0; md.use_collapse_triangulate = True
        if role(o.name) == 'main': md.use_symmetry = True; md.symmetry_axis = 'X'
        if full is not None:
            if 'knees' not in o.vertex_groups:
                vg = o.vertex_groups.new(name='knees')
                for v in o.data.vertices:
                    d = max(abs((o.matrix_world @ v.co).z - KNEE_Z) - KNEE_BAND, 0.0)
                    vg.add([v.index], 1.0 - KNEE_THIN * min(d / 0.03, 1.0), 'REPLACE')
            md.vertex_group = 'knees'; md.vertex_group_factor = 1.0
        o.modifiers.move(o.modifiers.find('dec'), 0)
    dg.update()
    ev = o.evaluated_get(dg); me = ev.to_mesh()
    split = knee_split(me, o.matrix_world, full, knee) if full is not None else None
    if split is not None: me = split; uv_from(me, o.matrix_world, made)
    me.calc_loop_triangles()
    M = np.array(o.matrix_world)
    P = np.array([v.co[:] for v in me.vertices]) @ M[:3, :3].T + M[:3, 3]
    T = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64).reshape(-1, 3)
    uvname = 'UV_Graphic' if role(o.name) == 'flag' and 'UV_Graphic' in me.uv_layers else 'UVMap'
    uvl = me.uv_layers.get(uvname) or (me.uv_layers[0] if len(me.uv_layers) else None)
    if uvl is not None:
        LU = np.array([d.uv[:] for d in uvl.data])
        U = np.array([[LU[l] for l in t.loops] for t in me.loop_triangles]).reshape(-1, 2)
    else: U = np.zeros((len(T) * 3, 2))
    if split is not None: bpy.data.meshes.remove(split)
    ev.to_mesh_clear()
    return P, T, U, thick, off

def target_of(name, li):
    if role(name) == 'main': t = MAIN[kind]
    else: t = next((v for k, v in EDITOR if re.search(k, name)), 80)
    return max(12, int(t * (1 if li == 0 else CLOSE) * SCALE))

def loops_of(P, T):
    """the main cloth's open loops, each in order round it: (vertex ids, centre)"""
    from collections import defaultdict
    cnt = defaultdict(int); nxt = {}
    for a, b, c in T:
        for x, y in ((a, b), (b, c), (c, a)): cnt[(min(x, y), max(x, y))] += 1
    for a, b, c in T:
        for x, y in ((a, b), (b, c), (c, a)):
            if cnt[(min(x, y), max(x, y))] == 1: nxt[x] = y
    # (walked by the edges, not by the faces' turn: where the thinned cloth's triangles turn the other way the walk by
    # `nxt` stopped short, and the concealed shirt's neck was named from its back half; then turned the way most of its
    # edges go)
    adj = defaultdict(list)
    for (x, y), n in cnt.items():
        if n == 1: adj[x].append(y); adj[y].append(x)
    seen = set(); loops = []
    for v0 in adj:
        if v0 in seen: continue
        lp = [int(v0)]; seen.add(v0); v = v0
        while True:
            w = next((u for u in adj[v] if u not in seen), None)
            if w is None: break
            seen.add(w); lp.append(int(w)); v = w
        fwd = sum(nxt.get(lp[i]) == lp[(i + 1) % len(lp)] for i in range(len(lp)))
        if fwd * 2 < len(lp): lp = lp[::-1]
        loops.append(lp)
    return loops

def button_spec(P, name):
    c = P.mean(0); X = P - c; w, V = np.linalg.eigh(X.T @ X); n = V[:, 0]
    hit = body.find_nearest(Vector(c))
    if hit[0] is not None and np.dot(n, c - np.array(hit[0])) < 0: n = -n
    r = np.percentile(np.linalg.norm(X - np.outer(X @ n, n), axis=1), 98)
    h = (X @ n).max() - (X @ n).min()
    return {'name': name, 'c': c, 'n': n, 'r': float(r), 'h': float(h), 'metal': 'Crest' in name}

# ---------------------------------------------------------------- the UVs in metres, a piece an island (look.ts)
def tri_area(A, B, C): return 0.5 * np.linalg.norm(np.cross(B - A, C - A), axis=-1)
def uv_islands(T, U):
    """the triangles' UV islands: joined across an edge whose two corners have the same UVs in both"""
    C = U.reshape(-1, 3, 2); nT = len(T); par = list(range(nT))
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    edges = {}
    for t in range(nT):
        for k in range(3):
            a, b = T[t, k], T[t, (k + 1) % 3]
            ua, ub = tuple(np.round(C[t, k], 5)), tuple(np.round(C[t, (k + 1) % 3], 5))
            key = (a, b, ua, ub) if a < b else (b, a, ub, ua)
            if key in edges: par[f(t)] = f(edges[key])
            else: edges[key] = t
    roots = np.array([f(t) for t in range(nT)])
    return [np.where(roots == r)[0] for r in np.unique(roots)]
def jac(P, T, U):
    """the surface's way along u and along v, and how far a unit of each goes (medians over the triangles)"""
    C = U.reshape(-1, 3, 2); du, dv = [], []
    for t in range(len(T)):
        e1, e2 = P[T[t, 1]] - P[T[t, 0]], P[T[t, 2]] - P[T[t, 0]]
        u1, u2 = C[t, 1] - C[t, 0], C[t, 2] - C[t, 0]
        det = u1[0] * u2[1] - u1[1] * u2[0]
        if abs(det) < 1e-12: continue
        Pu = (e1 * u2[1] - e2 * u1[1]) / det; Pv = (e2 * u1[0] - e1 * u2[0]) / det
        du.append(Pu); dv.append(Pv)
    return np.array(du), np.array(dv)
def metres(P, T, U, island, across=None):
    """each UV island scaled to metres (its surface's area over its UVs'), laid side by side in rows no wider than
    2.6 m, the whole centred on u = 3 × island (look.ts islandOf rounds u / 3)"""
    C = U.reshape(-1, 3, 2).copy()
    if across is not None:
        du, dv = jac(P, T, U)
        # (u along the piece's length, v across it: a belt's webbing's ribs run along it, its width up)
        a = np.median(np.abs(du @ across) / np.maximum(np.linalg.norm(du, axis=1), 1e-12))
        b = np.median(np.abs(dv @ across) / np.maximum(np.linalg.norm(dv, axis=1), 1e-12))
        if a > b: C = C[:, :, ::-1].copy()
    out = np.zeros_like(C); rects = []
    for I in uv_islands(T, C.reshape(-1, 2)):
        A3 = tri_area(P[T[I, 0]], P[T[I, 1]], P[T[I, 2]]).sum()
        c = C[I]; Auv = 0.5 * np.abs((c[:, 1, 0] - c[:, 0, 0]) * (c[:, 2, 1] - c[:, 0, 1]) - (c[:, 2, 0] - c[:, 0, 0]) * (c[:, 1, 1] - c[:, 0, 1])).sum()
        sc = math.sqrt(A3 / Auv) if Auv > 1e-12 else 1.0
        q = c * sc; lo = q.reshape(-1, 2).min(0); q = q - lo
        w, h = q.reshape(-1, 2).max(0)
        rects.append((I, q, w, h))
    rects.sort(key=lambda r: -r[3])
    x = y = row = 0.0; W = 0.0; GAP = 0.01
    for I, q, w, h in rects:
        if x > 0 and x + w > 2.6: x = 0.0; y += row + GAP; row = 0.0
        out[I] = q + np.array([x, y]); x += w + GAP; row = max(row, h); W = max(W, x - GAP)
    out[:, :, 0] += 3 * island - W / 2
    return out.reshape(-1, 2)
def flag_uv(P, T, U, island):
    """the flag's graphic (UV_Graphic, 0..1 over the patch) in metres: its width W and height H as the patch's, at the
    top of a square tile W a side (the fabric's), the tile's corner on its island's u"""
    # (the patch's 3:2, 7.5 by 5 cm: UV_Graphic lays the graphic's 0..1 over it)
    W, H = 0.075, 0.05
    C = U.reshape(-1, 2)
    return np.stack([3 * island + C[:, 0] * W, (W - H) + C[:, 1] * H], 1), W, H
FLAG = {}

def onto_main(Q, P, th):
    """points Q laid on the copied main cloth (MAIN1) at the gap their model's P had over the model's (MAIN0), and at
    least their thickness and half a millimetre over it"""
    gap = float(np.median([MAIN0.find_nearest(Vector(p))[3] for p in P]))
    gap = max(gap, th + 0.0005)
    out = Q.copy()
    for i, q in enumerate(Q):
        # (on the main cloth as made (MAINF), smooth: laid on the thinned one its points followed its facets and the
        # patch's edges came out crooked; then held over the thinned one where it rises above that)
        loc, nrm, _, _ = MAINF.find_nearest(Vector(q))
        if loc is None: continue
        skin = body.find_nearest(loc)[0]
        sgn = 1.0 if nrm.dot(loc - skin) > 0 else -1.0
        out[i] = np.array(loc + nrm * (sgn * gap))
        o = outward(MAIN1, out[i])
        if o is not None and o[0] < th + 0.0005: out[i] = out[i] + o[1] * (th + 0.0005 - o[0])
    return out

def tri_frame(P, t):
    a, b, c = P[t[0]], P[t[1]], P[t[2]]
    e1 = b - a; n = np.cross(e1, c - a); n /= max(np.linalg.norm(n), 1e-12); e1 /= max(np.linalg.norm(e1), 1e-12)
    return a, np.stack([e1, np.cross(n, e1), n], 1)

def on_host(B, hosts):
    """a button (its points B, the model's) set where the model set it on the piece it sits on: on the nearest of the
    pieces as made (main cloth, pocket, flap, epaulette, tab), its middle's place in that piece's nearest triangle and
    its offset and turn from that triangle, the same on that triangle carried. Moved by its own middle the carry and
    the moves after it left it up to 15 mm off its epaulette"""
    c = B.mean(0); best = None
    for name, P, Q, T in hosts:
        tree = HOST_TREES.get(name)
        if tree is None or tree[0] is not P:
            tree = (P, BVHTree.FromPolygons([Vector(v) for v in P], T.tolist())); HOST_TREES[name] = tree
        loc, _, ti, d = tree[1].find_nearest(Vector(c))
        if loc is not None and (best is None or d < best[0]): best = (d, P, Q, T[ti], np.array(loc))
    if best is None: return B
    _, P, Q, t, loc = best
    a0, F0 = tri_frame(P, t); a1, F1 = tri_frame(Q, t)
    # (the nearest point's place in the triangle, the same on the carried one)
    M = np.stack([P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]], 1); uv = np.linalg.lstsq(M, loc - P[t[0]], rcond=None)[0]
    loc1 = Q[t[0]] + (Q[t[1]] - Q[t[0]]) * uv[0] + (Q[t[2]] - Q[t[0]]) * uv[1]
    Rm = F1 @ F0.T
    return loc1 + (B - loc) @ Rm.T
HOST_TREES = {}

def outward(tree, q):
    """q's height over a cloth (a BVHTree) along its nearest face's normal turned away from the skin, that normal, and
    whether q lies over the face (not off its edge: the offset along the normal)"""
    loc, nrm, _, d = tree.find_nearest(Vector(q))
    if loc is None: return None
    skin = body.find_nearest(loc)[0]
    n = nrm if nrm.dot(loc - skin) > 0 else -nrm
    s = float((Vector(q) - loc).dot(n))
    return s, np.array(n), abs(s) >= 0.9 * d - 1e-6

def lay_out(Q, need=0.0006, sigma=0.006):
    """a piece's points held over the thinned main cloth (MAIN1) wherever they lie over the main cloth as made (MAINF,
    carried the same way), at least `need` over it. Thinned, the main cloth's flat triangles stand out past the finer
    pieces on it where it curves in (under the belly, at a hem): the lower pockets' corners and the placket's foot
    showed through it in navy sawteeth. Points the model has under its cloth (a turn-up's inner layer, a collar's stand)
    stay as they are. The push is spread over the piece (as ease's), then made up point by point"""
    want = np.zeros(len(Q), bool)
    for i, q in enumerate(Q):
        a = outward(MAINF, q)
        want[i] = a is not None and a[0] > 0 and a[2] and a[0] < 0.03
    def push_of(P):
        out = np.zeros_like(P)
        for i in np.nonzero(want)[0]:
            b = outward(MAIN1, P[i])
            if b is not None and b[0] < need: out[i] = b[1] * (need - b[0])
        return out
    push = push_of(Q)
    if not push.any(): return Q, 0, 0.0
    kd = KDTree(len(Q))
    for i, p in enumerate(Q): kd.insert(p, i)
    kd.balance()
    sm = np.zeros_like(push)
    for i, p in enumerate(Q):
        res = kd.find_range(p, 2.5 * sigma)
        ix = np.array([r[1] for r in res]); d = np.array([r[2] for r in res])
        w = np.exp(-d * d / (2 * sigma * sigma))
        sm[i] = (push[ix] * w[:, None]).sum(0) / w.sum() + 0.5 * push[i]
    R = Q + sm
    R = R + push_of(R)
    D = np.linalg.norm(R - Q, axis=1)
    return R, int((D > 1e-5).sum()), float(D.max())

TUCK, TUCK_MOST = 0.0012, 0.006
TUCK_SKIN = EPS + 0.0003  # (the fitter holds the cloth ε off the skin: tucked nearer, it is pushed back out in the app)
def tuck(Q, cut, pockets=()):
    """the thinned main cloth's points under a piece on it (UNDER, as laid) held TUCK under the piece, in place.
    Thinned, the cloth is a few centimetres a triangle, and its flat triangles stood up through the finer pieces
    wherever the body curves in: the placket came out torn down its length, the pockets' and flaps' edges lumpy (Kobina,
    29 Nov: "full of crooked and wavy lines where they are supposed to be straight"). Not nearer the skin than
    TUCK_SKIN (the fit's ε), nor moved more than TUCK_MOST. (Cut away under the pieces instead, the holes showed in the
    app: black down the zips' openings, and under the placket the fitter's stacking lifted it into its buttons).
    Under a pocket the cloth goes under the pocket too, not only under the nearest piece: under a chest pocket's flap
    the flap is nearest, and on a woman's bust the cloth was held under the flap but left 1.5 mm over the pocket, and
    showed through its lower edge in a ragged line (30 Nov). A point is tucked under the lowest piece it lies over,
    the nearest or a pocket"""
    pt = [BVHTree.FromPolygons([Vector(v) for v in Qc], [[int(i) for i in t] for t in Tc]) for Qc, Tc in pockets]
    V, F = [], []
    for Qc, Tc in cut:
        base = len(V); V += [Vector(v) for v in Qc]; F += [[base + int(i) for i in t] for t in Tc]
    tree = BVHTree.FromPolygons(V, F)
    n, most = 0, 0.0
    for i, q in enumerate(Q):
        best, need = None, 0.0
        for t in [tree] + pt:
            b = outward(t, q)
            if b is not None and b[2] and -TUCK_MOST <= b[0] <= 0.015 and (best is None or b[0] + TUCK > need):
                best, need = b, b[0] + TUCK
        a = best
        if a is None or need <= 0: continue
        need = min(need, TUCK_MOST)
        skin = body.find_nearest(Vector(q))
        if skin[0] is not None:
            room = float(np.dot(q - np.array(skin[0]), a[1])) - TUCK_SKIN
            need = min(need, max(room, 0.0))
        if need <= 1e-5: continue
        Q[i] = q - a[1] * need; n += 1; most = max(most, need)
    return n, most

# (1 mm: at 0.4 mm the copy was clear, but on a woman's bust the fit brought the pocket up through the zip in bands)
ZIP_GAP = 0.001
def zip_group(n): return re.sub(r'_(tape|teeth|pull|slider)_', '_', n)
def tape_clear(A, TA, under):
    """how far each point of a zip's tape (A, laid) must rise for the pieces under it to stay ZIP_GAP below the tape
    between its points too: their triangles sampled (FEET_GRID) under each of the tape's faces. The tape, 13 rows here
    (50 in the model), runs straight from row to row over the pocket's rises: on a woman's office-out shirt the pocket
    came within 0.23 mm of the tape under her bust, and in the app its navy cut across the zip (30 Nov)"""
    at = BVHTree.FromPolygons([Vector(v) for v in A], TA.tolist())
    lo, hi = A.min(0) - 0.003, A.max(0) + 0.003
    need = np.zeros(len(A))
    for p in under:
        P_, T_ = p['_Q'], p['_T']
        for t in T_:
            a, b, c = P_[t[0]], P_[t[1]], P_[t[2]]
            if (np.minimum(np.minimum(a, b), c) > hi).any() or (np.maximum(np.maximum(a, b), c) < lo).any(): continue
            for u, v in FEET_GRID:
                m = a + u * (b - a) + v * (c - a)
                loc, fn_, fi, dd = at.find_nearest(Vector(m))
                if loc is None or dd > 0.004: continue
                n = np.array(fn_)
                if n @ (np.array(loc) - np.array(body.find_nearest(loc)[0])) < 0: n = -n
                dv = np.array(loc) - m; g = float(dv @ n)
                if np.linalg.norm(dv - g * n) > 0.0003 or g >= ZIP_GAP or g < -0.002: continue   # (a piece over the tape)
                for k in TA[fi]: need[k] = max(need[k], ZIP_GAP - g)
    return need

def zips_over(parts):
    """a zip held ZIP_GAP over the pocket it is set in. The model's pocket is smoothed (subdivided) and sinks under its
    zip; ours, thinned along its grid without that, stood up to 2 mm over one side of the tape: the pocket's navy over
    half the zip, its edge ragged down the teeth. The tape is lifted point by point, its teeth, puller and slider as the
    tape's surface at their nearest points (`carried_by`; the puller and slider whole). Moved as the average of the
    four nearest tape points, the teeth sank up to 0.7 mm under the coarse tape in a band across the zip, and on a
    woman's office-out shirt it showed as a gap in the teeth (30 Nov)"""
    under = [p for p in parts if p['role'] == 'part']
    tapes = [p for p in parts if p['role'] == 'zip']
    if not under or not tapes: return 0, 0.0
    V, F = [], []
    for p in under:
        base = len(V); V += [Vector(v) for v in p['_Q']]; F += [[base + int(i) for i in t] for t in p['_T']]
    tree = BVHTree.FromPolygons(V, F)
    n, most = 0, 0.0
    for tp in tapes:
        Q = tp['_Q']; D = np.zeros_like(Q); Nq = np.zeros_like(Q)
        for i, q in enumerate(Q):
            a = outward(tree, q)
            if a is None or not a[2] or not -0.006 < a[0] < 0.006: continue
            Nq[i] = a[1]
            if a[0] < ZIP_GAP: D[i] = a[1] * (ZIP_GAP - a[0])
        D += Nq * tape_clear(Q + D, tp['_T'], under)[:, None]
        if not D.any(): continue
        g = zip_group(tp['name'])
        for p in parts:
            if p['role'] not in ('zip', 'teeth', 'hardware') or zip_group(p['name']) != g: continue
            R = p['_Q']
            if p is tp: M = D
            else:
                M, _ = carried_by(Q, tp['_T'], D, R)
                if p['role'] == 'hardware': M = np.broadcast_to(M.mean(0), M.shape)
            p['_Q'] = R + M; p['pos'] = ours(p['_Q'])
        m = np.linalg.norm(D, axis=1); n += int((m > 1e-6).sum()); most = max(most, float(m.max()))
    return n, most

def teeth_even(parts):
    """each tooth of a zip (a box, its face and back: `teeth_faces`) moved along its tape's normal to the teeth's middle
    height over the tape. Set on the pocket point by point (`zips_on`), the teeth follow the pocket's every rise while
    the tape, thinned to 13 rows, runs straight between them: on a woman's office-out shirt the teeth stood 0.7 mm
    proud over the bust's crease and sank 0.14 mm under the tape just below it, and in the app the tape cut the zip in
    two there (30 Nov)"""
    n, most = 0, 0.0
    for tp in parts:
        if tp['role'] != 'zip': continue
        g = zip_group(tp['name'])
        teeth = [p for p in parts if p['role'] == 'teeth' and zip_group(p['name']) == g]
        if not teeth: continue
        tree = BVHTree.FromPolygons([Vector(v) for v in tp['_Q']], tp['_T'].tolist())
        for p in teeth:
            Q, T = p['_Q'].copy(), p['_T']
            if len(T) % 4: continue
            boxes = [np.unique(T[k:k + 4]) for k in range(0, len(T), 4)]
            got = [outward(tree, Q[b].mean(0)) for b in boxes]
            h = np.array([a[0] if a is not None else np.nan for a in got])
            if np.isnan(h).sum() > len(h) // 2: continue
            want = float(np.nanmedian(h))
            for b, a, hb in zip(boxes, got, h):
                if a is None: continue
                Q[b] = Q[b] + a[1] * (want - hb); n += 1; most = max(most, abs(want - hb))
            p['_Q'] = Q; p['pos'] = ours(Q)
    return n, most

def zips_on(parts, hosts):
    """each zip set on the pocket it lies on, point by point, as the model set it there: each point's place on the
    pocket as made (its nearest triangle) and its offset and turn from it, the same on the pocket carried (on_host, a
    point at a time; its puller and slider whole, by their middles). Carried and evened on its own, a zip and its pocket
    were bent by two different maps, and on a woman's bust the pocket dipped over the zip (29 Nov). A zip on the main
    cloth (a fly) is left as carried"""
    groups = {}
    for p in parts:
        if p['role'] in ('zip', 'teeth', 'hardware') and '_P' in p: groups.setdefault(zip_group(p['name']), []).append(p)
    pieces = [h for h in hosts if role(h[0]) == 'part']
    n = 0
    for g, ps in groups.items():
        tape = next((p for p in ps if p['role'] == 'zip'), None)
        if tape is None or not pieces: continue
        best = None
        for h in pieces:
            name, P, Q, T = h
            tree = HOST_TREES.get(name)
            if tree is None or tree[0] is not P:
                tree = (P, BVHTree.FromPolygons([Vector(v) for v in P], T.tolist())); HOST_TREES[name] = tree
            d = float(np.mean([tree[1].find_nearest(Vector(v))[3] for v in tape['_P']]))
            if best is None or d < best[0]: best = (d, h)
        if best[0] > 0.005: continue
        host = [best[1]]
        for p in ps:
            R = on_host(p['_P'], host) if p['role'] == 'hardware' else np.array([on_host(v[None], host)[0] for v in p['_P']])
            p['_Q'][:] = R; p['pos'] = ours(p['_Q'])
        n += 1
    return n

def flaps_on(parts, hosts):
    """each pocket's flap set on its pocket point by point, as the model set it there (on_host, as zips_on): the pocket
    and its flap are each laid out over the thinned main cloth and eased off the skin on their own, and on a woman's
    shirt the pocket came up through its flap by up to 6 mm, its edge jagged under the flap (30 Nov). On the men's the
    flaps held 1.2 mm over, so it is done on the women's shirts only. The flap's host entry is moved with it (the
    buttons on it are set after)"""
    pockets = {h[0]: h for h in hosts if role(h[0]) == 'part' and 'Pocket_' in h[0]}
    n = 0
    for p in parts:
        if p['role'] != 'part' or 'Flap_' not in p['name']: continue
        host = pockets.get(p['name'].replace('Flap_', 'Pocket_'))
        if host is None: continue
        R = np.array([on_host(v[None], [host])[0] for v in p['_P']])
        k = next(i for i, h in enumerate(hosts) if h[0] == p['name'])
        hosts[k] = (hosts[k][0], hosts[k][1], R.copy(), hosts[k][3])
        if p['_off'] > 0 and p['thick'] > 0:
            T = p['_T']; N = np.zeros_like(R); fn = np.cross(R[T[:, 1]] - R[T[:, 0]], R[T[:, 2]] - R[T[:, 0]])
            for j in range(3): np.add.at(N, T[:, j], fn)
            R = R + N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12) * p['thick']
        p['_Q'][:] = R; p['pos'] = ours(p['_Q']); n += 1
    return n

def carried_by(Q0, T, D, X):
    """a piece's points' moves D (Q0 before them) carried to points X lying on it: the move at the nearest point of its
    face, barycentric; and how far each X lay from it"""
    tree = BVHTree.FromPolygons([Vector(v) for v in Q0], [[int(i) for i in t] for t in T])
    out = np.zeros_like(X); dist = np.full(len(X), np.inf)
    for j, x in enumerate(X):
        loc, _, i, dd = tree.find_nearest(Vector(x))
        if loc is None: continue
        a, b, c = Q0[T[i]]; v0, v1, v2 = b - a, c - a, np.array(loc) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01
        if den <= 1e-18: w = np.full(3, 1 / 3)
        else:
            v = (d11 * d20 - d01 * d21) / den; u = (d00 * d21 - d01 * d20) / den; w = np.clip([1 - v - u, v, u], 0, 1); w /= w.sum()
        out[j] = w @ D[T[i]]; dist[j] = dd
    return out, dist

POCKET_FOOT = 0.0015
FEET_GRID = [(i / 5, j / 5) for i in range(6) for j in range(6 - i)]
def pocket_feet(parts, Qm, Tm, buttons=()):
    """each pocket's foot (its lowest third) held POCKET_FOOT over the main cloth as tucked, at its points and the
    middles of its edges, the lift spread over 8 mm. A worn-out field or office shirt's hip pockets end 5 cm above its
    hem, where the hem flares out off the hips: their feet lay flush with the cloth, 0.5 mm under it to 1.2 mm over,
    and the thinned cloth's triangles cut across them, jagged along their bottom edges (on 29 Nov too). The buttoned
    and concealed shirts' stand 12 mm proud and were clean (30 Nov). The pocket's flap and the buttons on it are moved
    with it, and its zip: a concealed shirt's flap reaches down over the pocket's foot, and on a woman's the lifted
    foot came up through it, jagged along the bottom; a zip left behind broke in two where the pocket rose (30 Nov). On a woman's shirt the whole pocket is held so, not only its foot:
    round her bust the thinned cloth's long triangles crossed the worn-out shirts' chest pockets by up to 4.5 mm, and on
    the concealed one it showed through outside the flap, ragged; under her bust the cloth hangs straight while the
    pocket followed her in, so hers may rise up to 12 mm (30 Nov)"""
    mt = BVHTree.FromPolygons([Vector(v) for v in Qm], [[int(i) for i in t] for t in Tm])
    n_all, most = 0, 0.0
    for p in parts:
        if p['role'] != 'part' or 'Pocket_' not in p['name']: continue
        Q, T = p['_Q'], p['_T']
        N = np.zeros_like(Q); fn = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]])
        for k in range(3): np.add.at(N, T[:, k], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        for i, q in enumerate(Q):
            sk = body.find_nearest(Vector(q))[0]
            if sk is not None and np.dot(N[i], q - np.array(sk)) < 0: N[i] = -N[i]
        z = Q[:, 2]; foot = np.ones(len(Q), bool) if BRIDGE else z < z.min() + 0.33 * (z.max() - z.min())
        need = np.zeros(len(Q))
        def short(q):
            a = outward(mt, q)
            return 0.0 if a is None or not a[2] or a[0] > 0.01 else max(0.0, POCKET_FOOT - a[0])
        for i in np.nonzero(foot)[0]: need[i] = short(Q[i])
        for t in T:
            for k in range(3):
                a_, b_ = int(t[k]), int(t[(k + 1) % 3])
                if foot[a_] and foot[b_]:
                    m = short(0.5 * (Q[a_] + Q[b_]))
                    if m > 0: need[a_] = max(need[a_], m); need[b_] = max(need[b_], m)
        # the cloth's own triangles sampled as well: a long one crosses the pocket between its points and the middles
        # of its edges (round her bust); the need goes to the corners of the pocket's face under it
        pt = BVHTree.FromPolygons([Vector(v) for v in Q], [[int(i) for i in t] for t in T])
        lo, hi = Q[foot].min(0) - 0.01, Q[foot].max(0) + 0.01
        for t in Tm:
            A, B, C = Qm[t[0]], Qm[t[1]], Qm[t[2]]
            if (np.minimum(np.minimum(A, B), C) > hi).any() or (np.maximum(np.maximum(A, B), C) < lo).any(): continue
            for u, v in FEET_GRID:
                m = A + u * (B - A) + v * (C - A)
                loc, fn_, fi, dd = pt.find_nearest(Vector(m))
                if loc is None or dd > 0.01: continue
                c = T[fi]; n = np.array(fn_)
                if n @ N[c].sum(0) < 0: n = -n
                dv = m - np.array(loc); h = float(dv @ n)
                if np.linalg.norm(dv - h * n) > 0.0005 or h <= -POCKET_FOOT: continue
                for k in c:
                    if foot[k]: need[k] = max(need[k], POCKET_FOOT + h)
        need = np.minimum(need, 0.012 if BRIDGE else 0.006)
        if not need.any(): continue
        src = np.nonzero(need)[0]
        d = np.linalg.norm(Q[:, None, :] - Q[None, src, :], axis=2)
        lift = (need[src][None, :] * np.exp(-d * d / (2 * 0.008 ** 2))).max(1)
        Q0 = Q.copy(); D = N * lift[:, None]
        Q[:] = Q + D; p['pos'] = ours(Q)
        pre, rest = p['name'].split('Pocket_', 1); side, tail = rest.split('_', 1)
        for f in parts:
            n_ = f['name']
            if n_ == pre + 'Flap_' + rest or (n_.startswith(pre + 'Zip_' + side + '_') and n_.endswith('_' + tail)):
                d_, _ = carried_by(Q0, T, D, f['_Q']); f['_Q'][:] = f['_Q'] + d_; f['pos'] = ours(f['_Q'])
        if buttons:
            C = np.array([b['c'] for b in buttons]); d_, dist = carried_by(Q0, T, D, C)
            for b, dv, dd in zip(buttons, d_, dist):
                if dd < 0.01: b['c'] = b['c'] + dv
        n_all += int((lift > 1e-5).sum()); most = max(most, float(lift.max()))
    return n_all, most

DUMP = {} if os.environ.get('COPY_DUMP') else None
levels = []
for li in (0, 1):
    main, parts, buttons, buckle = None, [], [], {}
    isl = 0; DEFER = []; HOSTS = []; UNDERQ = []; POCKETQ = []
    for o in keep:
        rl = role(o.name)
        if rl in ('button',):
            # (set on the piece it sits on once all are carried: on_host)
            P = mesh_of(o, None)[0]; DEFER.append((o.name, P)); continue
        if rl == 'buckle':
            P, T, U, th, off = mesh_of(o, None, keep_bevel=True); Q = carry(P); Rm, ca, cb = kabsch(P, Q); Q = (P - ca) @ Rm.T + cb
            if BRIDGE: Q = Q + move(Q.mean(0)[None])
            Q = Q + smove(Q.mean(0)[None]); Q = Q + emove(Q.mean(0)[None])
            buckle[o.name] = Q; continue
        if rl == 'hardware':
            if li == 1: continue
            P, T, U, th, off = mesh_of(o, None, keep_bevel=True); Q = carry(P); Rm, ca, cb = kabsch(P, Q); Q = (P - ca) @ Rm.T + cb
            if BRIDGE: Q = Q + move(Q.mean(0)[None])
            Q = Q + smove(Q.mean(0)[None]); Q = Q + emove(Q.mean(0)[None])
            parts.append({'name': o.name, 'role': rl, 'pos': ours(Q), 'tri': T, 'uv': U, 'thick': 0.0, '_Q': Q, '_P': P}); continue
        if rl == 'teeth' and li == 1: continue
        P, T, U, th, off = mesh_of(o, target_of(o.name, li), knee=KNEE_STEP[li] if gid in KNEE_RINGS and rl == 'main' else None)
        Q = carry(P)
        if rl != 'main': Q = even(P, Q)
        if DUMP is not None and li == 0: DUMP[o.name] = {'P': P.copy(), 'T': np.asarray(T).copy(), 'C': Q.copy()}
        if BRIDGE:
            if rl == 'main':
                z_lo = float(Q[:, 2].min()) if 'Untucked' in layer else float(LM['waistFront'][1])
                move, most = bridge(Q, z_lo, float(LM['neckBase'][1]))
                print('  bridge', li, 'from', round(z_lo, 3), 'most', round(most, 4))
            Q = Q + move(Q)
        if rl == 'main': smove, narms = sleeve_ends(Q, LM)
        Q = Q + smove(Q)
        if rl == 'main':
            emove, emost, D = ease(Q, body, cmin=EPS)
            print('  ease', li, 'most', round(emost, 4), 'moved', int((np.linalg.norm(D, axis=1) > 1e-4).sum()), 'of', len(Q))
            Q = Q + D
        else:
            Q = Q + emove(Q)
            # (and the piece itself off the skin: its inner face, `th` under it when laid inward, at ε too. A woman's
            # pocket is held far enough off for the main cloth to be tucked under it, TUCK under it and TUCK_SKIN over
            # the skin, and a margin: over her bust it sat at ε and its thickness, the cloth could not go under it and
            # stood 1 to 5 mm over it, its lower edge ragged, 30 Nov. The men's pockets are clear of the skin)
            cmin = EPS + (th if off <= 0 else 0.0)
            if BRIDGE and 'Pocket_' in o.name: cmin = max(cmin, TUCK_SKIN + TUCK + 0.0005)
            if rl == 'sock': cmin = max(cmin, TUCK_SKIN + TUCK + 0.0015)  # (the hem tucked under it)
            Q = Q + ease(Q, body, cmin=cmin)[2]
            if rl == 'flag':
                # (the patch whole, at its own size: carried point by point, the arm's stretch made the model's 7.2 x
                # 5.2 cm flag 8.6 x 3.6. Fitted as one where the carry put it, then laid on the copied sleeve at the
                # gap it had over the model's)
                Rm, ca, cb = kabsch(P, Q); Q = (P - ca) @ Rm.T + cb
                Q = onto_main(Q, P, th)
            elif rl in ('part', 'sock'):
                if rl == 'sock': Q = sock_snug(Q, P)
                Q0 = Q; Q, nl, most = lay_out(Q, **({'need': 0.002} if rl == 'sock' else {}))
                if nl: LAID.append((Q0, Q - Q0)); print('  laid out', li, o.name, nl, 'of', len(Q), 'most', round(most, 4))
        if rl == 'flag':
            U, W, H = flag_uv(P, T, U, 1 + len(parts)); FLAG['size'] = [W, H]
        elif rl != 'teeth':
            U = metres(P, T, U, 0 if rl == 'main' else 1 + len(parts), across=np.array([0, 0, 1.0]) if rl == 'belt' else None)
        if rl in ('main', 'part', 'belt', 'flag'): HOSTS.append((o.name, P, Q.copy(), T))
        if DUMP is not None and li == 0 and o.name in DUMP: DUMP[o.name]['F'] = Q.copy()
        if rl == 'main':
            be = {}
            for t in T:
                for k in range(3):
                    e = tuple(sorted((int(t[k]), int(t[(k + 1) % 3])))); be[e] = be.get(e, 0) + 1
            deg = np.zeros(len(Q), int)
            for (a_, b_), c_ in be.items():
                if c_ == 1: deg[a_] += 1; deg[b_] += 1
            if (deg > 2).any(): print('  PINCHED', li, int((deg > 2).sum()), 'points on two edges')
            loops = loops_of(Q, T); main = {'name': o.name, 'pos': ours(Q), 'tri': T, 'uv': U, 'loops': loops, 'Q': Q}
            MAIN0 = BVHTree.FromPolygons([Vector(v) for v in P], T.tolist()); MAIN1 = BVHTree.FromPolygons([Vector(v) for v in Q], T.tolist())
            # (the main cloth as made, not thinned, carried the same way: the surface the thinned one stands for)
            Pf, Tf = mesh_of(o, None)[:2]; Qf = carry(Pf)
            if BRIDGE: Qf = Qf + move(Qf)
            Qf = Qf + smove(Qf); Qf = Qf + emove(Qf)
            MAINF = BVHTree.FromPolygons([Vector(v) for v in Qf], Tf.tolist()); LAID = []
        else:
            if off > 0 and th > 0:
                # the thickness laid outward from the surface: its outer face is the surface moved out by it
                N = np.zeros_like(Q); fn = np.cross(Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]])
                for k in range(3): np.add.at(N, T[:, k], fn)
                N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); Q = Q + N * th
            parts.append({'name': o.name, 'role': rl, 'pos': ours(Q), 'tri': T, 'uv': U, 'thick': float(th) if rl not in ('teeth', 'sock') else 0.0,
                          '_Q': Q, '_T': np.asarray(T), '_P': P, '_off': off})
            if UNDER.search(o.name): UNDERQ.append((Q, T))
            if 'Pocket_' in o.name: POCKETQ.append((Q, T))
        print(' ', li, o.name, rl, len(P), 'v', len(T), 't', 'thick', round(th, 4), 'off', off)
    if BRIDGE:
        n = flaps_on(parts, HOSTS)
        if n: print('  flaps set on their pockets', li, n)
    for name, P in DEFER: buttons.append(button_spec(on_host(P, HOSTS), name))
    n = zips_on(parts, HOSTS)
    if n: print('  zips set on their pockets', li, n)
    if main is not None and UNDERQ:
        n, most = tuck(main['Q'], UNDERQ, POCKETQ); main['pos'] = ours(main['Q'])
        print('  tucked', li, n, 'of', len(main['Q']), 'most', round(most, 4))
    if main is not None:
        n, most = pocket_feet(parts, main['Q'], main['tri'], buttons)
        if n: print('  pockets\' feet lifted', li, n, 'points, most', round(most, 4))
    n, most = zips_over(parts)
    if n: print('  zips over their pockets', li, n, 'points, most', round(most, 4))
    n, most = teeth_even(parts)
    if n: print('  teeth evened on their tapes', li, n, 'teeth, most', round(most, 4))
    levels.append((main, parts, buttons, buckle))

# ---------------------------------------------------------------- the openings, named
def name_loops(main):
    P = main['pos']; out = {}
    L = [(lp, P[lp].mean(0)) for lp in main['loops'] if len(lp) >= 12]
    if kind == 'shirt':
        neck = max(L, key=lambda x: x[1][1]); out['neck'] = neck[0]
        rest = [x for x in L if x is not neck]
        side = [x for x in rest if abs(x[1][0]) > 0.15]
        sleeve = 'cuff' if gid.startswith('police-shirt-concealed') else 'sleeve'
        for lp, c in side: out[f"{sleeve}.{'L' if c[0] > 0 else 'R'}"] = lp
        hem = [x for x in rest if abs(x[1][0]) <= 0.15]
        out['hem'] = min(hem, key=lambda x: x[1][1])[0]
    else:
        waist = max(L, key=lambda x: x[1][1]); out['waist'] = waist[0]
        for lp, c in L:
            if lp is waist[0] or c[1] > 0.5: continue
            out[f"ankle.{'L' if c[0] > 0 else 'R'}"] = lp
    return out

def pack(a, kind_):
    return np.asarray(a, dtype=kind_).ravel().tolist()
doc = {'id': gid, 'layer': layer, 'kind': kind, 'levels': []}
if FLAG: doc['flag'] = FLAG['size']
for li, (main, parts, buttons, buckle) in enumerate(levels):
    ops = name_loops(main)
    print('level', li, 'openings', {k: len(v) for k, v in ops.items()}, 'main', len(main['tri']))
    lv = {'main': {'pos': [round(x, 5) for x in pack(main['pos'], np.float64)], 'tri': pack(main['tri'], np.int64),
                   'uv': [round(x, 4) for x in pack(main['uv'], np.float64)], 'openings': ops},
          'parts': [{'name': p['name'], 'role': p['role'], 'thick': p['thick'], 'pos': [round(x, 5) for x in pack(p['pos'], np.float64)],
                     'tri': pack(p['tri'], np.int64), 'uv': [round(x, 4) for x in pack(p['uv'], np.float64)]} for p in parts],
          'buttons': [{'name': b['name'], 'c': ours_v(b['c']), 'n': ours_v(b['n']), 'r': b['r'], 'h': b['h'], 'metal': b['metal']} for b in buttons]}
    if buckle:
        med = next(v for k, v in buckle.items() if 'Medallion' in k)
        b = button_spec(med, 'medallion')
        frames = []
        for k, v in buckle.items():
            if 'Frame' not in k: continue
            # (each frame's middle and its ways: up its height, across its width, out of its face; its sizes)
            c = v.mean(0); X = v - c; w_, V = np.linalg.eigh(X.T @ X); az, ax, ay = V[:, 0], V[:, 1], V[:, 2]
            if ay[2] < 0: ay = -ay
            hit = body.find_nearest(Vector(c))
            if hit[0] is not None and np.dot(az, c - np.array(hit[0])) < 0: az = -az
            ax = np.cross(ay, az)
            ext = lambda a: float((X @ a).max() - (X @ a).min())
            frames.append({'name': k, 'c': ours_v(c), 'ax': ours_v(ax), 'ay': ours_v(ay), 'az': ours_v(az), 'w': ext(ax), 'h': ext(ay), 't': ext(az)})
        lv['buckle'] = {'c': ours_v(b['c']), 'n': ours_v(b['n']), 'r': b['r'], 'h': b['h'], 'frames': frames}
        print('buckle', lv['buckle'])
    doc['levels'].append(lv)
    tris = len(main['tri']) + sum(2 * len(p['tri']) + (0 if p['thick'] == 0 else 0) for p in parts)
    print('level', li, 'triangles about', tris, '+ buttons', len(buttons), '+ buckle', bool(buckle))
import gzip
with (gzip.open(out_json, 'wt') if out_json.endswith('.gz') else open(out_json, 'w')) as fh: json.dump(doc, fh, separators=(',', ':'))
print('saved', out_json)
if DUMP is not None:
    import pickle; pickle.dump(DUMP, open(os.environ['COPY_DUMP'], 'wb'))
