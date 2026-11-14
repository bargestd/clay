"""Pictures of an interchange's model from any side, with its ground and road surfaces round it: to look at the model
before the game does (Kobina, 9 Nov 2026: "look at the model visually from all sides and all angles").

  Blender -b --factory-startup -P tools/roads/lmview.py -- MODEL.glb ROUTES.json GROUND.json VIEWS.json OUTDIR [W H]

GROUND.json from tools/roads/siteground.py. The routes' surfaces are drawn as the packs lay them (each route's line at
its road level and width, an edge line each side and the lane lines dashed), the other roads in the routes file on the
ground. VIEWS.json: [{"name": .., "eye": [x, y, z], "at": [x, y, z], "lens": 24}, ...] in the site's metres (from the
anchor; z over the anchor's ground). World x, y are the site's plus the anchor.
"""
import json
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
glb, routes_p, ground_p, views_p, out = argv[:5]
W, H = (int(argv[5]), int(argv[6])) if len(argv) > 6 else (1400, 900)
os.makedirs(out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
for g in glb.split(","):
    bpy.ops.import_scene.gltf(filepath=g)
def lin(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


# (a landmark's colour is in its material's name, op_<finish>_<rrggbb>_..., as the game reads it: src/gen/landmark.ts)
for m in bpy.data.materials:
    parts = m.name.split("_")
    if len(parts) >= 3 and parts[0] == "op" and len(parts[2]) == 6:
        try:
            rgb = [lin(int(parts[2][i:i + 2], 16) / 255) for i in (0, 2, 4)]
        except ValueError:
            continue
        m.diffuse_color = (*rgb, 1.0)
        bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m.use_nodes else None
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.85
            bsdf.inputs["Metallic"].default_value = 0.0
            if parts[1] == "lamp":
                bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
                bsdf.inputs["Emission Strength"].default_value = 2.0


def mat(name, rgb):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1.0)
    m.use_nodes = True
    bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.9
    return m


def mesh(name, verts, faces, m):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


# ---- the ground
G = json.load(open(ground_p))
nx, ny, st, x0, y0 = G["nx"], G["ny"], G["step"], G["x0"], G["y0"]
Z = G["z"]
verts = [(x0 + i * st, y0 + j * st, Z[j * nx + i] - 0.05) for j in range(ny) for i in range(nx)]
faces = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)]
mesh("ground", verts, faces, mat("ground", (0.55, 0.45, 0.33)))


def zg(x, y):
    fi, fj = (x - x0) / st, (y - y0) / st
    i, j = max(0, min(nx - 2, int(fi))), max(0, min(ny - 2, int(fj)))
    u, v = min(max(fi - i, 0), 1), min(max(fj - j, 0), 1)
    a, b, c, d = Z[j * nx + i], Z[j * nx + i + 1], Z[(j + 1) * nx + i], Z[(j + 1) * nx + i + 1]
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v


def ribbon(name, pts, half, m, z_of, lift=0.02, t0=None):
    """a strip along pts [(x, y, ..)] from t0 (or -half) to +half across, at z_of(k) + lift"""
    vs, fs = [], []
    n = len(pts)
    for k in range(n):
        a, b = pts[max(0, k - 1)], pts[min(n - 1, k + 1)]
        tx, ty = b[0] - a[0], b[1] - a[1]
        l = math.hypot(tx, ty) or 1.0
        nx_, ny_ = -ty / l, tx / l
        h = half(k) if callable(half) else half
        lo = (t0(k) if callable(t0) else t0) if t0 is not None else -h
        z = z_of(k) + lift
        vs += [(pts[k][0] + nx_ * lo, pts[k][1] + ny_ * lo, z), (pts[k][0] + nx_ * h, pts[k][1] + ny_ * h, z)]
        if k:
            fs.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    mesh(name, vs, fs, m)


ASPH = mat("asphalt", (0.09, 0.09, 0.095))
LINE = mat("line", (0.85, 0.85, 0.8))
GREY = mat("street", (0.25, 0.25, 0.26))
S = json.load(open(routes_p))
for rd in S.get("roads", []):
    if rd.get("up"):
        continue
    ln = rd["line"]
    pts = []
    for (ax_, ay_), (bx_, by_) in zip(ln, ln[1:]):
        n = max(1, int(math.hypot(bx_ - ax_, by_ - ay_) / 4))
        pts += [(ax_ + (bx_ - ax_) * k / n, ay_ + (by_ - ay_) * k / n) for k in range(n)]
    pts.append(tuple(ln[-1]))
    if len(pts) > 1:
        ribbon(f"road_{rd['id']}", pts, rd["hw"], GREY, lambda k, pts=pts: zg(*pts[k]), lift=0.04)
for name, rt in S["routes"].items():
    rows = rt["route"]
    pts = [(r[0], r[1]) for r in rows]
    zr = lambda k, rows=rows: rows[k][3]
    ribbon(f"route_{name}", pts, lambda k, rows=rows: rows[k][5] / 2, ASPH, zr)
    for sgn in (-1, 1):
        ribbon(f"edge_{name}_{sgn}", pts, lambda k, rows=rows, sgn=sgn: sgn * (rows[k][5] / 2 - 0.25) + 0.08, LINE, zr, lift=0.03,
               t0=lambda k, rows=rows, sgn=sgn: sgn * (rows[k][5] / 2 - 0.25) - 0.08)
    # dashed lane lines (3 m on, 6 m off: the rows are 2 m apart)
    lanes = rows[0][6]
    for li in range(1, lanes):
        for k0 in range(0, len(rows) - 2, 5):
            seg = pts[k0:k0 + 2]
            tt = lambda k, rows=rows, li=li: -rows[k][5] / 2 + rows[k][5] * li / lanes
            ribbon(f"lane_{name}_{li}_{k0}", seg, lambda k, k0=k0, tt=tt: tt(k0 + k) + 0.07, LINE,
                   lambda k, k0=k0: rows[k0 + k][3], lift=0.03, t0=lambda k, k0=k0, tt=tt: tt(k0 + k) - 0.07)

# ---- render: EEVEE, a sun from the south-east and a pale sky for the shade (the game's daylight, roughly), so the
# undersides read as they do in the game rather than black
for m in bpy.data.materials:
    if not m.use_nodes:
        m.use_nodes = True
        bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = m.diffuse_color
            bsdf.inputs["Roughness"].default_value = 0.85
sc.render.engine = "BLENDER_EEVEE"
world = bpy.data.worlds.new("sky")
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.55, 0.66, 0.82, 1.0)
bg.inputs["Strength"].default_value = 0.4
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 4.5
sun.data.angle = math.radians(1.5)
sun.rotation_euler = (math.radians(40), 0.0, math.radians(35))
sc.collection.objects.link(sun)
try:
    sc.eevee.use_shadows = True
    sc.eevee.taa_render_samples = 16
except AttributeError:
    pass
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.image_settings.file_format = "PNG"
sc.view_settings.view_transform = "AgX"
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.clip_start = 0.3
cam.data.clip_end = 4000
for v in json.load(open(views_p)):
    e, a = Vector(v["eye"]), Vector(v["at"])
    cam.location = e
    cam.rotation_euler = (a - e).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = v.get("lens", 24)
    sc.render.filepath = os.path.join(out, v["name"] + ".png")
    bpy.ops.render.render(write_still=True)
    print("view", v["name"])
