# Blender: an OBJ capture pack (draw calls dumped as model_N.obj, batched across vehicles, triangle strips) back into
# single vehicles, one object each.
#   Blender -b --factory-startup -P capture.py -- <pack dir> <out dir> [texture.png] [scale=0.01] [up=Y] [min=1.0,2.0]
# up: the capture's up axis (the ARCADE Ultimate Pack's is Z). min: the smallest vehicle's width and length in metres
# (bikes need 0.3,1.2).
# Writes <out>/cars.json and <out>/pack.blend (objects car_00, car_01, ... standing where the capture had them).
# Strip joins in a batch leave long thin triangles from one vehicle to the next: the vehicles are found from the
# short triangles' connected pieces, then a long triangle is kept only when it lies inside one vehicle's box.
import bpy, sys, os, glob, json
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
tex = argv[2] if len(argv) > 2 else os.path.join(src, 'car_texture.png')
SCALE = float(argv[3]) if len(argv) > 3 else 0.01
UP = argv[4] if len(argv) > 4 else 'Y'
MINW, MINL = map(float, argv[5].split(',')) if len(argv) > 5 else (1.0, 2.0)
LONG = 0.8      # m: a triangle edge longer than this waits until the vehicles are known
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

def stats(p):
    nv = 0; mn = [1e30] * 3; mx = [-1e30] * 3; uv = False
    with open(p) as fh:
        for line in fh:
            if line.startswith('v '):
                x = list(map(float, line.split()[1:4])); nv += 1
                for i in range(3):
                    mn[i] = min(mn[i], x[i]); mx[i] = max(mx[i], x[i])
            elif line.startswith('vt'):
                uv = True
    return nv, tuple(round(v, 1) for v in mn + mx), uv

files = sorted(glob.glob(os.path.join(src, '*.obj')), key=lambda p: int(p.rsplit('_', 1)[1][:-4]))
seen = set(); uniq = []
for f in files:
    k = stats(f)
    if k[:2] in seen: continue
    seen.add(k[:2]); uniq.append((f, k[2]))
print('unique batches', len(uniq), 'of', len(files))

class UF:
    def __init__(s, n): s.p = np.arange(n)
    def find(s, i):
        p = s.p
        r = i
        while p[r] != r: r = p[r]
        while p[i] != r: p[i], i = r, p[i]
        return r
    def union(s, a, b):
        ra, rb = s.find(a), s.find(b)
        if ra != rb: s.p[ra] = rb

batches = []    # per batch: positions, uvs, tris (original vertex ids), welded ids, long flags
pieces = []     # (batch, tri ids, lo, hi)
for bi, (f, uv) in enumerate(uniq):
    before = set(bpy.data.objects)
    if UP == 'Z': bpy.ops.wm.obj_import(filepath=f, global_scale=SCALE, forward_axis='Y', up_axis='Z')
    else: bpy.ops.wm.obj_import(filepath=f, global_scale=SCALE)
    ob = [o for o in bpy.data.objects if o not in before][0]
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    mw = np.array(ob.matrix_world, np.float32); co = co @ mw[:3, :3].T + mw[:3, 3]
    me.calc_loop_triangles()
    lt = me.loop_triangles
    tri = np.empty(len(lt) * 3, np.int32); lt.foreach_get('vertices', tri); tri = tri.reshape(-1, 3)
    loops = np.empty(len(lt) * 3, np.int32); lt.foreach_get('loops', loops); loops = loops.reshape(-1, 3)
    if uv and me.uv_layers:
        luv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', luv)
        tuv = luv.reshape(-1, 2)[loops]
    else:
        tuv = None
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    key = np.round(co / 0.0002).astype(np.int64)
    _, wid = np.unique(key, axis=0, return_inverse=True); wid = wid.ravel()
    w = wid[tri]
    ok = (w[:, 0] != w[:, 1]) & (w[:, 1] != w[:, 2]) & (w[:, 0] != w[:, 2])
    p = co[tri]
    area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    ok &= area > 1e-10
    tri, w, p = tri[ok], w[ok], p[ok]
    if tuv is not None: tuv = tuv[ok]
    e = np.stack([np.linalg.norm(p[:, 1] - p[:, 0], axis=1), np.linalg.norm(p[:, 2] - p[:, 1], axis=1),
                  np.linalg.norm(p[:, 0] - p[:, 2], axis=1)], 1).max(1)
    long = e > LONG
    # (connected pieces of the short triangles, through welded vertices)
    uf = UF(int(wid.max()) + 1)
    for a, b, c in w[~long]:
        uf.union(a, b); uf.union(b, c)
    root = np.array([uf.find(int(x)) for x in w[:, 0]])
    short_ids = np.nonzero(~long)[0]
    order = np.argsort(root[short_ids], kind='stable')
    sid = short_ids[order]; rr = root[sid]
    cut = np.nonzero(np.diff(rr))[0] + 1
    for g in (np.split(sid, cut) if len(sid) else []):
        q = p[g].reshape(-1, 3)
        pieces.append((bi, g, q.min(0), q.max(0)))
    batches.append(dict(file=os.path.basename(f), uv=uv, co=co, tri=tri, tuv=tuv, p=p, long=long))
    print(os.path.basename(f), 'tris', len(tri), 'long', int(long.sum()), 'pieces so far', len(pieces))

