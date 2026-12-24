"""Kobina's three satellite dishes for the TV aerials (src/render/aerials.ts), 15 Dec 2026 ("I have 3 new satelite
dishes in the external drive. one large 2 variations of the small ones"):

  white  /Volumes/Arx 1T/dstv_dish.glb                 davidtsoenyane on Sketchfab, Sketchfab Standard licence: a white
                                                       offset dish on an L wall bracket, rust round its rim, made 0.60 m
  blue   /Volumes/Arx 1T/dstv_dish (1).glb             Majorwillsstudio on Sketchfab, CC BY 4.0: a blue offset dish on a
                                                       side-arm wall bracket, made 0.80 m (its bolts, cable and LNB
                                                       decimated here: 294,000 triangles in the file)
  mesh     /Volumes/Arx 1T/Black Satellite Dish 3D Model/  CGAxis (its free models' licence): a prime-focus mesh dish on a
                                                       tripod, made 2.4 m (the old C-band dishes); the pack's pictures
                                                       are wood grain, not its own, so it is painted here (dishtex.py)

(credits in ATTRIBUTION.md). Read from the drive, nothing written there. Each put in metres in the props' way (three.js
axes, y up): a wall dish's plate on the wall's plane z = 0 at x = y = 0, everything in front of it (-Z), the head (dish,
feed arm, LNB, the clamp that turns on the bracket) resting with its beam straight out (-Z) and its face upright; the
mesh dish's tripod feet on y = 0, its beam towards -Z at its own elevation. A vertex carries its texture layer
(dishtex.py's order) and its flags:

  1 head   turned about the model's pivot by the instance's yaw (about y) after its tilt (about x): the clamp on the
           bracket's pipe, as an installer turns it
  2 post   the coded square post a dish stands on on a slab (only there: collapsed on a wall)
  4 foot   the post's foot, let down by the instance's lift
  8 mesh   the mesh dish's perforated surface (cut out in the shader)
  16 far   the far level's coded parts: one colour, read from the layer at a coarse mip

Out:
  public/textures/dishes.bin    "DSH1", u32 models (3: white, blue, mesh), then per model float32 pivot xyz, u32 near
                                vertices, indices, u32 middle extras' vertices, indices (the post, the mesh dish's surface:
                                what the remesher does not make), u32 far vertices, indices; then per model and level
                                float32 position xyz, normal xyz, uv, u8 layer, u8 flags (padded to 36 bytes), u16
                                indices (padded to 4 bytes)
  <scratch>/<part>_src.bin      the remesher's sources (tools/aerials/dishmid.py): white_head, white_mount, blue_head,
                                blue_mount, mesh_frame
  <scratch>/dishes.json         the logos' frames on the dish textures (dishtex.py) and each model's room (place.rs)

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/aerials/dishes.py
"""
import bmesh, bpy, json, math, struct
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
SCRATCH = ROOT / 'pipeline/cache/aerials'
SCRATCH.mkdir(parents=True, exist_ok=True)
OUT = ROOT / 'public/textures/dishes.bin'
DRIVE = Path('/Volumes/Arx 1T')

# near layers (dishtex.py makes them in this order)
L_W_DISH, L_W_KNOB, L_W_WIRE, L_W_TAPE, L_W_STEEL, L_B_DISH, L_B_HANDLE, L_B_CABLE, L_B_BOLT, L_M_PAINT = range(10)
# the middle level's extras read the middle array (dishmid.py): its steel and black paint layers
MID_STEEL, MID_PAINT = 5, 6
F_HEAD, F_POST, F_FOOT, F_MESH, F_FAR = 1, 2, 4, 8, 16
# the room a wall dish's head needs: kept this far off the wall (m) whatever it is turned to, tilted up to TILT_MAX
WALL_GAP = 0.03
TILT_MAX = 40.0
# the most a wall dish is turned either way (deg): what place.rs picks from
YAW_MAX = 55
# the white dish's L bracket lengthened by this (m): its file's arm holds the dish 18 cm off the wall, room to turn it
# 5 deg; the longer arms sold in Accra hold it out far enough to turn it either way
ARM_WHITE = 0.17


