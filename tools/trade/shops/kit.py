"""The goods as real models in Blender (19 Dec 2026), shared by goods.py (the shelf pictures) and atlas.py (the pieces' pictures):
each product built once from its shape and its drawn label, and the camera that sees them square on.

Frame here is Blender's: x right, z up, the viewer at -y looking along +y.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stock  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / 'pipeline/cache/trade/shops/src'
SHOES = ROOT / 'public/data/v1/npc/shoes'
SHAPES = dict(np.load(SRC / 'shapes.npz')) if (SRC / 'shapes.npz').exists() else {}
ROUND = {'tin', 'drum', 'jar', 'oil', 'can', 'bottle'}
ROUGH = {'tin': .38, 'drum': .4, 'jar': .25, 'oil': .2, 'can': .3, 'bottle': .28, 'box': .5, 'pouch': .33, 'flatpouch': .33, 'window': .35,
         'roll': .4, 'flat': .35, 'hair': .35, 'sachet': .33}
PRODUCT = {p[0]: p for fam in (stock.PROVISIONS, stock.COSMETICS, stock.PHONES) for p in fam}


def lin(c):
    if isinstance(c, str):
        c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    _mesh.clear()


_mats, _mesh = {}, {}


def mat(key, image=None, colour='#ffffff', rough=0.6, metal=0.0, bare=False, normal=None, scale=None, tint=None, ao=0.14):
    """a material that only tells what it is: colour, normal, roughness, how shut in it is (AOVs), no light"""
    if key in _mats:
        return _mats[key]
    m = _mats[key] = bpy.data.materials.new(key)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    N, L = t.nodes.new, t.links.new

    def aov(name, sock, alpha=False):
        a = N('ShaderNodeOutputAOV')
        a.aov_name = name
        L(sock, a.inputs[0])
    uv = N('ShaderNodeUVMap')
    if image:
        i = N('ShaderNodeTexImage')
        i.image = bpy.data.images.load(str(image), check_existing=True)
        i.image.alpha_mode = 'CHANNEL_PACKED'
        i.extension = 'REPEAT' if scale else 'EXTEND'
        if scale:
            q = N('ShaderNodeVectorMath')
            q.operation = 'SCALE'
            q.inputs[3].default_value = scale
            L(uv.outputs[0], q.inputs[0])
            L(q.outputs[0], i.inputs[0])
        else:
            L(uv.outputs[0], i.inputs[0])
        c = i.outputs[0]
        if tint:
            x = N('ShaderNodeMix')
            x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
            x.inputs[0].default_value = 1
            x.inputs[7].default_value = lin(tint) + (1,)
            L(c, x.inputs[6])
            c = x.outputs[2]
    else:
        r = N('ShaderNodeRGB')
        r.outputs[0].default_value = lin(colour) + (1,)
        c = r.outputs[0]
    # (a thing's own small difference in shade, one to the next)
    oi = N('ShaderNodeObjectInfo')
    ma = N('ShaderNodeMapRange')
    ma.inputs[3].default_value, ma.inputs[4].default_value = 0.88, 1.06
    L(oi.outputs['Random'], ma.inputs[0])
    hs = N('ShaderNodeVectorMath')
    hs.operation = 'SCALE'
    L(c, hs.inputs[0])
    L(ma.outputs[0], hs.inputs[3])
    aov('alb', hs.outputs[0])
    g = N('ShaderNodeNewGeometry')
    nrm = g.outputs['Normal']
    if normal:
        ni = N('ShaderNodeTexImage')
        ni.image = bpy.data.images.load(str(normal), check_existing=True)
        ni.image.colorspace_settings.name = 'Non-Color'
        L(uv.outputs[0], ni.inputs[0])
        nm = N('ShaderNodeNormalMap')
        nm.inputs[0].default_value = 0.8
        L(ni.outputs[0], nm.inputs[1])
        nrm = nm.outputs[0]
    sp = N('ShaderNodeSeparateXYZ')
    L(g.outputs['Position'], sp.inputs[0])
    ve = N('ShaderNodeVectorMath')
    ve.operation = 'MULTIPLY_ADD'
    ve.inputs[1].default_value = ve.inputs[2].default_value = (.5, .5, .5)
    L(nrm, ve.inputs[0])
    aov('nrm', ve.outputs[0])
    o = N('ShaderNodeAmbientOcclusion')
    o.samples = 4
    o.inputs['Distance'].default_value = ao
    cb = N('ShaderNodeCombineXYZ')
    cb.inputs[0].default_value = rough
    if bare and image:                       # (alpha 0 of a label: bare tin)
        inv = N('ShaderNodeMath')
        inv.operation = 'SUBTRACT'
        inv.inputs[0].default_value = 1
        L(i.outputs[1], inv.inputs[1])
        L(inv.outputs[0], cb.inputs[1])
    else:
        cb.inputs[1].default_value = metal
    L(o.outputs['AO'], cb.inputs[2])
    aov('mat', cb.outputs[0])
    cz = N('ShaderNodeCombineXYZ')
    L(sp.outputs[1], cz.inputs[0])
    cz.inputs[1].default_value = 1.0
    aov('pos', cz.outputs[0])
    e = N('ShaderNodeEmission')
    L(hs.outputs[0], e.inputs[0])
    out = N('ShaderNodeOutputMaterial')
    L(e.outputs[0], out.inputs[0])
    return m


def mesh(key, pos, faces, uv=None, smooth=None, mats=(), mi=None, corner=None, angle=35):
    """`uv` one a vertex, `corner` one a corner"""
    me = bpy.data.meshes.new(key)
    me.from_pydata(np.asarray(pos, float).tolist(), [], [list(map(int, f)) for f in faces])
    if uv is not None or corner is not None:
        l = me.uv_layers.new(name='uv')
        c = corner if corner is not None else np.asarray(uv)[np.concatenate([np.asarray(f) for f in faces])]
        l.data.foreach_set('uv', np.asarray(c, np.float32).reshape(-1))
    for m in mats:
        me.materials.append(m)
    if mi is not None:
        me.polygons.foreach_set('material_index', np.asarray(mi, np.int32))
    if smooth:
        me.shade_smooth()
        if angle < 180:
            me.set_sharp_from_angle(angle=math.radians(angle))
    me.update()
    return me


def put(me, at=(0, 0, 0), turn=0.0, tilt=0.0, roll=0.0, scale=1.0, col=None):
    o = bpy.data.objects.new(me.name, me)
    o.location, o.rotation_euler = at, (tilt, roll, turn)
    o.scale = (scale,) * 3 if np.isscalar(scale) else scale
    (col or bpy.context.scene.collection).objects.link(o)
    return o


# ---------------------------------------------------------------- shapes, foot at z 0, centred in x and y

def s_box(w, h, d, r=0.0):
    x, y = w / 2, d / 2
    if r <= 0:
        p = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)]
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]
        return np.array(p), f
    import bmesh
    b = bmesh.new()
    p, f = s_box(w, h, d)
    vs = [b.verts.new(q) for q in p]
    for q in f:
        b.faces.new([vs[k] for k in q])
    bmesh.ops.bevel(b, geom=b.edges[:], offset=r, segments=2, affect='EDGES', profile=0.5)
    b.verts.index_update()
    out = np.array([v.co[:] for v in b.verts]), [tuple(v.index for v in q.verts) for q in b.faces]
    b.free()
    return out


def s_lathe(prof, n=32):
    """[(r, z)...] from the foot up"""
    p, f = [], []
    for r, z in prof:
        for k in range(n):
            a = 2 * math.pi * k / n
            p.append((max(r, 1e-5) * math.sin(a), -max(r, 1e-5) * math.cos(a), z))
    for j in range(len(prof) - 1):
        for k in range(n):
            q = (k + 1) % n
            f.append((j * n + k, j * n + q, (j + 1) * n + q, (j + 1) * n + k))
    return np.array(p), f


def s_tin(w, h, d):
    r, e = w / 2, 0.0022
    prof = [(0, .003), (r - .005, .003), (r - .004, 0), (r, .0005), (r, .004), (r - .0016, .006)]
    prof += [(r - .0016, h - .006), (r, h - .004), (r, h - .0005), (r - .003, h), (r - .005, h - .003), (0, h - .003)]
    return s_lathe(prof)


def s_can(w, h, d):
    r = w / 2
    return s_lathe([(0, .004), (r - .012, .004), (r - .009, 0), (r, .011), (r, h - .014), (r - .006, h - .003), (r - .006, h), (r - .009, h), (r - .011, h - .004), (0, h - .004)])


def s_lidtub(w, h, d):
    r, k = w / 2, h * 0.68
    prof = [(0, 0), (r - .004, 0), (r - .002, .003), (r - .002, k), (r, k + .001), (r, h - .004), (r - .004, h), (0, h)]
    return s_lathe(prof)


def s_roll(w, h, d):
    """a packet of biscuits on its side: round along x, its ends twisted in"""
    r, n, p, f = h / 2, 24, [], []
    xs = [(-.5, .25), (-.475, .8), (-.46, .97), (-.2, 1), (.2, 1), (.46, .97), (.475, .8), (.5, .25)]
    for x, q in xs:
        for k in range(n):
            a = 2 * math.pi * k / n
            p.append((x * w, -r * q * math.cos(a), r + r * q * math.sin(a)))
    for j in range(len(xs) - 1):
        for k in range(n):
            q = (k + 1) % n
            f.append((j * n + k, (j + 1) * n + k, (j + 1) * n + q, j * n + q))
    return np.array(p), [g[::-1] for g in f]


def s_grid(w, h, depth, nx=24, nz=36, rnd=None):
    """a flat pack: front and back pillows meeting at the edge"""
    p, f = [], []
    rnd = rnd or random.Random(1)
    ph = [(rnd.uniform(1, 4), rnd.uniform(1, 4), rnd.uniform(0, 6)) for _ in range(5)]
    for s in (-1, 1):
        o = len(p)
        for j in range(nz + 1):
            for i in range(nx + 1):
                x, z = i / nx, j / nz
                e = min(1, 9 * x * (1 - x)) * min(1, 7 * z * (1 - z))
                cr = sum(math.sin(a * 6.28 * x + b * 5 * z + c) for a, b, c in ph) * .02
                p.append(((x - .5) * w, s * (depth / 2) * max(0, e ** .6 * (1 + cr)), z * h))
        for j in range(nz):
            for i in range(nx):
                a = o + j * (nx + 1) + i
                q = (a, a + 1, a + nx + 2, a + nx + 1)
                f.append(q if s < 0 else q[::-1])
    return np.array(p), f


def s_fold(w, h, d, rnd):
    """a folded cloth lying on a stack: its round fold in front, edges a little uneven"""
    n, m = 14, 10
    p, f = [], []
    wob = [rnd.uniform(-1, 1) for _ in range(4)]
    prof = []
    for k in range(n + 1):                            # (under, round the front, over the top)
        a = math.pi * (k / n) - math.pi / 2
        prof.append((-d / 2 + h / 2 - h / 2 * math.cos(a), h / 2 + h / 2 * math.sin(a)))
    prof = [(d / 2, 0)] + prof + [(d / 2, h)]
    for i in range(m + 1):
        x = i / m
        dy = .006 * (wob[0] * math.sin(3 * x + wob[1] * 3) + wob[2] * .5 * math.sin(9 * x + wob[3]))
        dz = .0022 * math.sin(7 * x + wob[1] * 6)
        for y, z in prof:
            p.append(((x - .5) * w, y + dy, max(0, z + dz * (z / h))))
    c = len(prof)
    for i in range(m):
        for k in range(c - 1):
            a = i * c + k
            f.append((a, a + c, a + c + 1, a + 1))
    for i in (0, m):
        ring = [i * c + k for k in range(c)]
        f.append(ring if i == 0 else ring[::-1])
    return np.array(p), f, c


# ---------------------------------------------------------------- products

def label_uv(P, F, w, h, d, style, turned=False):
    """the elevation laid on: straight from the front on flat goods, round on round ones"""
    out = []
    for f in F:
        q = P[list(f)]
        if style in ROUND:
            a = np.arctan2(q[:, 0], -q[:, 1]) / (2 * math.pi) + .5
            rr = np.hypot(q[:, 0], q[:, 1])
            if a.max() - a.min() > .5:
                a = np.where(a < .5, a + 1, a)
            a = np.where(rr < 1e-3, a[rr >= 1e-3].mean() if (rr >= 1e-3).any() else .5, a)
            out.append(np.stack([a, q[:, 2] / h], 1))
        else:
            out.append(np.stack([np.clip(q[:, 0] / w + .5, .012, .988), np.clip(q[:, 2] / h, .012, .988)], 1))
    return np.concatenate(out)


def product(pid, v):
    """a product's mesh, its foot at 0, the front towards -y"""
    key = f'{pid}_{v}'
    if key in _mesh:
        return _mesh[key]
    _, shape, (w, h, d), style, *_ = PRODUCT[pid]
    if shape.startswith('pack:'):
        k = shape[5:]
        P, F = SHAPES['p' + k].copy(), SHAPES['t' + k]
        P = P * (np.array([w, d, h]) / np.ptp(P, 0))
        F = [tuple(f) for f in F]
    elif shape in ('tin', 'can', 'lidtub', 'roll'):
        P, F = globals()['s_' + shape](w, h, d)
    elif shape == 'corned':
        P, F = s_box(w, h, d, .009)
        P[:, :2] *= (1 - .1 * (P[:, 2:3] / h))
    elif shape == 'sardine':
        P, F = s_box(w, h, d, .008)
    elif shape == 'pouch-flat':
        P, F = s_grid(w, h, d)
    elif shape == 'roll4':
        P, F = s_grid(w, h, d)
    elif shape == 'card':
        P, F = s_box(w, h, .002)
    else:
        P, F = s_box(w, h, d, min(.0016, h * .06))
    m = mat(key, SRC / 'labels' / f'{key}.png', rough=ROUGH.get(style, .45), bare=True)
    me = mesh(key, P, F, corner=label_uv(P, F, w, h, d, style), smooth=True, mats=[m], angle=40)
    _mesh[key] = me
    return me


