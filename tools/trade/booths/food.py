"""The food and goods on the kiosks' signs, trays and shelves, made here and photographed in Blender: nothing taken from the
web, no real pack (docs/worklog/markets-booths.md), 19 Dec 2026.

  dish0..4     plates for the round stickers: jollof and chicken, fried rice and salad, noodles and egg, waakye, kenkey and fish
  beds         friedrice jollof waakye stew spag chicken eggs fish sweets: straight down, with their normals and heights
  fridge       a drinks fridge's shelves from the front

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/booths/food.py -- [name,name]
  -> pipeline/cache/trade/booths/src/<name>.png, <name>_n.png (normals), <name>_h.png (heights)"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

OUT = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/booths/src'
OUT.mkdir(parents=True, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
only = args[0].split(',') if args else None
rnd = random.Random(7)
lin = lambda c: tuple(((int(c[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5))


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.75
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising = 64, True
    sc.view_settings.view_transform = 'Standard'
    sc.render.threads_mode, sc.render.threads = 'FIXED', 4
    sc.render.film_transparent = True
    return sc


def mat(name, a, b=None, rough=0.5, scale=60, spec=0.5, bump=0.0, sss=0.0, stretch=None):
    """a surface of two colours mixed by noise, a little different on each object"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t, p = m.node_tree, m.node_tree.nodes['Principled BSDF']
    nz, tc, oi = t.nodes.new('ShaderNodeTexNoise'), t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeObjectInfo')
    mp = t.nodes.new('ShaderNodeMapping')
    if stretch:
        mp.inputs['Scale'].default_value = stretch
    t.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nz.noise_dimensions = '4D'
    nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value = scale, 5
    t.links.new(mp.outputs[0], nz.inputs['Vector'])
    t.links.new(oi.outputs['Random'], nz.inputs['W'])
    r = t.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = 0.35, 0.65
    r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*lin(a), 1), (*lin(b or a), 1)
    t.links.new(nz.outputs['Fac'], r.inputs[0])
    h = t.nodes.new('ShaderNodeHueSaturation')
    ma = t.nodes.new('ShaderNodeMapRange')
    ma.inputs[3].default_value, ma.inputs[4].default_value = 0.8, 1.15
    t.links.new(oi.outputs['Random'], ma.inputs[0])
    t.links.new(ma.outputs[0], h.inputs['Value'])
    t.links.new(r.outputs[0], h.inputs['Color'])
    t.links.new(h.outputs[0], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = spec
    if sss:
        p.inputs['Subsurface Weight'].default_value, p.inputs['Subsurface Scale'].default_value = sss, 0.003
    if bump:
        bp = t.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value, bp.inputs['Distance'].default_value = bump, 0.002
        t.links.new(nz.outputs['Fac'], bp.inputs['Height'])
        t.links.new(bp.outputs[0], p.inputs['Normal'])
    return m


def obj(me, m=None, at=(0, 0, 0), rot=(0, 0, 0), s=1):
    o = bpy.data.objects.new(me.name, me)
    if m and not me.materials:
        me.materials.append(m)
    o.matrix_world = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*((s,) * 3 if not isinstance(s, tuple) else s), 1))
    bpy.context.scene.collection.objects.link(o)
    return o


def ball(name, size, lumps=0.0, f=30, seg=16, seed=0):
    """an egg of three half axes, its skin pushed about by noise"""
    import bmesh
    from mathutils import noise
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2), radius=1)
    for v in bm.verts:
        p = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if lumps:
            p *= 1 + lumps * noise.noise(p * f + Vector((seed * 9.1, 0, 0))) + 0.4 * lumps * noise.noise(p * f * 3)
        v.co = p
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    for q in me.polygons:
        q.use_smooth = True
    return me