def load(paths):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for p in paths:
        if p.suffix == '.glb': bpy.ops.import_scene.gltf(filepath=str(p))
        else: bpy.ops.wm.obj_import(filepath=str(p))
    bpy.context.view_layer.update()
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def tris_of(o, ratio=1.0):
    """an object's triangles in Blender world space: per corner (position, normal, uv), the component a triangle is in,
    its material's name. `ratio`: decimated first (collapse)"""
    if ratio < 1.0:
        m = o.modifiers.new('dec', 'DECIMATE')
        m.ratio = ratio
        m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    mw = o.matrix_world
    nm = mw.to_3x3().inverted().transposed()
    uvl = me.uv_layers.active.data if me.uv_layers.active else None
    cn = me.corner_normals
    # components by shared vertices
    parent = list(range(len(me.vertices)))
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for e in me.edges:
        a, b = find(e.vertices[0]), find(e.vertices[1])
        if a != b: parent[a] = b
    out = []
    for t in me.loop_triangles:
        mat = me.materials[t.material_index].name if me.materials else ''
        cs = []
        for li, vi in zip(t.loops, t.vertices):
            n = (nm @ Vector(cn[li].vector)).normalized()
            uv = tuple(uvl[li].uv) if uvl else (0.0, 0.0)
            cs.append((mw @ me.vertices[vi].co, n, uv))
        out.append((cs, find(t.vertices[0]), mat))
    ev.to_mesh_clear()
    return out


def bbox(ps):
    return Vector([min(p[i] for p in ps) for i in range(3)]), Vector([max(p[i] for p in ps) for i in range(3)])


def rot_z(a):
    return Matrix.Rotation(a, 3, 'Z')


# ---------------------------------------------------------------- each model: its triangles, layers, head, frame
def white():
    objs = load([DRIVE / 'dstv_dish.glb'])
    layer = {'Dish_steel': L_W_DISH, 'Signal_Knob': L_W_KNOB, 'Wire': L_W_WIRE, 'Tape': L_W_TAPE, 'Silver_Steel': L_W_STEEL}
    T = []
    for o in objs:
        head = not o.name.startswith('Mount')
        for cs, comp, mat in tris_of(o):
            T.append([cs, layer[mat], F_HEAD if head else 0, o.name])
    dish = [c[0] for t in T if t[3].startswith('Disk_') for c in t[0]]
    mount = [c[0] for t in T if not t[2] & F_HEAD for c in t[0]]
    holder = [c[0] for t in T if t[3].startswith('dish holder') for c in t[0]]
    # the bracket's pipe the holder clamps round: the mount's part nearest the dish (x > -0.4 in the file)
    pipe = [p for p in mount if p.x > -0.4]
    lo, hi = bbox(pipe)
    hlo, hhi = bbox(holder)
    pivot = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (hlo.z + hhi.z) / 2))
    # (the file's beam and the wall's outward way are both +x: turned to +y)
    return dict(name='white', T=T, dish=dish, beam=Vector((1, 0, 0)), out=Vector((1, 0, 0)), pre=None, pivot=pivot,
                diameter=0.60, front_names=('Disk_',), lnb=('Circle.001', 'Signal catcher'), arm=ARM_WHITE)