def plain(key, P, F, colour, smooth=True, rough=.5, metal=0.0, angle=40):
    if key not in _mesh:
        _mesh[key] = mesh(key, P, F, smooth=smooth, mats=[mat('c' + colour + str(rough) + str(metal), colour=colour, rough=rough, metal=metal)], angle=angle, uv=np.zeros((len(P), 2)))
    return _mesh[key]


def tube(key, pts, r, colour, n=8, rough=.4, metal=0.0):
    pts = [np.asarray(p, float) for p in pts]
    P, F = [], []
    u = None
    for i, p in enumerate(pts):
        t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        u = np.cross(t, (0, 0, 1) if abs(t[2]) < .9 else (1, 0, 0)) if u is None else u - t * (u @ t)
        u /= np.linalg.norm(u)
        v = np.cross(t, u)
        for k in range(n):
            a = 2 * math.pi * k / n
            P.append(p + r * (math.cos(a) * u + math.sin(a) * v))
    for i in range(len(pts) - 1):
        for k in range(n):
            q = (k + 1) % n
            F.append((i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k))
    return plain(key, np.array(P), F, colour, rough=rough, metal=metal, angle=180)


def garment(name):
    """(mesh, hung by): its neck or waist at z 0"""
    from patterns import GARMENTS
    key = 'g-' + name
    if key not in _mesh:
        z = np.load(SRC / 'garments' / f'{name}.npz')
        me = mesh(key, z['pos'], z['faces'], uv=z['uv'], smooth=True, mats=[mat(key, SRC / 'garments' / f'{name}.png', rough=.85)], angle=180)
        _mesh[key] = me
    return _mesh[key], GARMENTS[name][1]


