"""The hawkers' goods in their plastic, modelled whole and rendered flat on for the family's one picture (19 Dec 2026):
no photograph of a Ghanaian sachet, water bottle or chips pack is at hand, so each is built as it is (the water inside,
the film over it, the print on it) and Cycles gives its look: a bottle's dark rims and bright core are the light bent by
the water in it. Written to pipeline/cache/trade/hawkers/src/bake_<name>.png (RGBA) and _n.png (its normals, flat on).

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/hawkers/bake.py [-- name,name]
"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

D = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/hawkers/src'
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
want = args[0].split(',') if args else None
lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5))


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    t = w.node_tree
    # (a bright sky over a duller ground, and a white room round it: what the plastic bends and mirrors)
    g, m, s = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeValToRGB')
    t.links.new(g.outputs['Generated'], m.inputs[0])
    mp = t.nodes.new('ShaderNodeMapRange')
    mp.inputs[1].default_value = -1
    t.links.new(m.outputs[2], mp.inputs[0])
    t.links.new(mp.outputs[0], s.inputs[0])
    s.color_ramp.elements[0].color = (0.42, 0.40, 0.37, 1)
    s.color_ramp.elements[1].color = (1.1, 1.13, 1.17, 1)
    s.color_ramp.elements[0].position, s.color_ramp.elements[1].position = 0.35, 0.75
    t.links.new(s.outputs[0], t.nodes['Background'].inputs[0])
    return sc


def mat(name, colour=(0.8, 0.8, 0.8), rough=0.4, trans=0.0, ior=1.45, image=None, over=None, bump=None, spec=0.5):
    """`image` its colour from a picture by UV (its alpha over `colour`), `bump` (scale, strength) a noise"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Transmission Weight'].default_value = trans
    b.inputs['IOR'].default_value = ior
    b.inputs['Specular IOR Level'].default_value = spec
    if image:
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(str(image), check_existing=True)
        mix = t.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs[6].default_value = (*colour, 1)
        t.links.new(n.outputs[0], mix.inputs[7])
        t.links.new(n.outputs[1], mix.inputs[0])
        t.links.new(mix.outputs[2], b.inputs['Base Color'])
        if trans:
            inv = t.nodes.new('ShaderNodeMath')
            inv.operation = 'MULTIPLY_ADD'
            inv.inputs[1].default_value, inv.inputs[2].default_value = -trans, trans
            t.links.new(n.outputs[1], inv.inputs[0])
            t.links.new(inv.outputs[0], b.inputs['Transmission Weight'])
    if bump:
        n, u = t.nodes.new('ShaderNodeTexNoise'), t.nodes.new('ShaderNodeBump')
        n.inputs['Scale'].default_value = bump[0]
        n.inputs['Detail'].default_value = 5
        u.inputs['Strength'].default_value = bump[1]
        u.inputs['Distance'].default_value = 0.002
        c = t.nodes.new('ShaderNodeTexCoord')
        t.links.new(c.outputs['Object'], n.inputs['Vector'])
        t.links.new(n.outputs[0], u.inputs['Height'])
        t.links.new(u.outputs[0], b.inputs['Normal'])
    return m