# (vehicles: pieces whose ground boxes overlap; a piece wider than any vehicle is scenery)
keep = [k for k, (_, _, lo, hi) in enumerate(pieces) if max(hi[0] - lo[0], hi[1] - lo[1]) < 9]
lo = np.array([pieces[k][2] for k in keep]); hi = np.array([pieces[k][3] for k in keep])
uf = UF(len(keep))
E = 0.01
for i in range(len(keep)):
    m = (lo[i, 0] - E < hi[:, 0]) & (lo[:, 0] - E < hi[i, 0]) & (lo[i, 1] - E < hi[:, 1]) & (lo[:, 1] - E < hi[i, 1])
    for j in np.nonzero(m)[0]:
        if j > i: uf.union(i, int(j))
groups = {}
for i, k in enumerate(keep):
    groups.setdefault(uf.find(i), []).append(k)
cars = []
for g in groups.values():
    glo = np.min([pieces[k][2] for k in g], 0); ghi = np.max([pieces[k][3] for k in g], 0)
    size = ghi - glo
    if min(size[0], size[1]) < MINW or max(size[0], size[1]) < MINL: continue     # (bits on the floor, not a vehicle)
    cars.append(dict(pieces=g, lo=glo, hi=ghi))
cars.sort(key=lambda c: (round(float(c['lo'][1]) / 3), float(c['lo'][0])))
print('vehicles', len(cars))

img = bpy.data.images.load(tex) if os.path.exists(tex) else None
def mat(name, col, textured):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = col
    if textured and img:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; t.interpolation = 'Closest'
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    m.diffuse_color = col
    return m
# (one material per batch: a captured batch is one draw call, so one of the source's materials; named after it)
import colorsys
BMATS = [mat(b['file'][:-4], (*colorsys.hsv_to_rgb((i * 0.618) % 1, 0.25 if b['uv'] else 0.6, 0.6), 1), b['uv']) for i, b in enumerate(batches)]

report = []
for ci, c in enumerate(cars):
    # (this vehicle's triangles from each batch: its pieces, and long triangles inside its box)
    sel = {}
    for k in c['pieces']:
        sel.setdefault(pieces[k][0], []).append(pieces[k][1])
    blo, bhi = c['lo'] - 0.02, c['hi'] + 0.02
    for bi, b in enumerate(batches):
        lp = b['p'][b['long']]
        inside = np.all((lp >= blo) & (lp <= bhi), axis=(1, 2))
        if inside.any():
            sel.setdefault(bi, []).append(np.nonzero(b['long'])[0][inside])
    verts = []; faces = []; uvs = []; mats = []; nb = []
    for bi, gs in sel.items():
        b = batches[bi]; t = np.concatenate(gs)
        base = sum(len(v) for v in verts)
        verts.append(b['p'][t].reshape(-1, 3))
        faces.append(np.arange(len(t) * 3).reshape(-1, 3) + base)
        uvs.append(b['tuv'][t].reshape(-1, 2) if b['tuv'] is not None else np.full((len(t) * 3, 2), 0.999, np.float32))
        mats.append(np.full(len(t), len(nb)))
        nb.append(b['file'])
    V = np.concatenate(verts); Fc = np.concatenate(faces); U = np.concatenate(uvs); Mi = np.concatenate(mats)
    me = bpy.data.meshes.new(f'car_{ci:02d}')
    me.from_pydata(V.tolist(), [], Fc.tolist())
    uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', U.astype(np.float32).ravel())
    for f in nb: me.materials.append(BMATS[[b['file'] for b in batches].index(f)])
    me.polygons.foreach_set('material_index', Mi.astype(np.int32))
    ob = bpy.data.objects.new(f'car_{ci:02d}', me); bpy.context.scene.collection.objects.link(ob)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002); bm.to_mesh(me); bm.free()
    size = (c['hi'] - c['lo']).tolist()
    report.append(dict(name=ob.name, tris=int(len(Fc)), size=[round(x, 2) for x in size],
                       at=[round(float(x), 2) for x in c['lo']], batches=nb, pieces=len(c['pieces'])))
    print('%s size %.2f x %.2f x %.2f tris %6d pieces %4d batches %d' % (ob.name, *size, len(Fc), len(c['pieces']), len(nb)))
json.dump(report, open(os.path.join(out, 'cars.json'), 'w'), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'pack.blend'))