def blue():
    objs = load([DRIVE / 'dstv_dish (1).glb'])
    layer = {'DISH': L_B_DISH, 'RECEIVER': L_B_DISH, 'HANDLE': L_B_HANDLE, 'CABLE': L_B_CABLE, 'BOLTS': L_B_BOLT, 'Cylinder.007__0': L_B_BOLT}
    # (its bolts, cable and receiver are far denser than anything needs: a 3 mm bolt in 16,000 triangles)
    ratio = {'Plane.004_CABLE_0': 0.005, 'Plane.004_CABLE_0.001': 0.04, 'Cylinder.020_RECEIVER_0': 0.03, 'DISH BASE_DISH_0': 0.2,
             'DISH HOLDER BRACKET_HANDLE_0': 0.1}
    T = []
    for o in objs:
        r = 0.004 if o.name.startswith('Cylinder.022_BOLTS') else ratio.get(o.name, 1.0)
        tt = tris_of(o, r)
        comps = {}
        for cs, comp, mat in tt:
            comps.setdefault(comp, []).extend(c[0] for c in cs)
        cb = {k: bbox(v) for k, v in comps.items()}
        print('  ', o.name, len(tt), 'triangles')
        for cs, comp, mat in tt:
            if o.name.startswith('DISH HOLDER'):
                # the wall arm (from the plate at y -0.67 to the clamp) and the plate's faces: the mount; the clamp
                # bracket, its U-bolts and the feed arm: the head
                head = cb[comp][0].y > -0.3
            elif o.name.startswith('Cylinder.022_BOLTS'):
                head = (cb[comp][0].y + cb[comp][1].y) / 2 > -0.3
            elif o.name.startswith('Plane.004_CABLE_0') and o.name == 'Plane.004_CABLE_0':
                # (the cable runs from the plate along the arm to the LNB: its vertices on the arm stay)
                head = None
            else:
                head = True
            if head is None:
                hs = [not (c[0].y < -0.08 and c[0].x < -0.3) for c in cs]
                head = sum(hs) >= 2
            T.append([cs, layer[mat], F_HEAD if head else 0, o.name])
    dish = [c[0] for t in T if t[3].startswith('DISH BASE') for c in t[0]]
    arm = [c[0] for t in T if t[3].startswith('DISH HOLDER') and not t[2] & F_HEAD for c in t[0]]
    end = [p for p in arm if p.y > -0.06]
    lo, hi = bbox(end)
    pivot = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, -0.11))
    # its beam (+x) runs along the wall (its plate faces +y): the head turned a quarter about the pipe first
    return dict(name='blue', T=T, dish=dish, beam=Vector((1, 0, 0)), out=Vector((0, 1, 0)), pre=math.pi / 2, pivot=pivot,
                diameter=0.80, front_names=('DISH BASE',), lnb=('Cylinder.020',))


def mesh():
    d = DRIVE / 'Black Satellite Dish 3D Model'
    objs = load([d / f'model_{i}.obj' for i in range(9)])
    ratio = {'model_0': 0.5, 'model_1': 0.35, 'model_2': 0.35, 'model_3': 0.3}
    T = []
    for o in objs:
        for cs, comp, mat in tris_of(o, ratio.get(o.name, 1.0)):
            T.append([cs, L_M_PAINT, F_MESH if o.name == 'model_7' else 0, o.name])
    # the pack's parts (seen one by one, 16 Dec 2026): model_7 the bowl's skin (a solid paraboloid: drawn as the wire
    # mesh), model_0 its rim and ribs, model_1 the feed's three struts, model_2 the feed and small fittings, model_4
    # the tripod, model_5 its mast
    panel = [c[0] for t in T if t[3] == 'model_7' for c in t[0]]
    # its face's normal: the skin's thinnest way, turned the way the bowl opens (its apex, the point nearest the axis,
    # lies behind its centre)
    c = sum(panel, Vector()) / len(panel)
    cov = [[sum((p[i] - c[i]) * (p[j] - c[j]) for p in panel) for j in range(3)] for i in range(3)]
    n = smallest_axis(cov)
    apex = min(panel, key=lambda p: ((p - c) - n * (p - c).dot(n)).length)
    if (apex - c).dot(n) > 0: n = -n
    # the skin has no UVs in the pack: laid flat across the beam, 0.45 a radius from the middle as the middle level's bowl
    # (the shader's mesh grid counts its wires from them)
    ax = n.cross(Vector((0, 0, 1))).normalized(); bx = ax.cross(n).normalized()
    rr = max(((p - c) - n * (p - c).dot(n)).length for p in panel)
    for t in T:
        if t[3] == 'model_7':
            t[0] = [(p, nn, (0.5 + 0.45 * (p - c).dot(ax) / rr, 0.5 + 0.45 * (p - c).dot(bx) / rr)) for p, nn, uv in t[0]]
    print('mesh dish beam', tuple(round(x, 3) for x in n))
    return dict(name='mesh', T=T, dish=panel, beam=n, out=Vector((n.x, n.y, 0)).normalized(), pre=None, pivot=None,
                diameter=2.4, front_names=('model_7',), lnb=('model_6',))