def hung(name, at, turn=0.0, roll=0.0, scale=1.0, rnd=None, rail=.075):
    """a garment on its hanger, the hook over the rail at `at`"""
    rnd = rnd or random.Random(0)
    me, by = garment(name)
    c = rnd.choice(['#1b1a1c', '#e8e6e0', '#1f4fa3', '#8a5a2c'])
    hook = [(0, 0, 0), (.012, 0, .012), (.012, 0, .026), (0, 0, .034), (-.012, 0, .026)]
    o = np.array([0, 0, -rail]) * scale
    q = lambda v: np.asarray(at) + np.array([math.cos(turn) * v[0] - math.sin(turn) * v[1], math.sin(turn) * v[0] + math.cos(turn) * v[1], v[2]])
    put(tube('hook', [(p[0], p[1], p[2] * 1 + .0) for p in hook], .0016, '#c9ccd0', metal=1), q(o + [0, 0, .04]), turn, scale=1)
    if by == 'hanger':
        arm = [(-.14, 0, -.05), (-.085, 0, -.016), (0, 0, .036), (.085, 0, -.016), (.14, 0, -.05)]
        put(tube('arm' + c, arm, .005, c), q(o), turn, roll=roll, scale=scale)
    else:
        put(tube('bar' + c, [(-.16, 0, .03), (0, 0, .036), (.16, 0, .03)], .0045, c), q(o), turn, scale=scale)
        for s in (-.135, .135):
            P, F = s_box(.02, .055, .016)
            put(plain('clip', P, F, '#c9ccd0', smooth=False, metal=1), q(o + [s * scale, 0, -.02]), turn)
    put(me, q(o + ([0, 0, 0] if by == 'hanger' else [0, 0, 0])), turn, roll=roll, scale=scale)