def lathe(name, prof, n=24, flat=1.0):
    v, f = [], []
    for r, z in prof:
        v += [(r * math.cos(2 * math.pi * k / n), flat * r * math.sin(2 * math.pi * k / n), z) for k in range(n)]
    for j in range(len(prof) - 1):
        f += [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for k in range(n)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    for q in me.polygons:
        q.use_smooth = True
    return me


def dome(x, y, r, h):
    d = min(1, math.hypot(x, y) / r)
    return h * math.sqrt(max(0, 1 - d * d * 0.96))


def grains(m, count, r, h, size=(0.0036, 0.0011, 0.0011), square=False, deep=0.004, at=(0, 0, 0)):
    """grains laid over a mound (or a flat square bed), most of them lying down"""
    mes = []
    for k in range(5):
        me = ball('grain', tuple(x * rnd.uniform(0.85, 1.15) for x in size), 0.08, 400, 8, k)
        me.materials.append(m)
        mes.append(me)
    for _ in range(count):
        if square:
            x, y, z = rnd.uniform(-r, r), rnd.uniform(-r, r), 0
        else:
            a, d = rnd.uniform(0, 2 * math.pi), r * math.sqrt(rnd.random())
            x, y = d * math.cos(a), d * math.sin(a)
            z = dome(x, y, r, h)
        obj(rnd.choice(mes), None, (at[0] + x, at[1] + y, at[2] + z + rnd.uniform(-deep, deep * 0.4)), (0, rnd.gauss(0, 0.35), rnd.uniform(0, 6.28)))


def mound(m, r, h, at=(0, 0, 0)):
    obj(lathe('mound', [(r * k / 10, dome(r * k / 10, 0, r, h) - 0.003) for k in range(10, -1, -1)], 32), m, at)


def bits(m, count, r, h, size, lumps=0.3, square=False, up=0.002, at=(0, 0, 0)):
    mes = []
    for k in range(5):
        me = ball('bit', tuple(x * rnd.uniform(0.8, 1.2) for x in size), lumps, 200, 10, k + 3)
        me.materials.append(m)
        mes.append(me)
    for _ in range(count):
        a, d = rnd.uniform(0, 6.28), r * math.sqrt(rnd.random()) * 0.95
        x, y = (rnd.uniform(-r, r), rnd.uniform(-r, r)) if square else (d * math.cos(a), d * math.sin(a))
        obj(rnd.choice(mes), None, (at[0] + x, at[1] + y, at[2] + (0 if square else dome(x, y, r, h)) + up), (rnd.uniform(-.6, .6), rnd.uniform(-.6, .6), rnd.uniform(0, 6.28)))


def drum(m, bone, at, rot, s=1.0, k=0):
    """a fried drumstick"""
    o = ball('drum', (0.052, 0.030, 0.026), 0.35, 38, 40, k)
    for v in o.vertices:
        t = (v.co.x + 0.052) / 0.104
        q = 0.42 + 0.75 * min(1, max(0, (t - 0.05) * 1.25))
        v.co.y *= q
        v.co.z *= q
    obj(o, m, at, rot, s)
    R = Euler(rot).to_matrix()
    obj(ball('bone', (0.016, 0.0055, 0.0055), 0.1, 90, 12, k), bone, Vector(at) + R @ Vector((-0.058 * s, 0, 0)), rot, s)


def thigh(m, at, rot, s=1.0, k=0):
    obj(ball('thigh', (0.046, 0.034, 0.020), 0.5, 34, 40, k + 11), m, at, rot, s)


KITFISH = OUT.parents[1] / 'kitfish'                           # (tools/trade/kitfish.py: the sea's own fish, the Fish Kit's, CC0, fried)


def fish(m, at, rot, s=1.0, k=0):
    """a whole fried sardinella 0.2 m long lying on its side, its head towards -x, its body and tail curled a little"""
    z = np.load(KITFISH / 'sardinella-fried.npz')
    p, t = z['p'].reshape(-1, 3).astype(float) * 0.2, z['t'].reshape(-1, 2).astype(float)
    _, first, i = np.unique(np.round(np.concatenate([p * 50000, t * 8000], 1)).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    i = i.reshape(-1, 3)
    i = i[(i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])]
    p, t = p[first], t[first]
    v = np.stack([-p[:, 0], -p[:, 1], p[:, 2]], 1)
    if k % 2:                                               # (as many with the back up the tray as down it)
        v[:, 1], v[:, 2] = -v[:, 1], -v[:, 2]
    x = v[:, 0] / 0.2 + 0.5
    v[:, 1] += 0.012 * np.sin(x * 2.4 + k) * (1 if k % 3 else -1)
    v[:, 2] += 0.014 * x ** 3
    me = bpy.data.meshes.new('fish')
    me.from_pydata(v.tolist(), [], i.tolist())
    uv = me.uv_layers.new(name='uv')
    uv.data.foreach_set('uv', np.stack([t[i.reshape(-1), 0], 1 - t[i.reshape(-1), 1]], 1).reshape(-1).astype(np.float32))
    for q in me.polygons:
        q.use_smooth = True
    obj(me, m, at, rot, s)


def FRIED(name='friedfish', tone=1.0):
    """its skin out of the oil: its own scales and markings browned, the crust as a relief, a little lighter or darker on each"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t, p = m.node_tree, m.node_tree.nodes['Principled BSDF']
    c, h = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeTexImage')
    c.image, h.image = bpy.data.images.load(str(KITFISH / 'sardinella-fried.png')), bpy.data.images.load(str(KITFISH / 'sardinella-fried_h.png'))
    h.image.colorspace_settings.name = 'Non-Color'
    g, oi, mr = t.nodes.new('ShaderNodeHueSaturation'), t.nodes.new('ShaderNodeObjectInfo'), t.nodes.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 0.72 * tone, 1.12 * tone
    t.links.new(oi.outputs['Random'], mr.inputs['Value'])
    t.links.new(mr.outputs[0], g.inputs['Value'])
    t.links.new(c.outputs['Color'], g.inputs['Color'])
    t.links.new(g.outputs[0], p.inputs['Base Color'])
    b = t.nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value, b.inputs['Distance'].default_value = 0.5, 0.0015
    t.links.new(h.outputs['Color'], b.inputs['Height'])
    t.links.new(b.outputs[0], p.inputs['Normal'])
    p.inputs['Roughness'].default_value = 0.36
    p.inputs['Specular IOR Level'].default_value = 0.6
    return m


def EYE():
    return bpy.data.materials.get('eye') or mat('eye', '#d8d2c0', '#8a8478', 0.2)


def halfegg(at, rot=(0, 0, 0), s=1.0):
    w = bpy.data.materials.get('white') or mat('white', '#f4efe2', '#fbf8f0', 0.35, sss=0.2)
    y = bpy.data.materials.get('yolk') or mat('yolk', '#e8a81c', '#f0bf3a', 0.7, 300)
    me = ball('egg', (0.028, 0.021, 0.02), 0, 1, 28)
    for v in me.vertices:
        v.co.z = min(v.co.z, 0)
    obj(me, w, at, rot, s)
    R = Euler(rot).to_matrix()
    obj(ball('yo', (0.0125, 0.0125, 0.003), 0.05, 200, 20), y, Vector(at) + R @ Vector((-0.002, 0, 0.0)), rot, s)


def strands(m, count, r, h, rad=0.0012, square=False, seed=3):
    """noodles: long curls lying over each other"""
    q = random.Random(seed)
    c = bpy.data.curves.new('n', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.resolution_u = '3D', rad, 2, 6
    for _ in range(count):
        s = c.splines.new('NURBS')
        n = 26
        s.points.add(n - 1)
        s.order_u = 4
        a, d = q.uniform(0, 6.28), r * math.sqrt(q.random()) * 0.8
        x, y = (q.uniform(-r, r), q.uniform(-r, r)) if square else (d * math.cos(a), d * math.sin(a))
        head, wob, ph = q.uniform(0, 6.28), q.uniform(0.35, 0.75), q.uniform(0, 6)
        lift = q.uniform(-0.004, 0.005)
        for k in range(n):
            e = math.hypot(x, y)
            if not square and e > r * 0.92:
                head = math.atan2(-y, -x) + q.uniform(-.5, .5)
            z = (0 if square else dome(x, y, r, h)) + lift + 0.002 * math.sin(k * 1.7 + ph)
            s.points[k].co = (x, y, z, 1)
            head += wob * math.sin(k * 0.8 + ph) * 0.9 + 0.12
            x += 0.0062 * math.cos(head)
            y += 0.0062 * math.sin(head)
    o = bpy.data.objects.new('n', c)
    c.materials.append(m)
    bpy.context.scene.collection.objects.link(o)


def discs(m, pts, r, t, rot=0.25):
    me = lathe('slice', [(0, 0), (r, 0), (r, t), (r * 0.9, t), (0, t * 0.8)], 24)
    for x, y, z in pts:
        obj(me, m, (x, y, z), (rnd.uniform(-rot, rot), rnd.uniform(-rot, rot), rnd.uniform(0, 6)))


def plate(c='#f4f2ec', r=0.135):
    obj(lathe('plate', [(0, 0.004), (r * 0.66, 0.004), (r * 0.74, 0.010), (r * 0.97, 0.021), (r, 0.0215), (r * 0.99, 0.018), (r * 0.7, 0), (0, 0)], 72), mat('plate', c, c, 0.18))


def salad(x, y, n=26):
    g, w, r = mat('lettuce', '#4f8a2c', '#8fb84a', 0.45, 40, bump=0.4), mat('cab', '#dfe6c0', '#f1f2df', 0.45, 40), mat('tom', '#c22a14', '#d8452a', 0.25, 60)
    for k in range(n):
        me = ball('shred', (rnd.uniform(0.012, 0.022), 0.0022, 0.001), 0.6, 90, 10, k)
        obj(me, g if k % 3 else w, (x + rnd.gauss(0, 0.014), y + rnd.gauss(0, 0.014), 0.012 + rnd.random() * 0.014), (rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), rnd.uniform(0, 6.3)))
    discs(r, [(x - 0.012, y + 0.01, 0.028), (x + 0.016, y - 0.008, 0.027)], 0.017, 0.004)


CHICK = lambda: mat('chicken', '#7d3a10', '#c67a2a', 0.42, 55, 0.6, 0.9)
BONE = lambda: mat('bone', '#e6dcc4', '#cbb998', 0.6)


# ---- the photographs
def shoot(name, px, half, ortho=True, up=2.0, passes=True, deep=0.04, zmid=0.0, sun=2.2, width=None):
    sc = bpy.context.scene
    s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    s.data.energy, s.data.angle = sun, 0.6 if ortho else 0.25
    s.rotation_euler = (math.radians(24), math.radians(-28), 0)
    sc.collection.objects.link(s)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start = 0.01
    w, h = px if isinstance(px, tuple) else (px, px)
    sc.render.resolution_x, sc.render.resolution_y = w, h
    if ortho:
        cam.data.type, cam.data.ortho_scale = 'ORTHO', 2 * half * max(1, w / h) if width is None else width
        cam.location = (0, 0, up)
    else:
        cam.data.lens = 85
        d = Vector((0, -0.45, 1)).normalized()
        cam.location = d * half * 85 / 18 * 1.02
        cam.rotation_euler = (Vector((0, 0, 0.008)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    if passes:
        bake(sc, name, deep, zmid)
    print('SHOT', name, flush=True)


def bake(sc, name, deep, zmid, axis='z'):
    """the same view again in normals, then in heights (0 the lowest, 1 the highest)"""
    sc.cycles.samples, sc.cycles.use_denoising = 16, False
    sc.view_settings.view_transform = 'Raw'
    for k in ('n', 'h'):
        m = bpy.data.materials.new(k)
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        g, e, o = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial')
        v = t.nodes.new('ShaderNodeVectorMath')
        if k == 'n':
            v.operation = 'MULTIPLY_ADD'
            v.inputs[1].default_value = v.inputs[2].default_value = (0.5, 0.5, 0.5)
            t.links.new(g.outputs['Normal'], v.inputs[0])
            t.links.new(v.outputs[0], e.inputs[0])
        else:
            x, r = t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeMapRange')
            t.links.new(g.outputs['Position'], x.inputs[0])
            t.links.new(x.outputs[2], r.inputs[0])
            r.inputs[1].default_value, r.inputs[2].default_value = zmid - deep / 2, zmid + deep / 2
            t.links.new(r.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], o.inputs[0])
        bpy.context.view_layer.material_override = m
        sc.render.filepath = str(OUT / f'{name}_{k}.png')
        bpy.ops.render.render(write_still=True)
    bpy.context.view_layer.material_override = None


def do(name):
    return only is None or name in only


# ---- plates
if do('dish0'):                                # jollof, two drumsticks, salad
    fresh()
    plate()
    m = mat('jollof', '#c8500f', '#dd7420', 0.35, 120)
    mound(mat('jm', '#b0440e'), 0.082, 0.040, (-0.012, 0.014, 0.004))
    grains(m, 5200, 0.084, 0.040, at=(-0.012, 0.014, 0.004))
    bits(mat('pep', '#1f6b22', '#3d8a2c', 0.3), 22, 0.08, 0.040, (0.004, 0.003, 0.002), at=(-0.012, 0.014, 0.004))
    drum(CHICK(), BONE(), (0.035, -0.052, 0.034), (0.2, -0.1, 0.5), 0.95, 1)
    drum(CHICK(), BONE(), (-0.035, -0.062, 0.03), (0.1, -0.1, -0.4), 0.9, 4)
    salad(0.085, 0.035)
    shoot('dish0', 336, 0.142, False, passes=False)
if do('dish1'):                                # fried rice, chicken, salad, shito
    fresh()
    plate()
    m = mat('fried', '#e3bd62', '#f0d791', 0.35, 120)
    mound(mat('fm', '#cfa54e'), 0.088, 0.044, (0.008, 0.02, 0.004))
    grains(m, 5600, 0.09, 0.044, at=(0.008, 0.02, 0.004))
    for c, d in (('#e2701a', '#ee8a2c'), ('#3f8f2a', '#62ab3c'), ('#b93a22', '#cf5a38'), ('#f3dd7a', '#f8eaa6')):
        bits(mat(c, c, d, 0.35), 34, 0.086, 0.044, (0.0042, 0.0035, 0.003), at=(0.008, 0.02, 0.004))
    thigh(CHICK(), (-0.045, -0.052, 0.03), (0.1, 0.1, 0.4), 1, 2)
    drum(CHICK(), BONE(), (0.03, -0.062, 0.03), (0.1, -0.1, 0.25), 0.95, 6)
    obj(ball('shito', (0.022, 0.019, 0.008), 0.35, 90, 24), mat('shito', '#1d0c07', '#3a1a0c', 0.2, 150, bump=0.7), (-0.092, 0.012, 0.012))
    shoot('dish1', 336, 0.142, False, passes=False)
if do('dish2'):                                # noodles, vegetables, an egg
    fresh()
    plate('#20222a')
    mound(mat('nm', '#b9852f'), 0.085, 0.034, (0, 0, 0.005))
    strands(mat('noodle', '#e0a945', '#efc56c', 0.28, 30), 240, 0.094, 0.036)
    for c, d in (('#e2701a', '#ee8a2c'), ('#3f8f2a', '#62ab3c'), ('#b93a22', '#cf5a38')):
        bits(mat(c, c, d, 0.35), 26, 0.08, 0.040, (0.008, 0.0028, 0.002), 0.4, at=(0, 0, 0.005), up=0.004)
    halfegg((-0.03, -0.036, 0.048), (0.25, -0.25, 0.4), 1.15)
    halfegg((0.034, -0.030, 0.048), (0.25, 0.2, 2.2), 1.15)
    bits(mat('sausage', '#a03a1c', '#c25a34', 0.3), 12, 0.075, 0.042, (0.010, 0.010, 0.0035), 0.1, at=(0, 0, 0.005), up=0.004)
    shoot('dish2', 336, 0.142, False, passes=False)
if do('dish3'):                                # waakye with spaghetti, gari, egg, stew
    fresh()
    plate()
    m = mat('waak', '#6b3a28', '#8d5540', 0.45, 120)
    mound(mat('wm', '#5c3022'), 0.076, 0.038, (0.02, 0.02, 0.004))
    grains(m, 4300, 0.078, 0.038, at=(0.02, 0.02, 0.004))
    bits(mat('bean', '#3a160e', '#6a2c1c', 0.3), 90, 0.076, 0.038, (0.0055, 0.0035, 0.003), 0.1, at=(0.02, 0.02, 0.004))
    obj(ball('st', (0.042, 0.034, 0.012), 0.3, 60, 30), mat('stew2', '#8e1c08', '#c23a10', 0.16, 90, 0.8, 0.8), (0.03, -0.055, 0.022))
    thigh(CHICK(), (0.052, -0.05, 0.04), (0.1, 0.1, 0.9), 0.8, 5)
    halfegg((-0.035, -0.03, 0.036), (0.2, -0.2, 0.2), 1.2)
    strands(mat('spag', '#eccb78', '#f3dc9c', 0.3, 30), 46, 0.034, 0.02, 0.0011)
    for o in [o for o in bpy.context.scene.objects if o.name.startswith('n')][-1:]:
        o.location = (-0.072, 0.02, 0.008)
    shoot('dish3', 336, 0.142, False, passes=False)
KENKEY = lambda: mat('kenkey', '#a79456', '#cbbd86', 0.6, 14, 0.4, 1.0, stretch=(1, 1, 0.18))
if do('dish4'):                                # kenkey, fried fish, pepper
    fresh()
    plate('#e9e4d6')
    ks = KENKEY()
    obj(ball('k', (0.046, 0.044, 0.038), 0.12, 24, 48, 1), ks, (-0.045, 0.042, 0.036), (0.3, 0.2, 0))
    obj(ball('k', (0.044, 0.043, 0.037), 0.12, 24, 48, 2), ks, (0.048, 0.048, 0.035), (-0.2, 0.4, 1))
    f = FRIED()
    fish(f, (0.0, -0.028, 0.022), (0, 0, 0.12), 1.05, 1)
    fish(f, (0.01, -0.062, 0.02), (0, 0, -0.1), 0.95, 2)
    obj(ball('pe', (0.026, 0.02, 0.009), 0.35, 80, 24), mat('pepper', '#b2240c', '#e0521a', 0.2, 110, 0.8, 0.8), (-0.088, -0.02, 0.018))
    obj(ball('pe', (0.016, 0.013, 0.007), 0.35, 80, 24), mat('shito', '#1d0c07', '#3a1a0c', 0.2, 150, bump=0.7), (0.104, 0.004, 0.018))
    discs(mat('onion', '#e8d8e0', '#b06a90', 0.3), [(-0.07, -0.05, 0.02), (0.085, -0.055, 0.02), (0.07, -0.085, 0.018)], 0.016, 0.003)
    shoot('dish4', 336, 0.142, False, passes=False)

# ---- beds, straight down: 0.30 m across
H = 0.15


def floor(c):
    obj(lathe('fl', [(0.5, -0.004), (0, -0.004)], 8), mat('fl', c, c, 0.6))


if do('friedrice'):
    fresh()
    floor('#b98f3e')
    grains(mat('fried', '#dcb256', '#f0d791', 0.35, 120), 11000, H * 1.1, 0, square=True)
    for c, d in (('#e2701a', '#ee8a2c'), ('#3f8f2a', '#62ab3c'), ('#b93a22', '#cf5a38'), ('#f3dd7a', '#f8eaa6')):
        bits(mat(c, c, d, 0.35), 70, H * 1.1, 0, (0.0045, 0.0035, 0.003), square=True)
    shoot('friedrice', 304, H, deep=0.014)
if do('jollof'):
    fresh()
    floor('#8c320a')
    grains(mat('jollof', '#c04a0d', '#dd7420', 0.35, 120), 11000, H * 1.1, 0, square=True)
    bits(mat('pep', '#1f6b22', '#3d8a2c', 0.3), 50, H * 1.1, 0, (0.004, 0.003, 0.002), square=True)
    shoot('jollof', 304, H, deep=0.014)
if do('waakye'):
    fresh()
    floor('#43221a')
    grains(mat('waak', '#6b3a28', '#936049', 0.45, 120), 11000, H * 1.1, 0, square=True)
    bits(mat('bean', '#3a160e', '#6a2c1c', 0.3), 420, H * 1.1, 0, (0.0055, 0.0035, 0.003), 0.1, square=True)
    shoot('waakye', 304, H, deep=0.014)
if do('stew'):
    fresh()
    obj(ball('st', (0.4, 0.4, 0.006), 0.35, 45, 180), mat('stew2', '#7e1806', '#b8380e', 0.14, 60, 0.8, 0.7), (0, 0, 0))
    for k in range(11):
        (thigh if k % 3 else (lambda m, a, r, s, j: drum(m, BONE(), a, r, s, j)))(mat('sc', '#7c260a', '#b85a20', 0.25, 60, 0.7, 0.8), (rnd.uniform(-H, H), rnd.uniform(-H, H), 0.004), (rnd.uniform(-.2, .2), rnd.uniform(-.2, .2), rnd.uniform(0, 6)), 0.9, k)
    shoot('stew', 304, H, deep=0.05, zmid=0.01)
if do('spag'):
    fresh()
    floor('#b08a3c')
    strands(mat('spag', '#e6c068', '#f3dc9c', 0.3, 30), 900, H * 1.15, 0, 0.0014, True)
    shoot('spag', 304, H, deep=0.016)
if do('chicken'):
    fresh()
    floor('#6e5a3a')
    for lay in range(3):
        for k in range(26):
            at = (rnd.uniform(-H * 1.1, H * 1.1), rnd.uniform(-H * 1.1, H * 1.1), 0.012 + 0.018 * lay)
            rot = (rnd.uniform(-.35, .35), rnd.uniform(-.35, .35), rnd.uniform(0, 6.28))
            drum(CHICK(), BONE(), at, rot, rnd.uniform(0.85, 1.05), k + lay * 30) if k % 2 else thigh(CHICK(), at, rot, rnd.uniform(0.85, 1.05), k + lay * 30)
    shoot('chicken', 304, H, deep=0.08, zmid=0.035)
if do('eggs'):                                 # a tray of thirty, 0.30 m
    fresh()
    tray = mat('tray', '#8f8a80', '#a8a298', 0.95, 200, 0.2, 0.5)
    egg = [mat('e1', '#c98f62', '#d8a67c', 0.45, 20), mat('e2', '#e6cdb0', '#f0dcc4', 0.45, 20)]
    obj(lathe('t', [(0.3, -0.012), (0, -0.012)], 4), tray)
    for i in range(6):
        for j in range(6):
            x, y = (i - 2.5) * 0.05, (j - 2.5) * 0.05
            obj(ball('e', (0.0215, 0.0215, 0.028), 0, 1, 28), egg[rnd.random() < 0.18], (x, y, 0.012), (rnd.uniform(-.15, .15), rnd.uniform(-.15, .15), 0))
            if i < 5 and j < 5:
                obj(lathe('p', [(0.013, -0.012), (0.006, 0.014), (0, 0.015)], 10), tray, (x + 0.025, y + 0.025, 0))
    shoot('eggs', 304, H, deep=0.056, zmid=0.014)
if do('fish'):
    fresh()
    floor('#7a6238')
    for lay in range(2):
        for k in range(13):
            f = FRIED(f'ff{k}', 1.0 if k % 3 else 1.12)
            fish(f, (rnd.uniform(-0.05, 0.05), -H * 1.05 + 0.026 * k + rnd.uniform(-.006, .006), 0.006 + 0.016 * lay), (rnd.uniform(-.15, .15), 0, rnd.uniform(-.16, .16) + (math.pi if (k + lay) % 2 else 0)), rnd.uniform(1.25, 1.45), k + lay * 20)
    shoot('fish', 304, H, deep=0.05, zmid=0.015)
if do('husk'):
    fresh()
    ks = KENKEY()
    for k in range(9):
        o = lathe('h', [(0.03, -0.16), (0.034, 0), (0.03, 0.16)], 40, 0.35)
        obj(o, ks, (-0.085 + 0.021 * k, 0, 0.004 * (k % 3)), (math.pi / 2, rnd.uniform(-.2, .2), rnd.uniform(-.05, .05)))
    shoot('husk', (176, 336), 0.08, deep=0.03, zmid=0.008)
if do('sweets'):                               # open cartons side by side, 0.85 x 0.24 m
    fresh()
    pal = ['#d42b25', '#f2b90f', '#2f8f3a', '#2759b0', '#e5699a', '#e8731c', '#6a2f8a', '#f4efe2', '#17909a']
    card = ['#c9302c', '#2558a8', '#e0a21a', '#3c8c46', '#8a3f96', '#d8702a']
    n = 6
    w = 0.85 / n
    for c in range(n):
        x0 = -0.425 + (c + 0.5) * w
        wall = mat(f'card{c}', card[c], card[c], 0.6)
        import bmesh
        for (sx, sy, sz), (px_, py_, pz_) in (((w * 0.49, 0.002, 0.03), (0, 0.112, 0)), ((w * 0.49, 0.002, 0.03), (0, -0.112, 0)), ((0.002, 0.112, 0.03), (w * 0.48, 0, 0)), ((0.002, 0.112, 0.03), (-w * 0.48, 0, 0)), ((w * 0.48, 0.112, 0.001), (0, 0, -0.02))):
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=2)
            me = bpy.data.meshes.new('c')
            bm.to_mesh(me)
            obj(me, wall, (x0 + px_, py_, pz_), (0, 0, 0), (sx, sy, sz))
        ms = [mat(f's{c}{k}', pal[(c * 2 + k) % 9], pal[(c * 2 + k + 1) % 9] if k == 1 else pal[(c * 2 + k) % 9], 0.2, 90, 0.8) for k in range(2 + c % 2)]
        long = c % 3 == 1
        for k in range(130 if not long else 60):
            me = ball('s', (0.016, 0.006, 0.005) if not long else (0.034, 0.011, 0.004), 0.25, 120, 12, k % 7)
            obj(me, rnd.choice(ms), (x0 + rnd.uniform(-.4, .4) * w, rnd.uniform(-.1, .1), rnd.uniform(0.0, 0.022)), (rnd.uniform(-.4, .4), rnd.uniform(-.4, .4), rnd.uniform(0, 6.28) if not long else 1.57 + rnd.gauss(0, .12)))
    shoot('sweets', (960, 272), 0.12, deep=0.07, zmid=0.01, width=0.85)
if do('fridge'):                               # the shelves from the front: 0.50 x 1.0 m a picture, turned so up is y
    fresh()
    wallm = mat('w', '#dfe6e8', '#eef2f3', 0.5)
    obj(lathe('fl', [(2, -0.28), (0, -0.28)], 4), wallm)
    drinks = [('#e8651a', '#f08a2a', '#f4efe2'), ('#2a0f0a', '#3a140c', '#e2b42a'), ('#8a0f24', '#a3182e', '#f4efe2'), ('#cfe3ea', '#e6f1f4', '#2a6fb5'),
              ('#3f9a2c', '#55b03c', '#f4e04a'), ('#e9c21c', '#f2d544', '#1d7a3c')]
    shelf = 5
    H2, W2 = 0.96, 0.48
    import bmesh
    for s in range(shelf):
        y0 = -H2 / 2 + s * H2 / shelf
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2)
        me = bpy.data.meshes.new('sh')
        bm.to_mesh(me)
        obj(me, mat('wire', '#b9bfc2', '#cfd4d6', 0.3), (0, y0 + 0.002, -0.1), (0, 0, 0), (W2 / 2 + .05, 0.003, 0.14))
        n, hh = 7, 0.166
        for k in range(n):
            a, b, l = drinks[(s * 5 + s * s // 2 + (k // 2) * (1 + s % 2) + k // 5) % 6]
            for back in range(2):
                if rnd.random() < 0.10 and not back:
                    continue
                r = W2 / n / 2 * 0.94
                at = (-W2 / 2 + (k + 0.5) * W2 / n + rnd.uniform(-.002, .002), y0 + 0.005, -0.04 - back * 0.085)
                if s in (1, 3) and k > 3:                          # cans, two high
                    for lv in range(2):
                        c = lathe('can', [(r * 0.8, 0), (r, 0.006), (r, 0.075), (r * 0.82, 0.083), (r * .78, 0.083), (0, 0.08)], 20)
                        obj(c, mat('canm', b, a, 0.3, 30), (at[0], at[1] + lv * 0.084, at[2]), (-math.pi / 2, 0, 0))
                        obj(lathe('cl', [(r * 1.01, 0.02), (r * 1.01, 0.056)], 20), mat('lb', l, l, 0.5), (at[0], at[1] + lv * 0.084, at[2]), (-math.pi / 2, 0, 0))
                    continue
                c = lathe('bot', [(r * 0.9, 0), (r, 0.01), (r, hh * 0.60), (r * 0.85, hh * 0.72), (r * 0.42, hh * 0.88), (r * 0.40, hh * 0.93)], 20)
                obj(c, mat('bo', a, b, 0.12, 8), at, (-math.pi / 2, 0, 0))
                obj(lathe('lab', [(r * 1.015, hh * 0.22), (r * 1.015, hh * 0.50)], 20), mat('lb', l, l, 0.5), at, (-math.pi / 2, 0, 0))
                obj(lathe('lb2', [(r * 1.02, hh * 0.31), (r * 1.02, hh * 0.41)], 20), mat('lb2', a, b, 0.5), at, (-math.pi / 2, 0, 0))
                obj(lathe('cap', [(r * 0.46, hh * 0.91), (r * 0.46, hh), (0, hh)], 14), mat('cp', l, l, 0.4), at, (-math.pi / 2, 0, 0))
    shoot('fridge', (464, 928), 0.48, deep=0.2, zmid=-0.05, width=0.96)