def smallest_axis(m):
    """the eigenvector of the smallest eigenvalue of a symmetric 3x3 (power iteration on its inverse's shift)"""
    M = Matrix(m)
    tr = M[0][0] + M[1][1] + M[2][2]
    S = Matrix.Identity(3) * tr - M          # (its largest eigenvector is M's smallest)
    v = Vector((0.3, 0.5, 0.8))
    for _ in range(200):
        v = (S @ v).normalized()
    return v


def frame(md):
    """the model in three's axes and metres: its triangles as (corners (position, normal, uv), layer, flags, object),
    and its pivot, dish centre, radius and beam"""
    T = md['T']
    # 1 the head turned about its pivot so its beam is the wall's outward way (the blue dish's)
    if md['pre']:
        R0, P = rot_z(md['pre']), md['pivot']
        for t in T:
            if t[2] & F_HEAD:
                t[0] = [(P + R0 @ (p - P), R0 @ n, uv) for p, n, uv in t[0]]
        md['beam'] = R0 @ md['beam']
    dish_b = [c[0] for t in T if t[3].startswith(md['front_names']) for c in t[0]]
    # 2 the outward way to Blender +y (three -Z)
    o = md['out']
    R = rot_z(math.pi / 2 - math.atan2(o.y, o.x))
    pts = [R @ p for t in T for p, _, _ in t[0]]
    dish = [R @ p for p in dish_b]
    lo, hi = bbox(dish)
    beam = R @ md['beam']
    # (the dish's span across its face: the box's extent across the beam)
    span = max(hi.x - lo.x, hi.z - lo.z) if abs(beam.y) > 0.7 else max(hi - lo)
    s = md['diameter'] / span
    if md['name'] == 'mesh':
        legs = [R @ c[0] for t in T if t[3] == 'model_4' for c in t[0]]
        llo, lhi = bbox(legs)
        org = Vector(((llo.x + lhi.x) / 2, (llo.y + lhi.y) / 2, min(p.z for p in pts)))
    else:
        mount = [R @ c[0] for t in T if not t[2] & F_HEAD for c in t[0]]
        ylo = min(p.y for p in mount)
        plate = [p for p in mount if p.y < ylo + 0.012 * span]
        plo, phi = bbox(plate)
        org = Vector(((plo.x + phi.x) / 2, ylo, (plo.z + phi.z) / 2))
    def P(p): q = (R @ p - org) * s; return Vector((q.x, q.z, -q.y))
    def N(n): q = R @ n; return Vector((q.x, q.z, -q.y)).normalized()
    piv = P(md['pivot']) if md['pivot'] is not None else Vector((0, 0, 0))
    d = md.get('arm', 0.0)
    bend = piv.z + 0.045
    def S(p, head):
        # (the arm lengthened: the head and the bracket's pipe out by d, the arm between them and the plate stretched)
        if not d: return p
        if head or p.z < bend: return Vector((p.x, p.y, p.z - d))
        if p.z < -0.03: return Vector((p.x, p.y, -0.03 + (p.z + 0.03) * (bend + 0.03 - d) / (bend + 0.03)))
        return p
    out = [([(S(P(p), flags & F_HEAD), N(n), (uv[0], 1 - uv[1])) for p, n, uv in cs], layer, flags, name) for cs, layer, flags, name in T]
    dlo, dhi = bbox([S(P(p), True) for p in dish_b])
    centre = (dlo + dhi) / 2
    piv = S(piv, True)
    return out, piv, centre, md['diameter'] / 2, N(md['beam'])


# ---------------------------------------------------------------- the coded parts
def box(lo, hi, layer, flags, uv0, uvs=0.15, foot=False):
    """a box's 12 triangles (corners: position, normal, uv); `foot`: the bottom face's corners carry F_FOOT"""
    out = []
    fs = [((0, 1), 2, -1), ((0, 1), 2, 1), ((0, 2), 1, -1), ((0, 2), 1, 1), ((1, 2), 0, -1), ((1, 2), 0, 1)]
    for (a, b), k, sg in fs:
        n = Vector((0, 0, 0)); n[k] = sg
        q = []
        for ia, ib in ((0, 0), (1, 0), (1, 1), (0, 1)):
            p = Vector((0, 0, 0))
            p[a] = (lo, hi)[ia][a]; p[b] = (lo, hi)[ib][b]; p[k] = (lo if sg < 0 else hi)[k]
            q.append(p)
        if (q[1] - q[0]).cross(q[2] - q[0]).dot(n) < 0: q.reverse()
        for tri in ((0, 1, 2), (0, 2, 3)):
            cs = []
            for i in tri:
                p = q[i]
                f = flags | (F_FOOT if foot and abs(p.y - lo.y) < 1e-6 else 0)
                cs.append((p, n, (uv0[0] + uvs * (p[a] - lo[a]) / max(1e-6, hi[a] - lo[a]), uv0[1] + uvs * (p[b] - lo[b]) / max(1e-6, hi[b] - lo[b])), f))
            out.append(cs)
    return out