def film(name, clear=0.8, tint=(1, 1, 1), image=None, rough=0.12):
    """thin clear plastic: what is behind it through it, its own shine on top; a print on it where `image` has one"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*tint, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Alpha'].default_value = 1 - clear
    b.inputs['Coat Weight'].default_value = 1
    b.inputs['Coat Roughness'].default_value = 0.06
    if image:
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(str(image), check_existing=True)
        n.extension = 'CLIP'
        t.links.new(n.outputs[0], b.inputs['Base Color'])
        mx = t.nodes.new('ShaderNodeMath')
        mx.operation = 'MAXIMUM'
        mx.inputs[1].default_value = 1 - clear
        t.links.new(n.outputs[1], mx.inputs[0])
        t.links.new(mx.outputs[0], b.inputs['Alpha'])
    return m


def obj(name, v, f, m, uv=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    if uv is not None:
        l = me.uv_layers.new()
        for p in me.polygons:
            for k in p.loop_indices:
                l.data[k].uv = uv[me.loops[k].vertex_index]
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def spin(name, prof, m, sides=96, uv=False):
    v, t, f = [], [], []
    n = len(prof)
    for e in range(sides + 1):
        a = 2 * math.pi * e / sides
        for k, (r, z) in enumerate(prof):
            v.append((r * math.sin(a), -r * math.cos(a), z))
            t.append(((e / sides + 0.25) % 1.0001, (z - prof[0][1]) / ((prof[-1][1] - prof[0][1]) or 1)))
    for e in range(sides):
        for k in range(n - 1):
            a, b = e * n + k, (e + 1) * n + k
            f.append((a, b, b + 1, a + 1))
    return obj(name, v, f, m, t if uv else None)


def sheet(name, w, h, nx, ny, z, m, uv=True):
    """a grid facing -y (the camera), x right, z up, pushed out by z(u, v)"""
    v, t, f = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, q = i / nx, j / ny
            v.append(((u - 0.5) * w, -z(u, q), (q - 0.5) * h))
            t.append((u, q))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            f.append((a, a + 1, a + nx + 2, a + nx + 1))
    return obj(name, v, f, m, t if uv else None)


def shoot(name, w, h, px, mid=(0, 0, 0), top=False, samples=160):
    """flat on from the front (or from above), `w` x `h` metres at `px` pixels a metre"""
    sc = bpy.context.scene
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(w, h)
    cam.data.sensor_fit = 'HORIZONTAL' if w >= h else 'VERTICAL'
    cam.location = Vector(mid) + (Vector((0, 0, 3)) if top else Vector((0, -3, 0)))
    cam.rotation_euler = (0, 0, 0) if top else (math.pi / 2, 0, 0)
    r = sc.render
    r.engine, r.film_transparent = 'CYCLES', True
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    sc.cycles.transparent_max_bounces = sc.cycles.max_bounces = 24
    sc.cycles.transmission_bounces = 16
    r.resolution_x, r.resolution_y = round(w * px), round(h * px)
    r.threads_mode, r.threads = 'FIXED', 4
    sc.view_settings.view_transform = 'Standard'
    r.image_settings.color_mode = 'RGBA'
    r.filepath = str(D / f'bake_{name}.png')
    bpy.ops.render.render(write_still=True)
    # the normals it is seen with: the same shot, every surface giving its own back
    for m in bpy.data.materials:
        t = m.node_tree
        old = t.nodes['Principled BSDF'].inputs['Normal'].links
        src = old[0].from_socket if old else None
        a = t.nodes['Principled BSDF'].inputs['Alpha']
        g, tr, e = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeVectorTransform'), t.nodes.new('ShaderNodeEmission')
        tr.vector_type, tr.convert_from, tr.convert_to = 'NORMAL', 'WORLD', 'CAMERA'
        t.links.new(src or g.outputs['Normal'], tr.inputs[0])
        ma = t.nodes.new('ShaderNodeVectorMath')
        ma.operation = 'MULTIPLY_ADD'
        ma.inputs[1].default_value, ma.inputs[2].default_value = (0.5, 0.5, -0.5), (0.5, 0.5, 0.5)
        t.links.new(tr.outputs[0], ma.inputs[0])
        t.links.new(ma.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], t.nodes['Material Output'].inputs['Surface'])
    sc.view_settings.view_transform = 'Raw'
    sc.cycles.samples, sc.cycles.use_denoising = 8, False
    r.filepath = str(D / f'bake_{name}_n.png')
    bpy.ops.render.render(write_still=True)


def fbm(x, y, s=0.0, o=4):
    return noise.fractal(Vector((x, y, s)), 0.9, 2.0, o, noise_basis='PERLIN_ORIGINAL')


# ---- the bottles: each its own outline (bottles.py), full to its line, its label (prints.py) round it, its cap
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bottles as bt  # noqa: E402


def round_(name, prof, m, sides=216):
    """a profile turned, its radius by the angle too: prof(turn 0..1) -> [(r, z)]"""
    v, f = [], []
    for e in range(sides):
        a = 2 * math.pi * e / sides
        q = prof(e / sides)
        n = len(q)
        v += [(r * math.sin(a), -r * math.cos(a), z) for r, z in q]
        f += [(e * n + k, (e + 1) % sides * n + k, (e + 1) % sides * n + k + 1, e * n + k + 1) for k in range(n - 1)]
    return obj(name, v, f, m)


def bottle(name):
    fresh()
    b = bt.B[name]
    H, R, top, (z0, z1) = b['H'], bt.widest(name), b['key'][-1][0], b['label']
    y = np.linspace(0.0005, top, 420)
    big = bt.radius(name, y)
    wall = lambda t, a, c, inn: [(r - d - inn, z) for r, d, z in zip(big, bt.dent(name, y, t * 18), y) if a <= z <= c]
    full = y[y <= b['fill']][-1]
    liquid = mat('liquid', b['drink'], 0.03, 1 - b['murk'], 1.34)
    round_('b', lambda t: [(0, 0.001)] + wall(t, 0, full, 0.0006) + [(0, full)], liquid)
    round_('skin', lambda t: wall(t, full + 0.001, top, 0), film('skin', 0.82, (0.95, 0.97, 1)))
    r = float(bt.radius(name, (z0 + z1) / 2)[0]) + 0.0005
    img = D / f'close_{name}.png'
    spin('l', [(r, z0), (r, z1)], film('label', 0.97, (1, 1, 1), img) if name == 'water' else mat('label', rough=0.3, image=img), uv=True)
    cr, ch, cc = b['cap']
    c = [(cr, H - ch), (cr, H - 0.002), (cr * 0.93, H), (0, H)]
    o = spin('cap', c, mat('cap', lin(cc), 0.35), 144)
    for v in o.data.vertices:
        if H - ch + 0.002 < v.co.z < H - 0.001 and v.index % len(c) == 1 and (v.index // len(c)) % 4 < 2:
            v.co.x *= 0.95
            v.co.y *= 0.95
    spin('seal', [(cr, H - ch - 0.0034), (cr, H - ch - 0.0008)], mat('seal', lin(cc), 0.35))
    shoot(name, R * 2.04, H, 900 / H, (0, 0, H / 2))


jobs = {k: (lambda k=k: bottle(k)) for k in bt.NAMES}


# ---- a sachet: half a litre in a pillow of film, sealed top and bottom, its print on the film
def sachet(brand):
    fresh()
    W, H = 0.135, 0.150
    def z(u, v, k=1.0):
        x, y = 2 * u - 1, 2 * v - 1
        y = y / 0.90
        if abs(y) >= 1:
            return 0.0008 * math.sin(u * 150)
        e = (1 - abs(x) ** 2.6) ** 0.55 * (1 - abs(y) ** 2.8) ** 0.6
        edge = 1 - e
        # (folds run in from the seals and corners, the middle is taut)
        f = 0.0030 * edge * fbm(u * 13, v * 3.2, 1) + 0.0016 * edge * fbm(u * 26, v * 5, 2) + 0.0011 * fbm(u * 5, v * 5, 3)
        return (0.016 * e + f * min(1, e * 6)) * k
    sheet('water', W * 0.985, H, 150, 160, lambda u, v: z(u, v) * 0.97, mat('w', (0.72, 0.86, 0.95), 0.04, 0.55, 1.34))
    sheet('film', W, H, 220, 240, lambda u, v: z(u, v) + 0.0006, film('f', 0.90, (0.90, 0.96, 1), D / f'close_{brand}.png'))
    shoot('sachet-' + brand, W, H, 2600)


def chips():
    fresh()
    W, H = 0.095, 0.27
    rnd = random.Random(4)
    pil = lambda u, v: max(0.0, (1 - abs(2 * u - 1) ** 2.4)) ** 0.6 * max(0.0, 1 - abs((2 * v - 1) / 0.93) ** 5) ** 0.6
    ms = [mat(f'c{k}', c, 0.45, bump=(900, 0.5)) for k, c in enumerate([(0.80, 0.42, 0.06), (0.86, 0.52, 0.10), (0.72, 0.33, 0.04), (0.88, 0.58, 0.16)])]
    rim = mat('rim', (0.42, 0.17, 0.02), 0.5)
    # plantain sliced along: long ovals, curled in the oil, a darker rim and a line of seeds
    for k in range(420):
        u, v = rnd.uniform(0.07, 0.93), rnd.uniform(0.05, 0.95)
        a, b = rnd.uniform(0.011, 0.016), rnd.uniform(0.019, 0.030)
        cu, seg, vv, ff = rnd.uniform(0.15, 0.5), 28, [], []
        for r in (0, 0.5, 0.9, 1.0):
            for e in range(seg):
                t = 2 * math.pi * e / seg
                x, y = a * r * math.cos(t) * (1 + 0.04 * math.sin(3 * t + k)), b * r * math.sin(t)
                vv.append((x, (x * x + y * y * 0.4) * 22 * cu + 0.0007 * math.sin(9 * t) * r, y))
        for r in range(3):
            for e in range(seg):
                g = (e + 1) % seg
                ff.append((r * seg + e, r * seg + g, (r + 1) * seg + g, (r + 1) * seg + e))
        o = obj(f's{k}', vv, ff, ms[k % 4])
        o.data.materials.append(rim)
        for p in o.data.polygons[2 * seg:]:
            p.material_index = 1
        d = 0.0135 * pil(u, v) * (0.3 + 0.68 * (k / 420))
        o.matrix_world = Matrix.Translation(((u - 0.5) * W * 0.9, -d, (v - 0.5) * H * 0.93)) @ Matrix.Rotation(rnd.uniform(-0.28, 0.28), 4, 'X') @ \
            Matrix.Rotation(rnd.uniform(-0.28, 0.28), 4, 'Z') @ Matrix.Rotation(rnd.uniform(0, math.pi), 4, 'Y')
    sheet('back', W, H, 2, 2, lambda u, v: -0.002, mat('bk', (0.5, 0.26, 0.05), 0.6))
    def z(u, v):
        e = pil(u, v)
        f = 0.0035 * fbm(u * 7, v * 9, 5) + 0.0018 * fbm(u * 20, v * 12, 6)
        return 0.0215 * e + f * min(1, e * 3) + (0.0009 * math.sin(v * 900) if not 0.035 < v < 0.965 else 0)
    sheet('film', W, H, 160, 400, z, film('f', 0.90))
    sheet('label', W * 0.80, W * 0.80 * 2 / 3, 60, 40, lambda u, v: z(0.1 + 0.8 * u, 0.5 + (v - 0.5) * 0.235 + 0.13) + 0.0022, mat('lab', rough=0.35, image=D / 'print_chips.png')).location.z = 0.13 * H
    shoot('chips', W, H, 2600)


def loaf(top):
    """a sugar bread loaf: three humps baked in one tin, shiny dark on top, pale down its sides, in a clear printed bag"""
    fresh()
    L, W, H = 0.27, 0.115, 0.105
    def at(a, t):
        """a point of the loaf: `t` along, `a` round (0 the foot at the front, over the top, 1 the foot behind)"""
        x = (t - 0.5) * L
        e = max(0.0, 1 - abs(2 * t - 1) ** 7) ** 0.35
        hump = 1 - 0.10 * (1 - abs(math.cos(t * math.pi * 3))) ** 2
        th = math.pi * a
        c, s = math.cos(th), math.sin(th)
        y = -W / 2 * math.copysign(abs(c) ** 0.45, c) * (0.82 + 0.18 * e) * (0.94 + 0.10 * min(1, s * 1.6))
        z = H * abs(s) ** 0.55 * hump * (0.55 + 0.45 * e)
        return Vector((x, y, z)) + Vector((0, 0, 1)) * 0.0015 * fbm(x * 40, y * 40, 7)
    nt, na = 160, 90
    v = [at(j / na, i / nt) for i in range(nt + 1) for j in range(na + 1)]
    f = [(i * (na + 1) + j, (i + 1) * (na + 1) + j, (i + 1) * (na + 1) + j + 1, i * (na + 1) + j + 1) for i in range(nt) for j in range(na)]
    f += [tuple(range(na + 1)), tuple(nt * (na + 1) + j for j in range(na, -1, -1))]
    m = mat('crust', rough=0.38, bump=(420, 0.35))
    t = m.node_tree
    g, s, r, n = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeValToRGB'), t.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 34
    t.links.new(g.outputs['Object'], s.inputs[0])
    t.links.new(g.outputs['Object'], n.inputs['Vector'])
    mm = t.nodes.new('ShaderNodeMath')
    mm.operation = 'MULTIPLY_ADD'
    mm.inputs[1].default_value = 0.22
    sc = t.nodes.new('ShaderNodeMath')
    sc.operation = 'MULTIPLY_ADD'
    sc.inputs[1].default_value, sc.inputs[2].default_value = 1 / H, -0.11
    t.links.new(s.outputs[2], sc.inputs[0])
    t.links.new(n.outputs[0], mm.inputs[0])
    t.links.new(sc.outputs[0], mm.inputs[2])
    t.links.new(mm.outputs[0], r.inputs[0])
    el = r.color_ramp.elements
    el[0].position, el[0].color = 0.06, (0.40, 0.16, 0.035, 1)
    el[1].position, el[1].color = 0.97, (0.27, 0.075, 0.014, 1)
    for p, c in ((0.28, (0.72, 0.44, 0.17, 1)), (0.55, (0.66, 0.36, 0.11, 1)), (0.78, (0.46, 0.17, 0.035, 1))):
        q = el.new(p)
        q.color = c
    t.links.new(r.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
    obj('loaf', v, f, m)
    # the bag: a little off the loaf, creased
    v2, uv = [], []
    for i in range(nt + 1):
        for j in range(na + 1):
            a, u = j / na, i / nt
            p = at(a, u)
            d = Vector((0, p.y, max(p.z, 0.01) * 0.8)).normalized()
            x = p.x * 1.02
            w = 0.0032 + 0.0032 * fbm(u * 16, a * 5, 8) + 0.0016 * fbm(u * 40, a * 9, 9)
            v2.append((x, *(p + d * max(0.0012, w))[1:]))
            uv.append((0.5 + (u - 0.5) / 0.62, (0.5 + (0.5 - a) / 0.30) if top else 0.5 + (a - 0.155) / 0.20))
    obj('bag', v2, [tuple(q) for q in f[:-2]], film('bag', 0.88, image=D / 'print_bread.png'), uv)
    shoot('bread_top' if top else 'bread_side', L, W if top else H, 2000, (0, 0, H / 2), top)


def crinkle():
    """a clear bag scrunched behind the bofrot: a sheet of soft white film, folded"""
    fresh()
    def z(u, v):
        a = fbm(u * 3.1, v * 3.1, 11)
        return 0.030 * abs(a) + 0.014 * abs(fbm(u * 7 + a, v * 7, 12)) + 0.005 * abs(fbm(u * 18 + 2 * a, v * 18, 13))
    m = mat('p', (0.82, 0.85, 0.88), 0.18, 0.25, 1.45)
    sheet('s', 0.30, 0.30, 320, 320, z, m)
    shoot('crinkle', 0.28, 0.28, 1400)


def weave():
    """a round plastic laundry basket's side, flat: upright slots in rows between its bands, the rim and the foot solid"""
    fresh()
    W, H = 0.30, 0.15
    m = mat('p', (0.8, 0.8, 0.8), 0.35)
    def bar(x0, x1, z0, z1, d=0.004):
        me = bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, 0, (z0 + z1) / 2))
        o = bpy.context.object
        o.scale = (x1 - x0, d, z1 - z0)
        bpy.ops.object.transform_apply(scale=True)
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments = 0.0012, 3
        o.data.materials.append(m)
        for p in o.data.polygons:
            p.use_smooth = False
        return o
    for z0, z1, d in ((0, 0.022, 0.006), (0.066, 0.076, 0.006), (0.112, 0.120, 0.006), (0.137, 0.15, 0.009)):
        bar(-W, W, z0, z1, d)
    for k in range(-12, 24):
        bar(k * 0.0125 - 0.15 - 0.0034, k * 0.0125 - 0.15 + 0.0034, 0.01, 0.145)
    sheet('in', 1, 1, 1, 1, lambda u, v: -0.05, mat('dark', (0.10, 0.10, 0.10), 0.9))
    shoot('basket', W, H, 1600, (0, 0, H / 2), samples=64)


jobs.update({'sachet-belvik': lambda: sachet('belvik'), 'sachet-fire': lambda: sachet('fire')})
jobs.update(chips=chips, bread_top=lambda: loaf(True), bread_side=lambda: loaf(False), crinkle=crinkle, basket=weave)
for k, f in jobs.items():
    if not want or k in want:
        f()
        print('baked', k, flush=True)