def shoe(model, side='L', tint=None, level=None):
    """a shoe, sole at 0, toe towards -y, 0.27 m long"""
    key = f'shoe-{model}-{side}-{tint}'
    if key in _mesh:
        return _mesh[key]
    d = SHOES / model
    j = json.loads((d / 'shoe.json').read_text())
    s = next((q for q in j['sides'] if q['side'] == side), j['sides'][0])
    flip = -1 if s['side'] != side else 1
    b = (d / 'mesh.bin').read_bytes()
    nv, nt, a = s['vertices'], s['triangles'], s['at']
    p = np.frombuffer(b, '<f4', nv * 3, a['pos']).reshape(-1, 3)
    uv = np.frombuffer(b, '<f4', nv * 2, a['uv']).reshape(-1, 2)
    i = np.frombuffer(b, '<u4', nt * 3, a['index']).reshape(-1, 3)
    P = np.stack([p[:, 0] * flip, -p[:, 2], p[:, 1]], 1)        # (toe along +z there, -y here; x kept: a mirror)
    P = P * (.27 / np.ptp(P[:, 1]))
    P -= [(P[:, 0].min() + P[:, 0].max()) / 2, (P[:, 1].min() + P[:, 1].max()) / 2, P[:, 2].min()]
    q = P[i]
    vol = np.einsum('ij,ij->i', q[:, 0], np.cross(q[:, 1], q[:, 2])).sum()
    if vol < 0:
        i = i[:, ::-1]
    ms, mi = [], np.zeros(nt, np.int32)
    for k, g in enumerate(s['groups']):
        m = j['materials'][g['material']]
        mi[g['first']:g['first'] + g['count']] = k
        image = d / m['map'] if m.get('map') else None
        if tint and model in ('clogs', 'slides', 'sneakers', 'suede-sneaker', 'leather-shoes'):
            # (dark as they come, or a maker's mark in the picture: flat colours, the sole in its own)
            image = None
        c = m.get('color', [1, 1, 1])
        ms.append(mat(f'{key}-{k}', image, colour=c if not tint else tint, rough=.55, tint=tint if image else None, normal=d / m['normalMap'] if m.get('normalMap') else None))
    if tint and model in ('sneakers', 'suede-sneaker', 'leather-shoes'):
        ms.append(mat(f'{key}-sole', colour='#16110e' if model == 'leather-shoes' else '#e9e6dd', rough=.6))
        z = P[i][:, :, 2].mean(1)
        mi[z < (.02 if model == 'leather-shoes' else .03)] = len(ms) - 1
    _mesh[key] = mesh(key, P, i, uv=np.stack([uv[:, 0], 1 - uv[:, 1]], 1), smooth=True, mats=ms, mi=mi, angle=50)
    return _mesh[key]