def rod(a, b, w, layer, flags, uv):
    """a square rod a to b, `w` wide (its own frame: across it, the up-most of x and y)"""
    d = (b - a).normalized()
    side = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized() * w / 2
    up = d.cross(side).normalized() * w / 2
    out = []
    ring = [side + up, -side + up, -side - up, side - up]
    for i in range(4):
        p0, p1 = ring[i], ring[(i + 1) % 4]
        n = ((p0 + p1) / 2).normalized()
        q = [a + p0, a + p1, b + p1, b + p0]
        for tri in ((0, 1, 2), (0, 2, 3)):
            cs = [(q[k], n, uv, flags) for k in tri]
            if (cs[1][0] - cs[0][0]).cross(cs[2][0] - cs[0][0]).dot(n) < 0: cs.reverse()
            out.append(cs)
    return out


def disc(c, n, r, sides, depth, layer, flags, uv):
    """a shallow cone, the dish's outline far off: the rim round `c` across `n`, its middle `depth` behind"""
    a = n.cross(Vector((0, 1, 0)) if abs(n.y) < 0.9 else Vector((1, 0, 0))).normalized()
    b = n.cross(a).normalized()
    mid = c - n * depth
    out = []
    for i in range(sides):
        t0, t1 = 2 * math.pi * i / sides, 2 * math.pi * (i + 1) / sides
        p0 = c + (a * math.cos(t0) + b * math.sin(t0)) * r
        p1 = c + (a * math.cos(t1) + b * math.sin(t1)) * r
        cs = [(mid, n, uv, flags), (p0, n, uv, flags), (p1, n, uv, flags)]
        if (p0 - mid).cross(p1 - mid).dot(n) < 0: cs = [cs[0], cs[2], cs[1]]
        out.append(cs)
    return out


def post(plate_top, layer, flags=0):
    """the square post (50 mm galvanised tube) a dish's plate is bolted to on a slab, behind the plate, and its foot plate:
    the foot's corners carry F_FOOT (let down to the slab by the instance's lift)"""
    out = box(Vector((-0.025, 0.0, 0.003)), Vector((0.025, plate_top + 0.04, 0.053)), layer, F_POST | flags, (0.06, 0.06), 0.3, foot=True)
    for cs in box(Vector((-0.11, 0.0, -0.082)), Vector((0.11, 0.008, 0.138)), layer, F_POST | flags, (0.4, 0.4), 0.2):
        out.append([(p, n, uv, f | F_FOOT) for p, n, uv, f in cs])
    return out


# ---------------------------------------------------------------- the head's room against the wall
def turned(p, P, yaw, tilt):
    q = p - P
    c, s = math.cos(tilt), math.sin(tilt)
    q = Vector((q.x, q.y * c - q.z * s, q.y * s + q.z * c))
    c, s = math.cos(yaw), math.sin(yaw)
    q = Vector((q.x * c + q.z * s, q.y, -q.x * s + q.z * c))
    return P + q


