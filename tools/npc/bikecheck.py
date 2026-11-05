"""Pictures of the bicycles as the game turns them (tools/npc/bikes.py): each bike's near level from the side, the
front and above, as it stands and turned (bars 0.5 rad to the left, cranks a quarter turn, wheels a sixth), coloured
as packed or by what turns (`--marks`: front wheel blue, rear green, cranks orange, bars red). The turn is the vertex
program's (src/npc/materials.ts), done here in numpy, so a piece that tears loose when it turns shows here first.

    cd pipeline && uv run python ../tools/npc/bikes.py --check=<dir>
    /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/npc/bikecheck.py -- <dir> [--marks]
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
D = Path(argv[0])
MARKS = "--marks" in argv
TINT = {1: (0.15, 0.35, 0.95), 2: (0.15, 0.8, 0.3), 3: (0.95, 0.55, 0.1), 4: (0.9, 0.15, 0.15)}


def rot(p, c, ax, a):
    """p turned by `a` about the axis `ax` through `c` (Rodrigues, as the program does)"""
    q = p - c
    ca, sa = math.cos(a), math.sin(a)
    return c + q * ca + np.cross(ax, q) * sa + ax[None, :] * (q @ ax)[:, None] * (1 - ca)


def turned(d, meta, steer, crank, spin):
    p = d["pos"].astype(np.float64).copy()
    w = d["wheel"]
    b = meta["bike"]
    head_c, head_a = np.array(b["head"][:3]), np.array(b["head"][3:6])
    head_a /= np.linalg.norm(head_a)
    ax, r = meta["wheels"]["axles"], meta["wheels"]["r"]
    for k, x in ((1, ax[0]), (2, ax[1])):
        s = w == k
        p[s] = rot(p[s], np.array([x, r, 0.0]), np.array([0.0, 0.0, 1.0]), -spin)
    bb = np.array([b["crank"][0], b["crank"][1], 0.0])
    cr = (w == 3) & (d["part"] != 14)
    p[cr] = rot(p[cr], bb, np.array([0.0, 0.0, 1.0]), crank)
    # (a pedal: carried round the crank's circle, level)
    pd = (w == 3) & (d["part"] == 14)
    L, a0 = b["crank"][2], b["crank"][3]
    for side in (-1, 1):
        s = pd & (np.sign(p[:, 2]) == side)
        base = a0 + (0 if side < 0 else math.pi)
        dv = L * np.array([math.cos(base + crank) - math.cos(base), math.sin(base + crank) - math.sin(base), 0.0])
        p[s] += dv
    st = (w == 4) | (w == 1)
    p[st] = rot(p[st], head_c, head_a, steer)
    return p


def mesh(name, p, d):
    me = bpy.data.meshes.new(name)
    t = d["idx"].reshape(-1, 3)
    me.from_pydata(p.tolist(), [], t.tolist())
    col = d["col"].astype(np.float64) / 255.0
    col = np.where(col <= 0.04045, col / 12.92, ((col + 0.055) / 1.055) ** 2.4)
    if MARKS:
        for k, c in TINT.items():
            col[d["wheel"] == k] = c
    a = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.c_[col, np.ones(len(col))].reshape(-1).tolist())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes.new("ShaderNodeVertexColor")
    n.layer_name = "c"
    m.node_tree.links.new(n.outputs[0], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    me.materials.append(m)
    return o


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
sc.world = bpy.data.worlds.new("w")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sc.collection.objects.link(sun)
sun.rotation_euler = (0.7, 0.3, 0.6)
sun.data.energy = 3.5
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.type = "ORTHO"
for f in sorted(D.glob("*.npz")):
    d = dict(np.load(f))
    meta = json.loads(f.with_suffix(".json").read_text())
    for o in list(sc.objects):
        if o.type == "MESH":
            bpy.data.objects.remove(o)
    # (three.js y up, z right -> Blender z up, -y right: x stays forward)
    to_b = lambda p: np.c_[p[:, 0], -p[:, 2], p[:, 1]]
    mesh("still", to_b(d["pos"].astype(np.float64)), d)
    o = mesh("turned", to_b(turned(d, meta, 0.5, math.pi / 2, math.pi / 3)), d)
    o.location = (2.1, 0, 0)
    for view, loc, rotn, size in (("side", (1.05, -6, 0.5), (math.pi / 2, 0, 0), 4.0), ("front", (6, 0, 0.6), (math.pi / 2, 0, math.pi / 2), 1.6),
                                  ("top", (1.05, 0, 6), (0, 0, 0), 4.0), ("persp", (4.3, -3.4, 2.4), (1.1, 0, 0.9), 4.6)):
        cam.location, cam.rotation_euler, cam.data.ortho_scale = loc, rotn, size
        sc.render.filepath = str(D / f"{f.stem}{'_marks' if MARKS else ''}_{view}.png")
        bpy.ops.render.render(write_still=True)