# ---------------------------------------------------------------- the picture

def shoot(path, x0, x1, z0, z1, px, samples=24, back=True, look=None):
    """what stands between x0..x1, z0..z1 seen square on from -y, `px` a metre: path.npz of alb, nrm, mat, pos (float16)"""
    import OpenImageIO as oiio
    sc = bpy.context.scene
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(c)
    sc.camera = c
    c.data.type = 'ORTHO'
    c.data.clip_end = 20
    W, H = round((x1 - x0) * px), round((z1 - z0) * px)
    c.data.ortho_scale = max(x1 - x0, z1 - z0)
    c.location = ((x0 + x1) / 2, -6, (z0 + z1) / 2)
    c.rotation_euler = (math.pi / 2, 0, 0)
    if look:
        look(c)
    r = sc.render
    r.engine = 'CYCLES'
    cy = sc.cycles
    cy.samples, cy.use_denoising, cy.max_bounces, cy.use_adaptive_sampling = samples, False, 0, False
    cy.pixel_filter_type, cy.filter_width = 'BLACKMAN_HARRIS', 1.5
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
    r.film_transparent = True
    r.threads_mode, r.threads = 'FIXED', 5
    vl = sc.view_layers[0]
    for n in ('alb', 'nrm', 'mat', 'pos'):
        a = vl.aovs.add()
        a.name = n
        a.type = 'COLOR'
    r.image_settings.media_type = 'MULTI_LAYER_IMAGE'
    r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
    r.image_settings.color_depth = '32'
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    r.filepath = str(path.with_suffix('.exr'))
    bpy.ops.render.render(write_still=True)
    f = oiio.ImageInput.open(str(path.with_suffix('.exr')))
    out, k = {}, 0
    while f.seek_subimage(k, 0):
        sp = f.spec()
        n = sp.channelnames[0].split('.')[-2]
        if n in ('alb', 'nrm', 'mat', 'pos'):
            out[n] = f.read_image(k, 0, 0, 3, 'float').reshape(sp.height, sp.width, 3).astype(np.float16)
        k += 1
    f.close()
    path.with_suffix('.exr').unlink()
    np.savez(path.with_suffix('.npz'), **out)
    print('SHOT', path.name, W, H, flush=True)