def room(head, P):
    """the yaw (deg) each way the head can turn and stay WALL_GAP off the wall at every tilt to TILT_MAX, and the box it
    sweeps then (relative to the plate's middle): top, bottom, half width, reach"""
    import numpy as np
    H = np.unique(np.round(np.array([tuple(p) for p in head]), 4), axis=0) - np.array(tuple(P))
    def turn(yaw, tilt):
        c, s = math.cos(tilt), math.sin(tilt)
        y = H[:, 1] * c - H[:, 2] * s; z = H[:, 1] * s + H[:, 2] * c
        c, s = math.cos(yaw), math.sin(yaw)
        return np.stack([H[:, 0] * c + z * s, y, -H[:, 0] * s + z * c], 1) + np.array(tuple(P))
    tilts = [math.radians(t) for t in (0, 10, 20, 30, TILT_MAX)]
    def ok(y): return all((-turn(math.radians(y), t)[:, 2]).min() >= WALL_GAP for t in tilts)
    lim = []
    for sg in (1, -1):
        y = 0
        while y < 90 and ok(sg * (y + 1)): y += 1
        lim.append(y)
    yaw = min(min(lim), YAW_MAX)
    top = bot = hw = reach = 0.0
    for y in range(-yaw, yaw + 1, 3):
        for t in tilts:
            q = turn(math.radians(y), t)
            top, bot = max(top, q[:, 1].max()), min(bot, q[:, 1].min())
            hw, reach = max(hw, np.abs(q[:, 0]).max()), max(reach, (-q[:, 2]).max())
    return yaw, float(top), float(bot), float(hw), float(reach)


# ---------------------------------------------------------------- per model
def uv_frame(tris, centre, beam, names):
    """the dish front's texture frame for its logo: the uv at the face's middle and the uv per metre to the viewer's
    right (-x, looking at the face) and up (y), least squares over the front's triangles near the middle"""
    import numpy as np
    rows, rhs_u, rhs_v = [], [], []
    for cs, layer, flags, name in tris:
        if not name.startswith(names): continue
        for p, n, uv in cs:
            if n.dot(beam) < 0.5: continue
            dx, dy = -(p.x - centre.x), p.y - centre.y
            if dx * dx + dy * dy > 0.16 * 0.16: continue
            rows.append([1, dx, dy]); rhs_u.append(uv[0]); rhs_v.append(uv[1])
    A = np.array(rows)
    su = np.linalg.lstsq(A, np.array(rhs_u), rcond=None)[0]
    sv = np.linalg.lstsq(A, np.array(rhs_v), rcond=None)[0]
    return {'uv': [su[0], sv[0]], 'right': [su[1], sv[1]], 'up': [su[2], sv[2]], 'points': len(rows)}


def far_uv(tris, pred, target):
    best, uv = 1e9, (0.5, 0.5)
    for cs, layer, flags, name in tris:
        if not pred(name, flags): continue
        for p, n, u in cs:
            d = (p - target).length
            if d < best: best, uv = d, u
    return uv


def bowl(near, md):
    """the mesh dish's surface for the middle level: a paraboloid of 6 rings and 18 sides through its near surface's rim
    and middle"""
    pts = [p for cs, layer in near if cs[0][3] & F_MESH for p, n, uv, f in cs]
    beam = Vector(md['beam3'])
    lo, hi = bbox(pts)
    c = (lo + hi) / 2
    # (its depth: the panel's spread along the beam)
    ds = [(p - c).dot(beam) for p in pts]
    depth = max(ds) - min(ds)
    rim_c = c + beam * (max(ds) - (max(ds) + min(ds)) / 2)
    r = md['diameter'] / 2
    a = beam.cross(Vector((0, 1, 0))).normalized(); b = a.cross(beam).normalized()
    def at(t, k):
        q = t * r
        p = rim_c + (a * math.cos(k) + b * math.sin(k)) * q - beam * depth * (1 - t * t)
        g = (beam + (a * math.cos(k) + b * math.sin(k)) * (-2 * depth * t / r)).normalized()
        return p, g, (0.5 + 0.45 * t * math.cos(k), 0.5 + 0.45 * t * math.sin(k)), F_MESH
    out = []
    R, K = 6, 18
    for i in range(R):
        for j in range(K):
            t0, t1 = i / R, (i + 1) / R
            k0, k1 = 2 * math.pi * j / K, 2 * math.pi * (j + 1) / K
            q = [at(t0, k0), at(t1, k0), at(t1, k1), at(t0, k1)]
            for tri in ((0, 1, 2), (0, 2, 3)) if i else ((0, 1, 2),):
                out.append([q[x] for x in tri])
    return out


models, info = [], {}
for make in (white, blue, mesh):
    md = make()
    tris, piv, centre, r, beam = frame(md)
    name = md['name']
    near = [([(p, n, uv, flags) for p, n, uv in cs], layer) for cs, layer, flags, nm in tris]
    extras_mid, far = [], []
    if name != 'mesh':
        head = [p for cs, layer, flags, nm in tris if flags & F_HEAD for p, n, uv in cs]
        mount = [p for cs, layer, flags, nm in tris if not flags & F_HEAD for p, n, uv in cs]
        yaw, top, bot, hw, reach = room(head, piv)
        mlo, mhi = bbox(mount)
        plate_top = max(p.y for p in mount if p.z > -0.02)
        info[name] = {'pivot': list(piv), 'yaw': yaw, 'top': top, 'bottom': bot, 'half': hw, 'reach': reach, 'plateTop': plate_top,
                      'centre': list(centre), 'radius': r, 'frame': uv_frame(tris, centre, beam, md['front_names'])}
        steel_layer = L_W_STEEL
        near += [(cs, steel_layer) for cs in post(plate_top, steel_layer)]
        extras_mid += [(cs, MID_STEEL) for cs in post(plate_top, MID_STEEL)]
        # far: the dish's outline, the feed arm to its LNB, the LNB, the plate and the arm to the pivot, the post
        dl = L_W_DISH if name == 'white' else L_B_DISH
        duv = far_uv(tris, lambda nm, f: nm.startswith(md['front_names']), centre + Vector((0.3 * r, -0.5 * r, -0.05)))
        lnb = [p for cs, layer, flags, nm in tris if nm.startswith(md['lnb']) for p, n, uv in cs]
        llo, lhi = bbox(lnb)
        lc = (llo + lhi) / 2
        luv = far_uv(tris, lambda nm, f: nm.startswith(md['lnb']), lc)
        muv = far_uv(tris, lambda nm, f: not f & F_HEAD, Vector((0, 0, -0.01)))
        ml = L_W_STEEL if name == 'white' else L_B_HANDLE
        F = F_FAR
        far += [(cs, dl) for cs in disc(centre + Vector((0, 0, -0.02)), Vector((0, 0, -1)), r, 10, 0.12 * r, dl, F | F_HEAD, duv)]
        far += [(cs, L_W_KNOB if name == 'white' else L_B_DISH) for cs in box(llo, lhi, 0, F | F_HEAD, luv, 0.0)]
        far += [(cs, ml) for cs in rod(Vector((centre.x, centre.y - 0.85 * r, centre.z + 0.02)), lc, 0.025, ml, F | F_HEAD, muv)]
        far += [(cs, ml) for cs in box(Vector((mlo.x, mlo.y, -0.012)), Vector((mhi.x, plate_top, 0.0)), 0, F, muv, 0.0)]
        far += [(cs, ml) for cs in rod(Vector((0, 0, -0.01)), piv, 0.035, ml, F, muv)]
        far += [(cs, steel_layer) for cs in post(plate_top, steel_layer, F)]
    else:
        info[name] = {'centre': list(centre), 'radius': r, 'beam': list(beam)}
        # the middle level's surface: the panel, lighter (no texture of its own to bake: painted black, cut out)
        # far: the dish's outline at its own elevation, its mast, legs and box as they are (a few dozen triangles)
        puv = (0.5, 0.5)
        far += [(cs, L_M_PAINT) for cs in disc(centre, beam, r, 14, 0.18 * r, L_M_PAINT, F_FAR | F_MESH, puv)]
        for cs, layer, flags, nm in tris:
            if nm in ('model_4', 'model_5', 'model_8'):
                far.append(([(p, n, uv, F_FAR) for p, n, uv in cs], L_M_PAINT))
        blo, bhi = bbox([p for cs, layer, flags, nm in tris if nm == 'model_3' for p, n, uv in cs])
        far += [(cs, L_M_PAINT) for cs in box(blo, bhi, 0, F_FAR, puv, 0.0)]
    md['beam3'] = tuple(beam)
    models.append((name, piv, near, extras_mid, far, tris, md))

# ---------------------------------------------------------------- the C dish's planar uvs (its file has none)
for name, piv, near, extras_mid, far, tris, md in models:
    if name != 'mesh': continue
    for lst in (near, far):
        for i, (cs, layer) in enumerate(lst):
            n = (cs[1][0] - cs[0][0]).cross(cs[2][0] - cs[0][0])
            k = max(range(3), key=lambda j: abs(n[j]))
            a, b = [j for j in range(3) if j != k]
            lst[i] = ([(p, nn, (0.5 + p[a] / 2.8, 0.5 + p[b] / 2.8), f) for p, nn, uv, f in cs], layer)

# the middle level's panel for the mesh dish: the near panel decimated again in Blender is not worth a pass of its own:
# its near triangles are few enough (dishmid.py takes the frame from the remesher, the panel from here)
for name, piv, near, extras_mid, far, tris, md in models:
    if name == 'mesh':
        extras_mid += [(cs, MID_PAINT) for cs in bowl(near, md)]


def write_src(path, tris):
    """the remesher's source (ACS1): positions, uvs, triangles, layer a triangle"""
    key, pos, uvs, idx, lay = {}, [], [], [], []
    for cs, layer in tris:
        t = []
        for p, n, uv, f in cs:
            k = (round(p.x, 5), round(p.y, 5), round(p.z, 5), round(uv[0], 6), round(uv[1], 6))
            if k not in key:
                key[k] = len(pos); pos.append(k[:3]); uvs.append(k[3:])
            t.append(key[k])
        idx.append(t); lay.append(layer)
    with open(path, 'wb') as f:
        f.write(b'ACS1' + struct.pack('<II', len(pos), len(idx)))
        for p in pos: f.write(struct.pack('<3f', *p))
        for u in uvs: f.write(struct.pack('<2f', *u))
        for t in idx: f.write(struct.pack('<3I', *t))
        for l in lay: f.write(struct.pack('<I', l))
    return len(idx)


def pack(tris):
    key, verts, idx = {}, [], []
    for cs, layer in tris:
        for p, n, uv, f in cs:
            k = (round(p.x, 5), round(p.y, 5), round(p.z, 5), round(n.x, 4), round(n.y, 4), round(n.z, 4), round(uv[0], 6), round(uv[1], 6), layer, f)
            if k not in key:
                key[k] = len(verts); verts.append(k)
            idx.append(key[k])
    assert len(verts) < 65536, len(verts)
    return verts, idx


head_blob, body = bytearray(), bytearray()
for name, piv, near, extras_mid, far, tris, md in models:
    levels = [pack(near), pack(extras_mid), pack(far)]
    head_blob += struct.pack('<3f', *piv)
    for v, i in levels: head_blob += struct.pack('<II', len(v), len(i))
    for v, i in levels:
        for k in v: body += struct.pack('<3f3f2f2B2x', *k)
        body += struct.pack(f'<{len(i)}H', *i)
        while len(body) % 4: body += b'\0'
    print(f"{name}: near {len(levels[0][1]) // 3} triangles ({len(levels[0][0])} vertices), middle extras {len(levels[1][1]) // 3}, far {len(levels[2][1]) // 3}; "
          f"pivot {tuple(round(c, 3) for c in piv)}; {json.dumps({k: (round(v, 3) if isinstance(v, float) else v) for k, v in info[name].items() if k not in ('frame', 'centre', 'pivot', 'beam')})}")
    # the remesher's sources: the head and the mount apart (the middle level turns as the near one does)
    sel = lambda pred: [(cs, layer) for cs, layer in near if pred(cs[0][3])]
    if name == 'mesh':
        print('  mesh_frame', write_src(SCRATCH / 'mesh_frame_src.bin', sel(lambda f: not f & (F_MESH | F_POST))), 'triangles to the remesher')
    else:
        print(f'  {name}_head', write_src(SCRATCH / f'{name}_head_src.bin', sel(lambda f: f & F_HEAD)), f'/ {name}_mount',
              write_src(SCRATCH / f'{name}_mount_src.bin', sel(lambda f: not f & (F_HEAD | F_POST))), 'triangles to the remesher')
OUT.write_bytes(b'DSH1' + struct.pack('<I', len(models)) + bytes(head_blob) + bytes(body))
(SCRATCH / 'dishes.json').write_text(json.dumps(info, indent=1))
print(f'{OUT}: {OUT.stat().st_size} bytes')
